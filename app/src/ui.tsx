import { useEffect, useRef } from "react";
import { Animated, Platform, StyleSheet, Text, View } from "react-native";

export const MONO = (Platform.select({
  web: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
  ios: "Menlo",
  default: "monospace",
}) as string);

export const C = {
  stage: "#0d0c0b", paper: "#e8e3d6", ticket: "#f7f3e9", ink: "#17150f", mute: "#6f6a5c",
  line: "#cfc9b8", amber: "#ffb000", amberDeep: "#b87a10", green: "#4c8a56", red: "#c0432f",
};

function Tile({ ch, size, color, index }: { ch: string; size: number; color: string; index: number }) {
  const flip = useRef(new Animated.Value(1)).current;
  const prev = useRef(ch);
  useEffect(() => {
    if (prev.current === ch) return;
    prev.current = ch;
    flip.setValue(0.05);
    Animated.timing(flip, { toValue: 1, duration: 280, delay: index * 45, useNativeDriver: false }).start();
  }, [ch, flip, index]);
  const narrow = ch === ":" || ch === " ";
  return (
    <View style={[t.tile, { width: narrow ? size * 0.38 : size * 0.64, height: size * 1.25 }]}>
      <Animated.Text style={{ fontFamily: MONO, fontSize: size, fontWeight: "700", color, transform: [{ scaleY: flip }] }}>{ch}</Animated.Text>
      <View style={t.seam} />
    </View>
  );
}

/** Departure-board digits that flip when the value changes. */
export function SplitFlap({ text, size = 44, color = C.amber }: { text: string; size?: number; color?: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 3 }} accessibilityLabel={text}>
      {text.split("").map((ch, i) => <Tile key={i} ch={ch} size={size} color={color} index={i} />)}
    </View>
  );
}

/** Decorative pattern seeded from the trip id. Not a scannable code. */
export function Barcode({ seed }: { seed: string }) {
  let h = 2166136261;
  const bars = Array.from({ length: 56 }, (_, i) => {
    h = Math.imul(h ^ (seed.charCodeAt(i % seed.length) + i), 16777619) >>> 0;
    return 1 + (h % 3);
  });
  return (
    <View style={{ flexDirection: "row", height: 36, gap: 1 }} accessibilityElementsHidden>
      {bars.map((w, i) => <View key={i} style={{ width: w, backgroundColor: i % 2 ? "transparent" : C.ink }} />)}
    </View>
  );
}

const t = StyleSheet.create({
  tile: { backgroundColor: "#1a1916", borderRadius: 3, alignItems: "center", justifyContent: "center", overflow: "hidden", borderWidth: 1, borderColor: "#2e2c26" },
  seam: { position: "absolute", left: 0, right: 0, top: "50%", height: 1, backgroundColor: "#000" },
});
