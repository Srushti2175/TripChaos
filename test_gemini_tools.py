
import asyncio
from backend.app.services.llm import generate_with_tools

def lookup_demo(place: str) -> dict:
    """Look up a demo place and return its details."""
    return {
        "place": place,
        "city": "Pune",
        "message": "Demo place found successfully"
    }

async def main():
    result, trace = await generate_with_tools(
        messages=[
            "You must call the lookup_demo tool with place='Shaniwar Wada'. "
            "After receiving its result, tell me what city it is in."
        ],
        tools=[lookup_demo],
        system="Always use the provided tool when asked to look up a place."
    )

    print("\nFINAL RESPONSE:", result)
    print("\nTOOL TRACE:", trace)

asyncio.run(main())
