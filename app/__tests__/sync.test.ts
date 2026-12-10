import { Api, emptyState, Feed, load, merge, STORAGE_KEY, Storage, sync, Trip, Update } from "../src/sync";

const trip = (version: number, over: Partial<Trip> = {}): Trip => ({
  id: "FR-1042", passenger: "A", flight: "FR 1042", origin: "TEB", destination: "PBI",
  scheduledDeparture: "2026-01-01T15:00:00Z", estimatedDeparture: "2026-01-01T15:00:00Z", delayMinutes: 0,
  terminal: "B", gate: "B12", status: "SCHEDULED", pickup: "FBO", driverStatus: "PENDING", driverEtaMinutes: 0, version, ...over,
});
const update = (version: number, id = `u${version}`): Update => ({
  id, tripId: "FR-1042", version, kind: "DELAY", message: `m${version}`, createdAt: "2026-01-01T12:00:00Z",
});
const memory = (): Storage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: async (k) => data.get(k) ?? null, setItem: async (k, v) => { data.set(k, v); } };
};
const server = (t: Trip, updates: Update[]): Api => ({
  getTrip: async () => t,
  getUpdates: async (_id, since): Promise<Feed> => ({ updates: updates.filter((u) => u.version > since), version: t.version }),
});
const down: Api = { getTrip: async () => { throw new Error("offline"); }, getUpdates: async () => { throw new Error("offline"); } };

test("delay: trip and alert arrive once", async () => {
  const storage = memory();
  const delayed = trip(1, { delayMinutes: 45, status: "DELAYED" });
  const { state, fresh, offline } = await sync(server(delayed, [update(1)]), storage, "FR-1042");
  expect(offline).toBe(false);
  expect(state.trip?.status).toBe("DELAYED");
  expect(fresh).toHaveLength(1);
});

test("duplicate alerts are ignored, including repeats within one response and across syncs", async () => {
  const storage = memory();
  const api = server(trip(1), [update(1), update(1)]);
  const first = await sync(api, storage, "FR-1042");
  expect(first.state.updates).toHaveLength(1);
  const second = await sync(api, storage, "FR-1042");
  expect(second.fresh).toHaveLength(0);
  expect(second.state.updates).toHaveLength(1);
});

test("same alert redelivered with a different version number still counts once", () => {
  const base = merge(emptyState, trip(1), [update(1, "same")], "t").state;
  const again = merge(base, trip(1), [update(2, "same")], "t");
  expect(again.fresh).toHaveLength(0);
  expect(again.state.updates).toHaveLength(1);
});

test("offline: saved trip and updates are still available", async () => {
  const storage = memory();
  await sync(server(trip(2, { gate: "C3" }), [update(1), update(2)]), storage, "FR-1042");
  const result = await sync(down, storage, "FR-1042");
  expect(result.offline).toBe(true);
  expect(result.state.trip?.gate).toBe("C3");
  expect(result.state.updates).toHaveLength(2);
  expect(result.fresh).toHaveLength(0);
});

test("offline with nothing saved returns an empty state instead of crashing", async () => {
  const result = await sync(down, memory(), "FR-1042");
  expect(result.offline).toBe(true);
  expect(result.state.trip).toBeNull();
});

test("reconnecting asks only for changes after the last seen version", async () => {
  const storage = memory();
  await sync(server(trip(1), [update(1)]), storage, "FR-1042");
  const since: number[] = [];
  const api: Api = {
    getTrip: async () => trip(2),
    getUpdates: async (_id, s) => { since.push(s); return { updates: [update(2)], version: 2 }; },
  };
  const result = await sync(api, storage, "FR-1042");
  expect(since).toEqual([1]);
  expect(result.state.updates.map((u) => u.version)).toEqual([2, 1]);
});

test("a stale trip response does not roll the screen back", () => {
  const current = merge(emptyState, trip(3, { gate: "C3" }), [], "t").state;
  expect(merge(current, trip(2, { gate: "B12" }), [], "t").state.trip?.gate).toBe("C3");
});

test("a corrupt cache is discarded", async () => {
  const storage = memory();
  storage.data.set(STORAGE_KEY, "{not json");
  expect(await load(storage)).toEqual(emptyState);
});
