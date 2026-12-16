from __future__ import annotations

import asyncio
import base64
import hashlib
import inspect
import json
import logging
import time
from pathlib import Path
from typing import Any, Callable, Optional, Sequence, Type, TypeVar, get_args, get_origin, get_type_hints

from google import genai
from google.genai import types
from pydantic import BaseModel, ValidationError

from backend.app.config import get_settings
from backend.app.schemas import TraceEntry

logger = logging.getLogger("tripchaos.llm")

T = TypeVar("T", bound=BaseModel)

PROMPTS_DIR = Path(__file__).resolve().parents[2] / "prompts"


class LLMUnavailable(RuntimeError):
    """Raised when Gemini credentials are missing or the API is unavailable."""


class LLMBadOutput(RuntimeError):
    """Raised when Gemini output fails JSON/Pydantic validation."""


def load_prompt(name: str, **vars: Any) -> str:
    """Load a markdown prompt template from backend/prompts/{name}.md."""
    path = PROMPTS_DIR / f"{name}.md"
    if not path.exists():
        raise FileNotFoundError(f"Prompt template not found: {path}")
    template = path.read_text(encoding="utf-8")
    return template.format(**vars) if vars else template


def _is_transient(exc: Exception) -> bool:
    """Identify errors worth retrying."""
    code = getattr(exc, "code", None)
    if code in (429, 500, 502, 503, 504):
        return True

    status = getattr(exc, "status_code", None)
    if status in (429, 500, 502, 503, 504):
        return True

    msg = str(exc).lower()
    return any(
        token in msg
        for token in (
            "429", "rate limit", "resource exhausted",
            "500", "502", "503", "504",
            "unavailable", "timeout", "temporarily",
        )
    )


def _strip_fences(raw: str) -> str:
    """Remove markdown code fences from JSON responses."""
    text = raw.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if lines and lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return text


def _cache_path(key: str) -> Path:
    """Return path to on-disk cache file."""
    cache_dir = Path(get_settings().llm_cache_dir)
    cache_dir.mkdir(parents=True, exist_ok=True)
    return cache_dir / f"{key}.json"


def _get_api_key() -> str:
    settings = get_settings()
    key = settings.gemini_api_key.strip()
    if not key or key == "your_gemini_api_key_here":
        raise LLMUnavailable(
            "GEMINI_API_KEY is not configured in backend/.env."
        )
    return key


def _build_image_parts(
    images: Optional[Sequence[tuple[bytes | str, str]]],
) -> tuple[list[types.Part], list[bytes]]:
    """Convert image tuples into Gemini Parts and return raw byte payloads for hashing."""
    if not images:
        return [], []

    parts: list[types.Part] = []
    byte_blobs: list[bytes] = []

    for item, mime_type in images:
        norm_mime = (
            "image/jpeg" if mime_type.lower() == "image/jpg" else mime_type.lower()
        )
        if isinstance(item, bytes):
            raw_bytes = item
        elif isinstance(item, str):
            maybe_path = Path(item)
            if maybe_path.exists() and maybe_path.is_file():
                raw_bytes = maybe_path.read_bytes()
            else:
                b64_payload = item.split(",", 1)[-1]
                raw_bytes = base64.b64decode(b64_payload)
        else:
            continue

        byte_blobs.append(raw_bytes)
        parts.append(types.Part.from_bytes(data=raw_bytes, mime_type=norm_mime))

    return parts, byte_blobs


async def _call_with_backoff(fn: Callable[[], Any]) -> Any:
    """Retry transient Gemini API failures with exponential backoff."""
    for attempt in range(4):
        try:
            return await fn()
        except Exception as exc:
            if _is_transient(exc) and attempt < 3:
                delay = 1.2 * (2 ** attempt)
                logger.warning(
                    "Temporary Gemini API error; retrying in %.1f seconds.",
                    delay,
                )
                await asyncio.sleep(delay)
                continue
            raise LLMUnavailable(
                f"Gemini API call failed: {exc}"
            ) from exc

    raise LLMUnavailable("Gemini API call failed after retries.")


