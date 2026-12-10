import type { Trip } from "./sync";

export type Phase = "UPCOMING" | "BOARDING" | "TAXI" | "CLIMB" | "CRUISE" | "DESCENT" | "LANDED" | "CANCELLED";
export const PHASES: Phase[] = ["BOARDING", "TAXI", "CLIMB", "CRUISE", "DESCENT", "LANDED"];
export const FLIGHT_MINUTES = 130;
export const AIRBORNE: Phase[] = ["CLIMB", "CRUISE", "DESCENT"];

/** Where the flight is, derived from the (possibly delayed) departure time. Delays shift every phase. */
export function flightPhase(
  nowMs: number, estimatedDeparture: string, status: Trip["status"], flightMinutes = FLIGHT_MINUTES,
): { phase: Phase; progress: number; minutes: number } {
  const minutes = (nowMs - new Date(estimatedDeparture).getTime()) / 60000;
  const progress = Math.min(1, Math.max(0, minutes / flightMinutes));
  let phase: Phase;
  if (status === "CANCELLED") phase = "CANCELLED";
  else if (minutes < -45) phase = "UPCOMING";
  else if (minutes < -15) phase = "BOARDING";
  else if (minutes < 0) phase = "TAXI";
  else if (minutes < 20) phase = "CLIMB";
  else if (minutes < flightMinutes - 25) phase = "CRUISE";
  else if (minutes < flightMinutes) phase = "DESCENT";
  else phase = "LANDED";
  return { phase, progress, minutes };
}

export const PHASE_STOPS: { phase: Phase; label: string; minutes: number }[] = [
  { phase: "BOARDING", label: "Boarding", minutes: -45 },
  { phase: "TAXI", label: "Taxi", minutes: -15 },
  { phase: "CLIMB", label: "Takeoff", minutes: 0 },
  { phase: "CRUISE", label: "Cruise", minutes: 20 },
  { phase: "DESCENT", label: "Descent", minutes: FLIGHT_MINUTES - 25 },
  { phase: "LANDED", label: "Landing", minutes: FLIGHT_MINUTES },
];

/** Clock time of each stop, from the current (possibly delayed) departure. */
export const phaseTimes = (estimatedDeparture: string) => {
  const base = new Date(estimatedDeparture).getTime();
  return PHASE_STOPS.map((p) => ({ ...p, at: base + p.minutes * 60000 }));
};
