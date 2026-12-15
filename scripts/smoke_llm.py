from __future__ import annotations

import asyncio
from pydantic import BaseModel

from backend.app.services.llm import generate_structured


class SmokeReply(BaseModel):
    status: str
    city: str
    note: str


async def main() -> None:
    res = await generate_structured(
        prompt="Respond with status='ok', city='Kyoto', and a 5-word travel tip in note.",
        response_model=SmokeReply,
        temperature=0.0,
    )
    print("SMOKE_LLM_OK:", res.model_dump_json())


if __name__ == "__main__":
    asyncio.run(main())
