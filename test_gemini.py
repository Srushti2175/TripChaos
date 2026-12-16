import asyncio
from pydantic import BaseModel
from backend.app.services.llm import generate_structured

class TestResponse(BaseModel):
    message: str

async def main():
    result = await generate_structured(
        prompt="Reply with a short message confirming that TripChaos is connected to Gemini.",
        response_model=TestResponse
    )
    print(result)

asyncio.run(main())