// Offline-first sync. Pure logic (no React Native imports) so it is unit-tested in Node.

export type DriverStatus = "PENDING" | "ASSIGNED" | "EN_ROUTE" | "ARRIVED";
export type Trip = {
  id: string; passenger: string; flight: string; origin: string; destination: string;
  scheduledDeparture: string; estimatedDeparture: string; delayMinutes: number;
  terminal: string; gate: string; status: "SCHEDULED" | "DELAYED" | "CANCELLED";
  pickup: string; driverStatus: DriverStatus; driverEtaMinutes: number; version: number;
};
export type Update = { id: string; tripId: string; version: number; kind: string; message: string; createdAt: string };
export type State = { trip: Trip | null; updates: Update[]; version: number; syncedAt: string | null };
export type Feed = { updates: Update[]; version: number };

export interface Storage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}
export interface Api {
  getTrip(id: string): Promise<Trip>;
  getUpdates(id: string, since: number): Promise<Feed>;
}

export const STORAGE_KEY = "flightready.state.v1";
export const emptyState: State = { trip: null, updates: [], version: 0, syncedAt: null };

/** Merge server data into local state. Repeated alerts (same id) are dropped; stale trip snapshots are ignored. */
export function merge(state: State, trip: Trip, incoming: Update[], now: string): { state: State; fresh: Update[] } {
  const seen = new Set(state.updates.map((u) => u.id));
  const fresh = incoming.filter((u) => {
    if (seen.has(u.id)) return false;
    seen.add(u.id);
    return true;
  });
  const updates = [...state.updates, ...fresh].sort((a, b) => b.version - a.version);
  const keepCurrent = state.trip !== null && trip.version < state.trip.version;
  return {
    fresh,
    state: {
      trip: keepCurrent ? state.trip : trip,
      updates,
      version: updates.reduce((max, u) => Math.max(max, u.version), state.version),
      syncedAt: now,
    },
  };
}

export async function load(storage: Storage): Promise<State> {
  try {
    const raw = await storage.getItem(STORAGE_KEY);
    return raw ? { ...emptyState, ...JSON.parse(raw) } : emptyState;
  } catch {
    return emptyState; // corrupt cache: start clean
  }
}

/** Fetch changes since the last seen version. If the network fails, serve the saved trip instead. */
export async function sync(
  api: Api, storage: Storage, tripId: string, now: () => string = () => new Date().toISOString(),
): Promise<{ state: State; fresh: Update[]; offline: boolean }> {
  const cached = await load(storage);
  try {
    const [trip, feed] = await Promise.all([api.getTrip(tripId), api.getUpdates(tripId, cached.version)]);
    const { state, fresh } = merge(cached, trip, feed.updates, now());
    await storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { state, fresh, offline: false };
  } catch {
    return { state: cached, fresh: [], offline: true };
  }
}
