import { Platform } from "react-native";
import type { Api, Feed, Trip } from "./sync";

const BASE = Platform.OS === "web" ? "" : process.env.EXPO_PUBLIC_API_URL ?? "http://10.0.2.2:8080";
export const TRIP_ID = "FR-1042";

// Demo switch so the hosted page can show offline mode without touching the browser's network settings.
let forcedOffline = false;
export const setForcedOffline = (value: boolean) => { forcedOffline = value; };

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (forcedOffline) throw new Error("offline (simulated)");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(BASE + path, { ...init, signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export const api: Api = {
  getTrip: (id) => request<Trip>(`/api/trips/${id}`),
  getUpdates: (id, since) => request<Feed>(`/api/trips/${id}/updates?since=${since}`),
};

export const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export function postChange(key: string, body: object) {
  return request(`/api/trips/${TRIP_ID}/changes`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(body),
  });
}

export const resetDemo = () => request(`/api/trips/${TRIP_ID}/reset`, { method: "POST" });
