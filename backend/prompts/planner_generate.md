Plan a {num_days}-day itinerary for {destination} starting {start_date} for {travelers} traveler(s).
Total budget: {budget_total} {currency} (target ~{daily_budget} {currency}/day).
Interests: {interests}
Preferences: food={food_pref}, mobility={mobility_pref}, travel_mode={travel_mode}, pace={pace}.

Weather forecast:
{weather_summary}

Strict Rules:
1. Produce 3 to 5 chronological activities per day (relaxed=3, balanced=4, packed=5).
2. Use IDs formatted as "d{{day}}-a{{index}}" (e.g. "d1-a1", "d1-a2").
3. Every activity MUST be within 07:00 to 23:00 (HH:MM) with NO overlaps and >= 20 min gap between stops (or include a transport item).
4. Include BOTH lunch and dinner (`category="food"`) each day.
5. Group nearby real places on the same day. ONLY use real, verifiable places in {destination}.
6. Set realistic `opens` and `closes` ("HH:MM"), `indoor` (true/false), and `cost` >= 0 so total trip cost <= {budget_total} {currency}.
7. On rainy days, prefer indoor venues (`indoor=true`).
