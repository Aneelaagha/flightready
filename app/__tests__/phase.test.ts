import { flightPhase } from "../src/phase";

const dep = "2026-01-01T15:00:00Z";
const at = (minutesFromDeparture: number) => new Date(dep).getTime() + minutesFromDeparture * 60000;

test.each([
  [-120, "UPCOMING"], [-30, "BOARDING"], [-5, "TAXI"], [0, "CLIMB"], [19, "CLIMB"],
  [20, "CRUISE"], [104, "CRUISE"], [105, "DESCENT"], [129, "DESCENT"], [130, "LANDED"],
])("%d minutes from departure is %s", (minutes, expected) => {
  expect(flightPhase(at(minutes), dep, "SCHEDULED").phase).toBe(expected);
});

test("a delay pushes every phase later", () => {
  const now = at(-30);
  expect(flightPhase(now, dep, "SCHEDULED").phase).toBe("BOARDING");
  const delayed = new Date(new Date(dep).getTime() + 45 * 60000).toISOString();
  expect(flightPhase(now, delayed, "DELAYED").phase).toBe("UPCOMING");
});

test("cancelled overrides the schedule", () => {
  expect(flightPhase(at(40), dep, "CANCELLED").phase).toBe("CANCELLED");
});

test("progress stays between 0 and 1 and matches elapsed time", () => {
  expect(flightPhase(at(-500), dep, "SCHEDULED").progress).toBe(0);
  expect(flightPhase(at(65), dep, "SCHEDULED").progress).toBeCloseTo(0.5);
  expect(flightPhase(at(900), dep, "SCHEDULED").progress).toBe(1);
});

import { phaseTimes } from "../src/phase";

test("phase clock times follow the departure and shift with a delay", () => {
  const stops = phaseTimes(dep);
  expect(stops.map((p) => p.phase)).toEqual(["BOARDING", "TAXI", "CLIMB", "CRUISE", "DESCENT", "LANDED"]);
  expect(stops[0].at).toBe(new Date(dep).getTime() - 45 * 60000);
  expect(stops[5].at).toBe(new Date(dep).getTime() + 130 * 60000);
  const later = phaseTimes(new Date(new Date(dep).getTime() + 45 * 60000).toISOString());
  expect(later[3].at - stops[3].at).toBe(45 * 60000);
});