def _json_type(annotation: Any) -> str:
    """Convert a Python annotation into a JSON Schema primitive type."""
    origin = get_origin(annotation)

    if origin is not None:
        args = [a for a in get_args(annotation) if a is not type(None)]
        if args:
            return _json_type(args[0])

    if annotation is str:
        return "string"
    if annotation is bool:
        return "boolean"
    if annotation is int:
        return "integer"
    if annotation is float:
        return "number"

    return "string"


def _build_gemini_tools(
    tools: Sequence[Callable[..., Any]],
) -> tuple[list[types.Tool], dict[str, Callable[..., Any]]]:
    """Convert Python functions into Gemini function declarations."""
    declarations = []
    tool_map = {fn.__name__: fn for fn in tools}

    for fn in tools:
        try:
            hints = get_type_hints(fn)
        except Exception:
            hints = {}

        sig = inspect.signature(fn)
        properties: dict[str, Any] = {}
        required: list[str] = []

        for name, param in sig.parameters.items():
            annotation = hints.get(name, param.annotation)
            description = ""

            properties[name] = {
                "type": _json_type(annotation),
                "description": description,
            }

            if param.default is inspect.Parameter.empty:
                required.append(name)

        parameters_schema: dict[str, Any] = {
            "type": "object",
            "properties": properties,
        }
        if required:
            parameters_schema["required"] = required

        declarations.append(
            types.FunctionDeclaration(
                name=fn.__name__,
                description=inspect.getdoc(fn) or f"Call {fn.__name__}.",
                parameters_json_schema=parameters_schema,
            )
        )

    return [types.Tool(function_declarations=declarations)], tool_map


async def generate_structured(
    prompt: str,
    response_model: Type[T],
    system: str = "",
    images: Optional[Sequence[tuple[bytes | str, str]]] = None,
    temperature: float = 0.2,
) -> T:
    """
    Generate JSON from Gemini and validate it against a Pydantic model.

    Uses a local cache for low-temperature calls and attaches image parts
    when provided.
    """
    settings = get_settings()
    image_parts, byte_blobs = _build_image_parts(images)
    img_digest = (
        hashlib.sha256(b"".join(byte_blobs)).hexdigest() if byte_blobs else "no-img"
    )

    cache_key = hashlib.sha256(
        f"{settings.llm_model}|{response_model.__name__}|{system}|{prompt}|{img_digest}".encode()
    ).hexdigest()

    if temperature <= 0.2:
        cpath = _cache_path(cache_key)
        if cpath.exists():
            try:
                return response_model.model_validate_json(
                    cpath.read_text(encoding="utf-8")
                )
            except (ValidationError, ValueError):
                pass

    last_err = ""

    try:
        async with genai.Client(api_key=_get_api_key()).aio as client:
            for attempt in range(3):
                user_prompt = prompt

                if attempt > 0:
                    user_prompt += (
                        "\n\nYour previous JSON output failed validation with:\n"
                        f"{last_err}\n"
                        "Correct the errors and return valid JSON only."
                    )

                config = types.GenerateContentConfig(
                    system_instruction=system or None,
                    temperature=temperature if attempt == 0 else 0.0,
                    response_mime_type="application/json",
                    response_json_schema=response_model.model_json_schema(),
                )

                contents: str | list[Any] = (
                    [*image_parts, user_prompt] if image_parts else user_prompt
                )

                started = time.perf_counter()

                response = await _call_with_backoff(
                    lambda c=contents, cfg=config: client.models.generate_content(
                        model=settings.llm_model,
                        contents=c,
                        config=cfg,
                    )
                )

                latency_ms = int((time.perf_counter() - started) * 1000)
                usage = getattr(response, "usage_metadata", None)

                logger.info(
                    "generate_structured model=%s schema=%s attempt=%d "
                    "latency_ms=%d tokens=%s images=%d",
                    settings.llm_model,
                    response_model.__name__,
                    attempt + 1,
                    latency_ms,
                    getattr(usage, "total_token_count", None),
                    len(image_parts),
                )

                raw_text = response.text or ""
                if not raw_text:
                    last_err = "Gemini returned empty content."
                    continue

                try:
                    data = json.loads(_strip_fences(raw_text))
                    parsed = response_model.model_validate(data)

                    if temperature <= 0.2:
                        _cache_path(cache_key).write_text(
                            parsed.model_dump_json(),
                            encoding="utf-8",
                        )

                    return parsed

                except (json.JSONDecodeError, ValidationError) as exc:
                    last_err = str(exc)

    except LLMUnavailable:
        raise
    except Exception as exc:
        raise LLMUnavailable(f"Gemini API error: {exc}") from exc

    raise LLMBadOutput(
        f"Failed to parse {response_model.__name__} after 3 attempts: {last_err}"
    )


