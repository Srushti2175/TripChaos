from __future__ import annotations

import asyncio
import hashlib
import inspect
import json
import logging
from pathlib import Path
import time
from typing import Any, Callable, Optional, Sequence, Type, TypeVar

from openai import AsyncOpenAI, OpenAIError
from pydantic import BaseModel, ValidationError

from backend.app.config import get_settings
from backend.app.schemas import TraceEntry

logger = logging.getLogger("tripchaos.llm")

T = TypeVar("T", bound=BaseModel)

PROMPTS_DIR = Path(__file__).resolve().parents[2] / "prompts"


class LLMUnavailable(RuntimeError):
    """Raised when Grok API is missing credentials or unreachable after retries."""


class LLMBadOutput(RuntimeError):
    """Raised when Grok output fails Pydantic/JSON validation after retries."""


def load_prompt(name: str, **vars: Any) -> str:
    """Load a markdown prompt template from backend/prompts/{name}.md and format it."""
    path = PROMPTS_DIR / f"{name}.md"
    if not path.exists():
        raise FileNotFoundError(f"Prompt template not found: {path}")
    template = path.read_text(encoding="utf-8")
    return template.format(**vars) if vars else template


def _is_transient(exc: Exception) -> bool:
    if isinstance(exc, OpenAIError):
        # Check status code if available
        if hasattr(exc, 'status_code'):
            return exc.status_code in (429, 500, 502, 503, 504)
    msg = str(exc).lower()
    return any(tok in msg for tok in ("429", "rate", "503", "502", "504", "unavailable", "timeout"))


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


def _make_client() -> AsyncOpenAI:
    """Create Grok API client using OpenAI SDK."""
    settings = get_settings()
    if not settings.xai_api_key or settings.xai_api_key == "your_xai_api_key_here":
        raise LLMUnavailable(
            "XAI_API_KEY is not configured in backend/.env. "
            "Get your API key from https://console.x.ai/team/default/api-keys"
        )
    return AsyncOpenAI(
        api_key=settings.xai_api_key,
        base_url="https://api.x.ai/v1",
    )


async def _call_with_backoff(fn: Callable[[], Any]) -> Any:
    """Retry API calls with exponential backoff on transient errors."""
    for attempt in range(4):
        try:
            return await fn()
        except Exception as exc:
            if _is_transient(exc) and attempt < 3:
                await asyncio.sleep(1.2 * (2**attempt))
                continue
            raise LLMUnavailable(f"Grok API call failed: {exc}") from exc
    raise LLMUnavailable("Grok API call failed after backoff.")


async def generate_structured(
    prompt: str,
    response_model: Type[T],
    system: str = "",
    images: Optional[Sequence[tuple[bytes | str, str]]] = None,
    temperature: float = 0.2,
) -> T:
    """
    Call Grok API with structured output mode (JSON schema), parse into `response_model`,
    and retry up to 2x feeding exact validation/JSON errors back.
    Uses on-disk cache when temperature <= 0.2.
    
    Note: images parameter is currently ignored as Grok vision support requires different models.
    """
    settings = get_settings()
    
    # Build cache key (excluding images for now since Grok vision is separate)
    cache_key = hashlib.sha256(
        f"{settings.llm_model}|{response_model.__name__}|{system}|{prompt}".encode()
    ).hexdigest()

    # Check cache for deterministic calls
    if temperature <= 0.2:
        cpath = _cache_path(cache_key)
        if cpath.exists():
            try:
                return response_model.model_validate_json(cpath.read_text(encoding="utf-8"))
            except ValidationError:
                pass

    client = _make_client()
    last_err = ""

    # Retry loop with error feedback
    for attempt in range(3):
        messages: list[dict[str, Any]] = []
        
        if system:
            messages.append({"role": "system", "content": system})
        
        user_content = prompt
        if attempt > 0:
            user_content += (
                "\n\nYour previous JSON output failed Pydantic validation with:\n"
                f"{last_err}\nFix all errors and return valid JSON matching the schema."
            )
        
        messages.append({"role": "user", "content": user_content})

        t0 = time.perf_counter()
        try:
            # Grok structured outputs using JSON schema
            response = await _call_with_backoff(
                lambda: client.chat.completions.create(
                    model=settings.llm_model,
                    messages=messages,
                    temperature=temperature if attempt == 0 else 0.0,
                    response_format={
                        "type": "json_schema",
                        "json_schema": {
                            "name": response_model.__name__,
                            "schema": response_model.model_json_schema(),
                            "strict": True,
                        }
                    }
                )
            )
        except Exception as exc:
            raise LLMUnavailable(f"Grok API error: {exc}") from exc

        latency_ms = int((time.perf_counter() - t0) * 1000)
        usage = response.usage
        logger.info(
            "generate_structured model=%s schema=%s attempt=%d latency_ms=%d tokens=%s",
            settings.llm_model,
            response_model.__name__,
            attempt + 1,
            latency_ms,
            usage.total_tokens if usage else None,
        )

        raw_text = response.choices[0].message.content or ""
        if not raw_text:
            last_err = "Model returned empty content."
            continue

        try:
            data = json.loads(_strip_fences(raw_text))
            parsed = response_model.model_validate(data)
            
            # Cache successful results for deterministic calls
            if temperature <= 0.2:
                _cache_path(cache_key).write_text(
                    parsed.model_dump_json(), encoding="utf-8"
                )
            return parsed
        except (json.JSONDecodeError, ValidationError) as exc:
            last_err = str(exc)

    raise LLMBadOutput(
        f"Failed to parse {response_model.__name__} after 3 retries: {last_err}"
    )


