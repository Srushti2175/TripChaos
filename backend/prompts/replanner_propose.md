Destination: {destination} (Day {day}, {date})
Disruption: {event_type} — {details}
Weather context: {weather_context}
Remaining budget for replacements: {remaining_budget} {currency}

AFFECTED ACTIVITIES (propose updates ONLY for these IDs):
{affected_text}

FIXED / UNAFFECTED ACTIVITIES ON THIS DAY (DO NOT MODIFY OR OVERLAP):
{unaffected_text}

Candidate nearby alternatives (prefer these if suitable):
{candidates_text}

Rules:
- Only output updates for affected activity IDs (or add a replacement if needed).
- Keep times within 07:00-23:00 with >=20m travel gap and no overlaps with fixed activities.
- If disruption is rain, set `indoor=true` for replacements.
- Provide a concise one-line `reason` for every update.