async def generate_with_tools(
    messages: Sequence[str | dict[str, Any]],
    tools: Sequence[Callable[..., Any]],
    max_steps: int = 6,
    system: str = "",
    temperature: float = 0.2,
) -> tuple[str, list[TraceEntry]]:
    """
    Gemini function-calling loop.

    Executes the supplied Python tools manually and returns:
    (final_text, trace_entries).
    """
    settings = get_settings()
    gemini_tools, tool_map = _build_gemini_tools(tools)

    conversation: list[types.Content] = []

    for msg in messages:
        if isinstance(msg, str):
            conversation.append(
                types.Content(
                    role="user",
                    parts=[types.Part.from_text(text=msg)],
                )
            )
        else:
            role = msg.get("role", "user")
            content = msg.get("content", "")
            conversation.append(
                types.Content(
                    role="user" if role == "system" else role,
                    parts=[types.Part.from_text(text=str(content))],
                )
            )

    trace: list[TraceEntry] = []

    config = types.GenerateContentConfig(
        system_instruction=system or None,
        temperature=temperature,
        tools=gemini_tools,
    )

    try:
        async with genai.Client(api_key=_get_api_key()).aio as client:
            for step in range(max_steps):
                started = time.perf_counter()

                response = await _call_with_backoff(
                    lambda cfg=config, conv=list(conversation): client.models.generate_content(
                        model=settings.llm_model,
                        contents=conv,
                        config=cfg,
                    )
                )

                latency_ms = int((time.perf_counter() - started) * 1000)
                usage = getattr(response, "usage_metadata", None)

                logger.info(
                    "generate_with_tools step=%d latency_ms=%d tokens=%s",
                    step + 1,
                    latency_ms,
                    getattr(usage, "total_token_count", None),
                )

                if not response.candidates:
                    raise LLMBadOutput(
                        "Gemini returned no response candidates."
                    )

                model_content = response.candidates[0].content
                if model_content is None:
                    raise LLMBadOutput(
                        "Gemini returned an empty response."
                    )

                conversation.append(model_content)

                function_calls = response.function_calls or []

                if not function_calls:
                    return (response.text or "").strip(), trace

                function_response_parts = []

                for call in function_calls:
                    name = call.name
                    args = dict(call.args or {})
                    fn = tool_map.get(name)

                    if fn is None:
                        payload: Any = {
                            "error": f"Unknown tool '{name}'"
                        }
                    else:
                        try:
                            if inspect.iscoroutinefunction(fn):
                                result_obj = await fn(**args)
                            else:
                                result_obj = fn(**args)

                            if isinstance(result_obj, BaseModel):
                                payload = result_obj.model_dump(mode="json")
                            elif isinstance(result_obj, dict):
                                payload = result_obj
                            else:
                                payload = {"result": result_obj}

                        except Exception as exc:
                            logger.exception("Tool execution failed: %s", name)
                            payload = {"error": str(exc)}

                    # Ensure the function response can be sent as JSON.
                    payload = json.loads(
                        json.dumps(payload, default=str)
                    )

                    flat_args: dict[str, str | int | float | bool | None] = {
                        key: (
                            value
                            if isinstance(value, (str, int, float, bool))
                            or value is None
                            else str(value)
                        )
                        for key, value in args.items()
                    }

                    trace.append(
                        TraceEntry(
                            tool=name,
                            args=flat_args,
                            result_summary=json.dumps(
                                payload, ensure_ascii=False
                            )[:220],
                        )
                    )

                    function_response_parts.append(
                        types.Part.from_function_response(
                            name=name,
                            response=payload,
                        )
                    )

                conversation.append(
                    types.Content(
                        role="user",
                        parts=function_response_parts,
                    )
                )

    except (LLMUnavailable, LLMBadOutput):
        raise
    except Exception as exc:
        raise LLMUnavailable(f"Gemini tool-calling error: {exc}") from exc

    raise LLMBadOutput(
        f"Tool loop exceeded max_steps={max_steps} without a final answer."
    )