Today is {today}. Next Friday is {next_friday}.

Extract travel planning parameters from the user's request and any explicit overrides.
User message: "{message}"
Explicit overrides (use these whenever provided and non-empty):
- destination: {destination}
- num_days: {num_days}
- budget: {budget}
- currency: {currency}
- travelers: {travelers}
- start_date: {start_date}
- interests: {interests}

Rules:
- If destination is missing, infer it from the message.
- If start_date is missing, default to {next_friday} and record that in `assumptions`.
- If num_days is missing, default to 3 and record in `assumptions`.
- If budget_total is missing, default to 800.0 and record in `assumptions`.
- If currency is missing, default to "USD" (or match currency mentioned in message, e.g. INR, EUR, JPY).
- If travelers is missing, default to 1 and record in `assumptions`.
- Choose `travel_mode` ("walk"|"transit"|"drive") and `pace` ("relaxed"|"balanced"|"packed").
