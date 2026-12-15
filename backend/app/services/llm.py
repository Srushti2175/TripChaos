from __future__ import annotations

import asyncio
import base64
import hashlib
import inspect
import json
import logging
from pathlib import Path
import time
from typing import Any, Callable, Optional, Sequence, Type, TypeVar

from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import BaseModel, ValidationError

from backend.app.config import get_settings
from backend.app.schemas import TraceEntry

logger = logging.getLogger("tripchaos.llm")

T = TypeVar("T", bound=BaseModel)

PROMPTS_DIR = Path(__file__).resolve().parents[2] / "prompts"


class LLMUnavailable(RuntimeError):
    """Raised when Gemini API is missing credentials or unreachable after retries."""


class LLMBadOutput(RuntimeError):
    """Raised when Gemini output fails Pydantic/JSON validation after retries."""


def load_prompt(name: str, **vars: Any) -> str:
    """Load a markdown prompt template from backend/prompts/{name}.md and format it."""
    path = PROMPTS_DIR / f"{name}.md"
    if not path.exists():
        raise FileNotFoundError(f"Prompt template not found: {path}")
    template = path.read_text(encoding="utf-8")
    return template.format(**vars) if vars else template


def _is_transient(exc: Exception) -> bool:
    if isinstance(exc, genai_errors.APIError):
        return exc.code in (429, 500, 502, 503, 504)
    msg = str(exc).lower()
    return any(tok in msg for tok in ("429", "rate", "503", "502", "504", "unavailable", "timeout"))


def _strip_fences(raw: str) -> str:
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
    cache_dir = Path(get_settings().llm_cache_dir)
    cache_dir.mkdir(parents=True, exist_ok=True)
    return cache_dir / f"{key}.json"


def _make_client() -> genai.Client:
    settings = get_settings()
    if not settings.gemini_api_key or settings.gemini_api_key == "your_gemini_api_key_here":
        raise LLMUnavailable(
            "GEMINI_API_KEY is not configured in backend/.env."
        )
    return genai.Client(api_key=settings.gemini_api_key)


def _build_image_parts(
    images: Optional[Sequence[tuple[bytes | str, str]]],
) -> list[types.Part]:
    parts: list[types.Part] = []
    if not images:
        return parts
    for data, mime_type in images:
        raw = base64.b64decode(data) if isinstance(data, str) else data
        parts.append(types.Part.from_bytes(data=raw, mime_type=mime_type))
    return parts


async def _call_with_backoff(fn: Callable[[], Any]) -> Any:
    for attempt in range(4):
        try:
            return await asyncio.to_thread(fn)
        except Exception as exc:
            if _is_transient(exc) and attempt < 3:
                await asyncio.sleep(1.2 * (2**attempt))
                continue
            raise LLMUnavailable(f"Gemini API call failed: {exc}") from exc
    raise LLMUnavailable("Gemini API call failed after backoff.")


