# Requirements Document

## Introduction

The Plan Trip page currently presents all journey fields in a single long form. This feature restructures that page into a two-step flow. In step 1 the user sees an interactive map alongside only the source and destination inputs. When they click "Make My Plan", the backend geocodes both locations, pins them on the map with a route line, and reveals the full journey form in step 2 on the same page. The body background color is also changed from parchment (#F0DFC1) to sky blue (#5ba9d4) across the entire application.

## Glossary

| Term | Definition |
|---|---|
| **Planner Page** | The `/app/plan` route rendered by `PlannerPage.tsx` |
| **Step 1** | The initial view showing the map, source input, and destination input |
| **Step 2** | The expanded view showing the full journey form below the map, revealed after geocoding |
| **Route line** | A straight or road-following polyline drawn on the map between the source and destination pins |
| **Geocode endpoint** | The backend route that accepts source and destination strings and returns latitude/longitude for each |
| **Full journey form** | The existing `SetupForm` fields: dates, travelers, currency, budget, transport mode, pace, food preference, and interests |
| **Journey plan** | The AI-generated itinerary, budget breakdown, and hotel suggestions returned by the existing `/api/journey` endpoint |
| **Parchment** | The former global background color #F0DFC1 |
| **Sky blue** | The new global background color #5ba9d4 |

## Requirements

### Requirement 1: Step 1 Layout

**User Story:** As a traveler, I want the Plan Trip page to open with a map and just source/destination inputs so I can quickly orient my trip before seeing all the details.

#### Acceptance Criteria

1.1 WHEN the user navigates to the Planner Page, THE Planner Page SHALL display a full-width interactive map occupying the top section of the viewport.

1.2 WHEN the user navigates to the Planner Page, THE Planner Page SHALL display a "From" source text input and a "To" destination text input below the map.

1.3 WHEN the user navigates to the Planner Page, THE Planner Page SHALL display a "Make My Plan" button below the source and destination inputs.

1.4 WHILE the user is on the Planner Page in Step 1, THE Planner Page SHALL NOT display the dates, travelers, budget, transport mode, pace, food preference, or interests fields.

1.5 WHEN the user navigates to the Planner Page, THE Planner Page SHALL initialize the map centered on a default world view with no pins or route line.

---

### Requirement 2: Geocoding on Make My Plan

**User Story:** As a traveler, I want clicking "Make My Plan" to immediately show my two locations on the map so I know the system understood where I want to go.

#### Acceptance Criteria

2.1 WHEN the user clicks "Make My Plan" with both source and destination filled in, THE Planner Page SHALL call the geocode endpoint with the source and destination values.

2.2 WHILE the geocode request is in flight, THE Planner Page SHALL disable the "Make My Plan" button and display a loading indicator on it.

2.3 WHEN the geocode endpoint returns coordinates for both locations, THE Planner Page SHALL place a pin on the map at the source coordinates and a pin at the destination coordinates.

2.4 WHEN the geocode endpoint returns coordinates for both locations, THE Planner Page SHALL draw a route line on the map connecting the source pin to the destination pin.

2.5 WHEN the geocode endpoint returns coordinates for both locations, THE Planner Page SHALL fit the map viewport to include both pins with appropriate padding.

2.6 IF the user clicks "Make My Plan" and the source field is empty, THEN THE Planner Page SHALL display an inline validation error on the source field and SHALL NOT call the geocode endpoint.

2.7 IF the user clicks "Make My Plan" and the destination field is empty, THEN THE Planner Page SHALL display an inline validation error on the destination field and SHALL NOT call the geocode endpoint.

2.8 IF the geocode endpoint returns an error or cannot resolve one or both locations, THEN THE Planner Page SHALL display an error message and SHALL NOT advance to Step 2.

---

### Requirement 3: Step 2 Form Reveal

**User Story:** As a traveler, I want the full journey details form to appear on the same page after my locations are confirmed on the map, so I can fill in my preferences without losing sight of my route.

#### Acceptance Criteria

3.1 WHEN the geocode endpoint returns valid coordinates for both locations, THE Planner Page SHALL reveal the full journey form below the map section without navigating to a new page.

3.2 WHEN the full journey form is revealed, THE Planner Page SHALL pre-populate the source and destination fields in the form with the values already entered in Step 1.

3.3 WHEN the full journey form is revealed, THE Planner Page SHALL smoothly scroll the viewport to bring the form into view.

3.4 WHILE the user is in Step 2, THE Planner Page SHALL keep the map and its pins visible above the form.

3.5 WHEN the user submits the full journey form, THE Planner Page SHALL call the existing `/api/journey` endpoint with all form field values including the geocoded coordinates.

---

### Requirement 4: Geocode Backend Endpoint

**User Story:** As a developer, I need a dedicated geocode endpoint so the frontend can resolve location strings to coordinates independently of the full journey planning call.

#### Acceptance Criteria

4.1 THE geocode endpoint SHALL accept a JSON body containing a `source` string and a `destination` string.

4.2 WHEN the geocode endpoint receives valid location strings, THE geocode endpoint SHALL return a JSON response containing the latitude and longitude for the source and the latitude and longitude for the destination.

4.3 IF the geocode endpoint cannot resolve the source string to coordinates, THEN THE geocode endpoint SHALL return a 422 response with an error message identifying the source as unresolvable.

4.4 IF the geocode endpoint cannot resolve the destination string to coordinates, THEN THE geocode endpoint SHALL return a 422 response with an error message identifying the destination as unresolvable.

4.5 THE geocode endpoint SHALL reuse the existing `geocode` tool implementation in `backend/app/services/tools/geocode.py`.

---

### Requirement 5: Global Background Color Change

**User Story:** As a user, I want the app background to feel fresh and travel-inspired with the new sky blue color.

#### Acceptance Criteria

5.1 THE application SHALL render the body background color as #5ba9d4 on all pages.

5.2 THE application SHALL NOT change the background color of card, tile, tile-amber, or card-inner components when the global background color is updated.

5.3 THE application SHALL maintain sufficient contrast between body text (#1F3123 forest) and the new sky-blue background (#5ba9d4) on all pages.
