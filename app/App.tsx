import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { api, newKey, postChange, resetDemo, setForcedOffline, TRIP_ID } from "./src/api";
import Jet3D from "./src/Jet3D";
import { flightPhase, phaseTimes, PHASES } from "./src/phase";
import { DriverStatus, emptyState, State, sync } from "./src/sync";
import { Barcode, C, MONO, SplitFlap } from "./src/ui";

const hm = (v: string | number) =>
  new Date(v).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const AIRPORTS: Record<string, string> = { TEB: "Teterboro", PBI: "Palm Beach Intl" };
const DRIVER_STEPS: { id: DriverStatus; label: string }[] = [
  { id: "ASSIGNED", label: "Driver assigned" }, { id: "EN_ROUTE", label: "On the way" }, { id: "ARRIVED", label: "Waiting at the door" },
];

function Chip({ label, onPress, on }: { label: string; onPress: () => void; on?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={[s.chip, on && s.chipOn]}>
      <Text style={[s.chipText, on && { color: C.paper }]}>{label}</Text>
    </Pressable>
  );
}

function Field({ label, value, hot }: { label: string; value: string; hot?: boolean }) {
  return (
    <View style={[s.field, hot && s.fieldHot]}>
      <Text style={s.fieldLabel}>{label}</Text>
      <Text style={s.fieldValue}>{value}</Text>
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={s.section}>
      <Text style={s.sectionTitle}>{title}</Text>
      {children}
    </View>
  );
}

