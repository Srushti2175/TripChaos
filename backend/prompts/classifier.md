Classify the user's travel disruption message into a structured DisruptionEvent.

User message: "{message}"
Trip context: destination={destination}, num_days={num_days}

Mapping rules:
- Flight delay -> type="flight_delayed", extract delay_hours (default 2.0) and day (default 1).
- Train cancellation/delay -> type="train_cancelled", extract delay_hours (default 2.0) and day (default 1).
- Rain/storm/pouring -> type="rain", extract day (default 1).
- Attraction/venue/museum/fort closed -> type="attraction_closed", extract closed_place and day (default 1).
- Budget cut/less money left -> type="budget_exceeded", extract new_budget and day (default 1).
- Anything else -> type="other", put concise summary in details and day (default 1).
