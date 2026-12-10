# FlightReady

Travel companion for private aviation passengers: flight status, terminal directions,
pickup details and delay alerts. React Native (Expo) app + Spring Boot API.

    app/       Expo React Native app (also builds for web)
    backend/   Spring Boot 3 API (Java 17), in-memory store

## What it does
- Itinerary API with a version number per trip and a sync feed: `GET /api/trips/{id}/updates?since=N`
- Airline changes arrive at `POST /api/trips/{id}/changes` with an `Idempotency-Key` header
- Delays are absolute ("45 min after schedule"), so replays are harmless
- A repeated key, or a change that is already true, never creates a second alert
- Driver tracking is a one-way state machine (assigned, en route with ETA, arrived); a late message cannot move it backwards
- The app derives the flight phase (boarding, taxi, climb, cruise, descent, landed) from the departure time, so delays shift it
- Interactive 3D jet (three.js, web build): drag to orbit; it climbs and tilts with the flight phase and its beacon follows status
- UI: full-bleed night-scene 3D stage, flip-digit departure time, boarding-pass ticket (changed fields highlight), flight timeline with delay-aware clock times, and a collapsible simulator
- The app saves the trip and alerts on the device and serves them when offline
- The app asks only for changes after its last seen version, and ignores alerts it already has

## Run
    # API (needs Java 17 and Maven)
    cd backend && mvn spring-boot:run

    # App
    cd app && npm install
    npm run web                                  # browser
    EXPO_PUBLIC_API_URL=http://<your-ip>:8080 npx expo start   # phone via Expo Go

Single image with the web build served by the API: `docker build -t flightready . && docker run -p 8080:8080 flightready`

## Test
    cd backend && mvn test          # service rules + MockMvc API tests
    cd app && npm test && npm run typecheck

Covered: flight phases and delay shifts, driver ordering, delays, duplicate alerts (same key, same fact, repeats inside one response),
offline access (cached trip, cold start with no cache), incremental sync, stale responses.

## Limits (honest list)
- Sample data only. No real flight data feed; the demo buttons play the airline.
- The 3D jet is web only; native builds show a placeholder. The jet model is generic, not a specific aircraft.
- In-app alerts only. No push notifications yet.
- No login, and state is in memory and shared by all visitors. Do not use real passenger data.
- Directions are generic steps built from terminal and gate, not indoor maps.