export default function App() {
  const { width } = useWindowDimensions();
  const wide = width >= 960;
  const [state, setState] = useState<State>(emptyState);
  const [offline, setOffline] = useState(false);
  const [forced, setForced] = useState(false);
  const [banner, setBanner] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [skewMin, setSkewMin] = useState(0);
  const [nowMs, setNowMs] = useState(Date.now());
  const [flash, setFlash] = useState<string[]>([]);
  const [showSim, setShowSim] = useState(true);
  const lastChange = useRef<{ key: string; body: object } | null>(null);
  const gateToggle = useRef(false);
  const prev = useRef<Record<string, string> | null>(null);

  const refresh = useCallback(async () => {
    const result = await sync(api, AsyncStorage, TRIP_ID);
    setState(result.state);
    setOffline(result.offline);
    setLoaded(true);
    if (result.fresh.length) {
      setBanner(result.fresh.map((u) => u.message).join(" "));
      setTimeout(() => setBanner(""), 6000);
    }
  }, []);

  useEffect(() => {
    refresh();
    const poll = setInterval(refresh, 8000);
    const tick = setInterval(() => setNowMs(Date.now()), 5000);
    return () => { clearInterval(poll); clearInterval(tick); };
  }, [refresh]);

  const { trip } = state;
  useEffect(() => {
    if (!trip) return undefined;
    const cur = { gate: trip.gate, terminal: trip.terminal, departs: trip.estimatedDeparture };
    const before = prev.current;
    prev.current = cur;
    if (!before) return undefined;
    const changed = Object.keys(cur).filter((k) => cur[k as keyof typeof cur] !== before[k]);
    if (!changed.length) return undefined;
    setFlash(changed);
    const timer = setTimeout(() => setFlash([]), 6000);
    return () => clearTimeout(timer);
  }, [trip?.gate, trip?.terminal, trip?.estimatedDeparture]); // eslint-disable-line react-hooks/exhaustive-deps

  const send = async (body: object, key = newKey()) => {
    lastChange.current = { key, body };
    try { await postChange(key, body); } catch { setBanner("Could not reach the airline feed."); }
    refresh();
  };

  const clock = nowMs + skewMin * 60000;
  const flight = trip ? flightPhase(clock, trip.estimatedDeparture, trip.status) : null;
  const phaseIndex = flight ? PHASES.indexOf(flight.phase as (typeof PHASES)[number]) : -1;
  const jumpTo = (minutes: number) => {
    if (trip) setSkewMin((new Date(trip.estimatedDeparture).getTime() - Date.now()) / 60000 + minutes);
  };
  const driverIndex = trip ? DRIVER_STEPS.findIndex((d) => d.id === trip.driverStatus) : -1;
  const statusColor = !trip ? C.mute : trip.status === "CANCELLED" ? C.red : trip.status === "DELAYED" ? C.amber : "#7fc08a";

  const stage = (
    <View style={[s.stage, wide ? { flex: 1 } : { height: 400 }]}>
      <Jet3D status={trip?.status ?? "SCHEDULED"} phase={flight?.phase ?? "UPCOMING"} />
      <View style={[s.overlayTop, noTouch]}>
        <Text style={s.brand}>FLIGHTREADY</Text>
        <Text style={s.hint}>{offline ? `OFFLINE · SAVED ${state.syncedAt ? hm(state.syncedAt) : "--:--"}` : "DRAG TO ORBIT"}</Text>
      </View>
      {!!banner && <View style={[s.toast, noTouch]}><Text style={s.toastText}>{banner}</Text></View>}
      {trip && flight && (
        <View style={[s.overlayBottom, noTouch]}>
          <Text style={s.kicker}>{trip.flight} · {trip.origin} → {trip.destination}</Text>
          <SplitFlap text={hm(trip.estimatedDeparture)} size={wide ? 64 : 46} color={statusColor} />
          <View style={s.statusRow}>
            <View style={[s.dot, { backgroundColor: statusColor }]} />
            <Text style={[s.status, { color: statusColor }]}>
              {trip.status === "DELAYED" ? `DELAYED +${trip.delayMinutes} MIN` : trip.status === "CANCELLED" ? "CANCELLED" : "ON TIME"}
            </Text>
            <Text style={s.phaseNow}>
              {flight.phase === "UPCOMING" ? `BOARDS ${hm(new Date(trip.estimatedDeparture).getTime() - 45 * 60000)}` : `${flight.phase} · ${Math.round(flight.progress * 100)}%`}
            </Text>
          </View>
        </View>
      )}
    </View>
  );

  const panel = (
    <ScrollView style={wide ? s.panelWide : undefined} contentContainerStyle={s.panelBody}>
      {!trip || !flight ? (
        <Text style={s.muted}>{loaded ? "No saved trip yet and no connection." : "Loading trip..."}</Text>
      ) : (
        <>
          <View style={s.ticketMain}>
            <View style={s.rowBetween}>
              <Text style={s.eyebrow}>BOARDING PASS</Text>
              <Text style={s.eyebrow}>{trip.flight}</Text>
            </View>
            <View style={s.route}>
              <View>
                <Text style={s.code}>{trip.origin}</Text>
                <Text style={s.city}>{AIRPORTS[trip.origin] ?? trip.origin}</Text>
              </View>
              <View style={s.arc}>
                <View style={s.arcLine} />
                <View style={[s.arcPlane, { left: `${6 + flight.progress * 88}%` }]} />
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={s.code}>{trip.destination}</Text>
                <Text style={s.city}>{AIRPORTS[trip.destination] ?? trip.destination}</Text>
              </View>
            </View>
            <Text style={s.eyebrow}>PASSENGER</Text>
            <Text style={s.passenger}>{trip.passenger.toUpperCase()}</Text>
          </View>
          <View style={s.ticketStub}>
            <View style={[s.notch, { left: -10 }]} /><View style={[s.notch, { right: -10 }]} />
            <View style={s.fields}>
              <Field label="GATE" value={trip.gate} hot={flash.includes("gate")} />
              <Field label="TERMINAL" value={trip.terminal} hot={flash.includes("terminal")} />
              <Field label="DEPARTS" value={hm(trip.estimatedDeparture)} hot={flash.includes("departs")} />
              <Field label="BOARDS" value={hm(new Date(trip.estimatedDeparture).getTime() - 45 * 60000)} hot={flash.includes("departs")} />
            </View>
            <Barcode seed={trip.id} />
          </View>

          <Section title="FLIGHT TIMELINE">
            {phaseTimes(trip.estimatedDeparture).map((stop, i, all) => {
              const done = flight.phase !== "CANCELLED" && phaseIndex > i;
              const now = flight.phase !== "CANCELLED" && phaseIndex === i;
              return (
                <View key={stop.phase} style={s.railRow}>
                  <View style={s.railCol}>
                    {i < all.length - 1 && <View style={[s.railLine, done && { backgroundColor: C.ink }]} />}
                    <View style={[s.railDot, done && { backgroundColor: C.ink }, now && s.railNow]} />
                  </View>
                  <Text style={[s.railLabel, now && s.bold, flight.phase === "CANCELLED" && s.struck]}>{stop.label}</Text>
                  <Text style={[s.railTime, now && s.bold, flight.phase === "CANCELLED" && s.struck]}>{hm(stop.at)}</Text>
                </View>
              );
            })}
          </Section>

          <Section title="GROUND">
            <Text style={s.body}>{trip.pickup}</Text>
            {trip.driverStatus === "EN_ROUTE" && (
              <View style={s.eta}><Text style={s.etaNumber}>{trip.driverEtaMinutes}</Text><Text style={s.etaUnit}>MIN{"\n"}AWAY</Text></View>
            )}
            {DRIVER_STEPS.map((step, i) => (
              <View key={step.id} style={s.railRow}>
                <View style={s.railCol}>
                  {i < DRIVER_STEPS.length - 1 && <View style={[s.railLine, i < driverIndex && { backgroundColor: C.ink }]} />}
                  <View style={[s.railDot, i < driverIndex && { backgroundColor: C.ink }, i === driverIndex && s.railNow]} />
                </View>
                <Text style={[s.railLabel, i === driverIndex && s.bold]}>{step.label}</Text>
              </View>
            ))}
            <Text style={[s.eyebrow, { marginTop: 12 }]}>TERMINAL {trip.terminal} → GATE {trip.gate}</Text>
            <Text style={s.body}>Enter through the private aviation entrance, check in at the FBO desk with photo ID, then walk to the gate when boarding is called.</Text>
          </Section>

          <Section title={`ACTIVITY (${state.updates.length})`}>
            {state.updates.length === 0 && <Text style={s.muted}>No updates yet.</Text>}
            {state.updates.map((u) => (
              <View key={u.id} style={s.feedRow}>
                <Text style={s.feedTime}>{hm(u.createdAt)}</Text>
                <Text style={s.feedText}>{u.message}</Text>
              </View>
            ))}
          </Section>

          <View style={s.sim}>
            <Pressable onPress={() => setShowSim(!showSim)} style={s.rowBetween} accessibilityRole="button">
              <Text style={s.simTitle}>SIMULATOR</Text>
              <Text style={s.simTitle}>{showSim ? "HIDE" : "SHOW"}</Text>
            </Pressable>
            {showSim && (
              <>
                <Text style={s.simLabel}>Airline and driver messages</Text>
                <View style={s.wrap}>
                  <Chip label="Delay 45" onPress={() => send({ type: "DELAY", delayMinutes: 45 })} />
                  <Chip label="Delay 90" onPress={() => send({ type: "DELAY", delayMinutes: 90 })} />
                  <Chip label="Change gate" onPress={() => { gateToggle.current = !gateToggle.current; send({ type: "GATE", gate: gateToggle.current ? "C3" : "B12" }); }} />
                  <Chip label="Driver assigned" onPress={() => send({ type: "DRIVER", driverStatus: "ASSIGNED" })} />
                  <Chip label="Driver 12 min" onPress={() => send({ type: "DRIVER", driverStatus: "EN_ROUTE", driverEtaMinutes: 12 })} />
                  <Chip label="Driver arrived" onPress={() => send({ type: "DRIVER", driverStatus: "ARRIVED" })} />
                  <Chip label="Cancel flight" onPress={() => send({ type: "CANCEL" })} />
                  <Chip label="Resend last" onPress={() => lastChange.current && send(lastChange.current.body, lastChange.current.key)} />
                </View>
                <Text style={s.simLabel}>Time travel{skewMin ? ` · clock ${hm(clock)}` : ""}</Text>
                <View style={s.wrap}>
                  <Chip label="Boarding" onPress={() => jumpTo(-30)} />
                  <Chip label="Takeoff" onPress={() => jumpTo(5)} />
                  <Chip label="Cruise" onPress={() => jumpTo(60)} />
                  <Chip label="Descent" onPress={() => jumpTo(115)} />
                  <Chip label="Landed" onPress={() => jumpTo(135)} />
                  <Chip label="Real time" onPress={() => setSkewMin(0)} />
                </View>
                <Text style={s.simLabel}>Connection and state</Text>
                <View style={s.wrap}>
                  <Chip label={forced ? "Go online" : "Go offline"} on={forced} onPress={() => { setForcedOffline(!forced); setForced(!forced); refresh(); }} />
                  <Chip label="Reset demo" onPress={async () => { try { await resetDemo(); } catch {} setSkewMin(0); refresh(); }} />
                </View>
                <Text style={s.simNote}>Resend repeats the same message and should not create a second alert. Sample data only.</Text>
              </>
            )}
          </View>
        </>
      )}
    </ScrollView>
  );

  return (
    <SafeAreaView style={s.root}>
      {wide ? <View style={s.wideRow}>{stage}{panel}</View> : <ScrollView>{stage}{panel}</ScrollView>}
    </SafeAreaView>
  );
}