async def generate_structured(
    prompt: str,
    response_model: Type[T],
    system: str = "",
    images: Optional[Sequence[tuple[bytes | str, str]]] = None,
    temperature: float = 0.2,
) -> T:
    """
    Call Gemini with JSON schema mode, parse into `response_model`, and retry up to 2x
    feeding exact validation/JSON errors back. Uses on-disk cache when temperature <= 0.2.
    """
    settings = get_settings()
    img_parts = _build_image_parts(images)
    img_sig = hashlib.sha256(
        b"".join(
            (d.encode() if isinstance(d, str) else d) for d, _ in (images or [])
        )
    ).hexdigest()[:16]

    cache_key = hashlib.sha256(
        f"{settings.llm_model}|{response_model.__name__}|{system}|{prompt}|{img_sig}".encode()
    ).hexdigest()

    if temperature <= 0.2:
        cpath = _cache_path(cache_key)
        if cpath.exists():
            try:
                return response_model.model_validate_json(cpath.read_text(encoding="utf-8"))
            except ValidationError:
                pass

    client = _make_client()
    base_parts: list[Any] = [prompt, *img_parts]
    last_err = ""

    for attempt in range(3):
        parts = list(base_parts)
        if attempt > 0:
            parts.append(
                "\n\nYour previous JSON output failed Pydantic validation with:\n"
                f"{last_err}\nFix all errors and return valid JSON matching the schema."
            )

        cfg = types.GenerateContentConfig(
            system_instruction=system or None,
            response_mime_type="application/json",
            response_schema=response_model,
            temperature=temperature if attempt == 0 else 0.0,
        )

        t0 = time.perf_counter()
        resp = await _call_with_backoff(
            lambda: client.models.generate_content(
                model=settings.llm_model,
                contents=parts,
                config=cfg,
            )
        )
        latency_ms = int((time.perf_counter() - t0) * 1000)
        usage = getattr(resp, "usage_metadata", None)
        logger.info(
            "generate_structured model=%s schema=%s attempt=%d latency_ms=%d tokens=%s",
            settings.llm_model,
            response_model.__name__,
            attempt + 1,
            latency_ms,
            getattr(usage, "total_token_count", None),
        )

        raw_text = getattr(resp, "text", None) or ""
        if not raw_text:
            last_err = "Model returned empty text."
            continue

        try:
            data = json.loads(_strip_fences(raw_text))
            parsed = response_model.model_validate(data)
            if temperature <= 0.2:
                _cache_path(cache_key).write_text(
                    parsed.model_dump_json(), encoding="utf-8"
                )
            return parsed
        except (json.JSONDecodeError, ValidationError) as exc:
            last_err = str(exc)

    raise LLMBadOutput(
        f"Failed to parse {response_model.__name__} after 2 retries: {last_err}"
    )


async def generate_with_tools(
    messages: Sequence[str | types.Content],
    tools: Sequence[Callable[..., Any]],
    max_steps: int = 6,
    system: str = "",
    temperature: float = 0.2,
) -> tuple[str, list[TraceEntry]]:
    """
    Plain Python function-calling loop using google-genai.
    Returns (final_text, trace_entries).
    """
    settings = get_settings()
    client = _make_client()
    tool_map: dict[str, Callable[..., Any]] = {fn.__name__: fn for fn in tools}
    contents: list[Any] = list(messages)
    trace: list[TraceEntry] = []

    cfg = types.GenerateContentConfig(
        system_instruction=system or None,
        tools=list(tools),
        temperature=temperature,
    )

    for step in range(max_steps):
        t0 = time.perf_counter()
        resp = await _call_with_backoff(
            lambda: client.models.generate_content(
                model=settings.llm_model,
                contents=contents,
                config=cfg,
            )
        )
        latency_ms = int((time.perf_counter() - t0) * 1000)
        usage = getattr(resp, "usage_metadata", None)
        logger.info(
            "generate_with_tools step=%d latency_ms=%d tokens=%s",
            step + 1,
            latency_ms,
            getattr(usage, "total_token_count", None),
        )

        fn_calls = getattr(resp, "function_calls", None) or []
        if not fn_calls:
            return (getattr(resp, "text", None) or "").strip(), trace

        candidates = getattr(resp, "candidates", None) or []
        if candidates and getattr(candidates[0], "content", None):
            contents.append(candidates[0].content)

        fn_response_parts: list[types.Part] = []
        for fc in fn_calls:
            name = fc.name
            args = dict(fc.args or {})
            fn = tool_map.get(name)
            if fn is None:
                result_obj: Any = {"error": f"Unknown tool '{name}'"}
            else:
                try:
                    if inspect.iscoroutinefunction(fn):
                        result_obj = await fn(**args)
                    else:
                        result_obj = fn(**args)
                except Exception as exc:
                    result_obj = {"error": str(exc)}

            if isinstance(result_obj, BaseModel):
                payload = result_obj.model_dump()
            elif isinstance(result_obj, dict):
                payload = result_obj
            else:
                payload = {"result": str(result_obj)}

            flat_args: dict[str, str | int | float | bool | None] = {
                k: v if isinstance(v, (str, int, float, bool)) or v is None else str(v)
                for k, v in args.items()
            }
            trace.append(
                TraceEntry(
                    tool=name,
                    args=flat_args,
                    result_summary=json.dumps(payload)[:220],
                )
            )
            fn_response_parts.append(
                types.Part.from_function_response(name=name, response=payload)
            )

        contents.append(types.Content(role="user", parts=fn_response_parts))

    raise LLMBadOutput(f"Tool loop exceeded max_steps={max_steps} without final answer.")