async def generate_with_tools(
    messages: Sequence[str | dict[str, Any]],
    tools: Sequence[Callable[..., Any]],
    max_steps: int = 6,
    system: str = "",
    temperature: float = 0.2,
) -> tuple[str, list[TraceEntry]]:
    """
    Grok function-calling loop using OpenAI SDK.
    Converts Python functions to OpenAI tool format and executes them.
    Returns (final_text, trace_entries).
    """
    settings = get_settings()
    client = _make_client()
    tool_map: dict[str, Callable[..., Any]] = {fn.__name__: fn for fn in tools}
    
    # Convert tools to OpenAI format
    tool_definitions = []
    for fn in tools:
        sig = inspect.signature(fn)
        params = {}
        required = []
        
        for name, param in sig.parameters.items():
            param_type = "string"  # default
            if param.annotation != inspect.Parameter.empty:
                if param.annotation == int:
                    param_type = "integer"
                elif param.annotation == float:
                    param_type = "number"
                elif param.annotation == bool:
                    param_type = "boolean"
            
            params[name] = {"type": param_type}
            if param.default == inspect.Parameter.empty:
                required.append(name)
        
        tool_definitions.append({
            "type": "function",
            "function": {
                "name": fn.__name__,
                "description": fn.__doc__ or f"Call {fn.__name__}",
                "parameters": {
                    "type": "object",
                    "properties": params,
                    "required": required,
                }
            }
        })
    
    # Build conversation history
    conversation: list[dict[str, Any]] = []
    if system:
        conversation.append({"role": "system", "content": system})
    
    for msg in messages:
        if isinstance(msg, str):
            conversation.append({"role": "user", "content": msg})
        else:
            conversation.append(msg)
    
    trace: list[TraceEntry] = []

    for step in range(max_steps):
        t0 = time.perf_counter()
        response = await _call_with_backoff(
            lambda: client.chat.completions.create(
                model=settings.llm_model,
                messages=conversation,
                tools=tool_definitions,
                temperature=temperature,
            )
        )
        latency_ms = int((time.perf_counter() - t0) * 1000)
        usage = response.usage
        logger.info(
            "generate_with_tools step=%d latency_ms=%d tokens=%s",
            step + 1,
            latency_ms,
            usage.total_tokens if usage else None,
        )

        message = response.choices[0].message
        conversation.append(message.model_dump())

        # Check if model wants to call tools
        if not message.tool_calls:
            return (message.content or "").strip(), trace

        # Execute tool calls
        for tool_call in message.tool_calls:
            name = tool_call.function.name
            args = json.loads(tool_call.function.arguments)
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

            # Convert result to dict
            if isinstance(result_obj, BaseModel):
                payload = result_obj.model_dump()
            elif isinstance(result_obj, dict):
                payload = result_obj
            else:
                payload = {"result": str(result_obj)}

            # Record trace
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
            
            # Add tool response to conversation
            conversation.append({
                "role": "tool",
                "tool_call_id": tool_call.id,
                "content": json.dumps(payload),
            })

    raise LLMBadOutput(f"Tool loop exceeded max_steps={max_steps} without final answer.")