const noTouch = { pointerEvents: "none" } as any;
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.paper },
  wideRow: { flex: 1, flexDirection: "row" },
  stage: { backgroundColor: C.stage, overflow: "hidden" },
  overlayTop: { position: "absolute", top: 0, left: 0, right: 0, padding: 18, flexDirection: "row", justifyContent: "space-between" },
  brand: { color: C.paper, fontFamily: MONO, fontSize: 12, letterSpacing: 3, fontWeight: "700" },
  hint: { color: "#8a8372", fontFamily: MONO, fontSize: 11, letterSpacing: 1 },
  toast: { position: "absolute", top: 48, left: 18, right: 18, backgroundColor: C.amber, paddingVertical: 8, paddingHorizontal: 12 },
  toastText: { color: "#1a1204", fontFamily: MONO, fontSize: 12, fontWeight: "700" },
  overlayBottom: { position: "absolute", left: 0, right: 0, bottom: 0, padding: 18, gap: 10 },
  kicker: { color: "#a39c88", fontFamily: MONO, fontSize: 12, letterSpacing: 2 },
  statusRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  dot: { width: 8, height: 8, borderRadius: 4 },
  status: { fontFamily: MONO, fontSize: 12, fontWeight: "700", letterSpacing: 1.5 },
  phaseNow: { color: "#8a8372", fontFamily: MONO, fontSize: 12, letterSpacing: 1 },
  panelWide: { width: 480, flexGrow: 0, borderLeftWidth: 1, borderColor: C.line },
  panelBody: { padding: 16, gap: 18, maxWidth: 560, width: "100%", alignSelf: "center" },
  ticketMain: { backgroundColor: C.ticket, padding: 18, gap: 10, borderTopLeftRadius: 6, borderTopRightRadius: 6 },
  ticketStub: { backgroundColor: C.ticket, padding: 18, gap: 14, borderBottomLeftRadius: 6, borderBottomRightRadius: 6, borderTopWidth: 1, borderStyle: "dashed", borderColor: C.line, marginTop: -18 },
  notch: { position: "absolute", top: -10, width: 20, height: 20, borderRadius: 10, backgroundColor: C.paper },
  eyebrow: { color: C.mute, fontFamily: MONO, fontSize: 11, letterSpacing: 2 },
  route: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8, marginVertical: 6 },
  code: { color: C.ink, fontSize: 44, fontWeight: "800", letterSpacing: -1 },
  city: { color: C.mute, fontSize: 12 },
  arc: { flex: 1, height: 28, justifyContent: "center", minWidth: 40 },
  arcLine: { borderTopWidth: 2, borderStyle: "dotted", borderColor: C.mute },
  arcPlane: { position: "absolute", width: 12, height: 12, marginLeft: -6, backgroundColor: C.ink, transform: [{ rotate: "45deg" }] },
  passenger: { color: C.ink, fontFamily: MONO, fontSize: 16, fontWeight: "700", letterSpacing: 1 },
  fields: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  field: { minWidth: 96, flexGrow: 1, paddingVertical: 6, paddingHorizontal: 8, borderWidth: 1, borderColor: "transparent" },
  fieldHot: { backgroundColor: "#ffe3a0", borderColor: C.amberDeep },
  fieldLabel: { color: C.mute, fontFamily: MONO, fontSize: 10, letterSpacing: 2 },
  fieldValue: { color: C.ink, fontFamily: MONO, fontSize: 22, fontWeight: "700" },
  section: { gap: 8 },
  sectionTitle: { color: C.mute, fontFamily: MONO, fontSize: 11, letterSpacing: 2, borderBottomWidth: 1, borderColor: C.line, paddingBottom: 6 },
  body: { color: C.ink, fontSize: 14, lineHeight: 21 },
  muted: { color: C.mute, fontSize: 13 },
  railRow: { flexDirection: "row", alignItems: "center", minHeight: 30, gap: 10 },
  railCol: { width: 14, alignSelf: "stretch", alignItems: "center" },
  railLine: { position: "absolute", top: 15, bottom: -15, width: 2, backgroundColor: C.line },
  railDot: { marginTop: 9, width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: C.ink, backgroundColor: C.paper },
  railNow: { backgroundColor: C.amber, borderColor: C.amberDeep, transform: [{ scale: 1.25 }] },
  railLabel: { flex: 1, color: C.ink, fontSize: 14 },
  railTime: { color: C.ink, fontFamily: MONO, fontSize: 14 },
  bold: { fontWeight: "800" },
  struck: { textDecorationLine: "line-through", color: C.mute },
  eta: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: C.ink, padding: 12, alignSelf: "flex-start" },
  etaNumber: { color: C.amber, fontFamily: MONO, fontSize: 40, fontWeight: "700" },
  etaUnit: { color: "#a39c88", fontFamily: MONO, fontSize: 11, letterSpacing: 2 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between" },
  feedRow: { flexDirection: "row", gap: 12, paddingVertical: 4, borderTopWidth: 1, borderColor: "#d8d3c4" },
  feedTime: { color: C.mute, fontFamily: MONO, fontSize: 13 },
  feedText: { flex: 1, color: C.ink, fontSize: 14 },
  sim: { backgroundColor: C.stage, padding: 14, gap: 8 },
  simTitle: { color: C.amber, fontFamily: MONO, fontSize: 11, letterSpacing: 2 },
  simLabel: { color: "#a39c88", fontFamily: MONO, fontSize: 11, marginTop: 4 },
  simNote: { color: "#7d7767", fontSize: 12, marginTop: 4 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: { borderWidth: 1, borderColor: "#4a463b", paddingVertical: 6, paddingHorizontal: 10 },
  chipOn: { backgroundColor: C.amber, borderColor: C.amber },
  chipText: { color: C.paper, fontFamily: MONO, fontSize: 12 },
});
