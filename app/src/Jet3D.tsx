import { StyleSheet, Text, View } from "react-native";
import type { Phase } from "./phase";

// Native builds skip WebGL for now: the interactive 3D jet is the web version (Jet3D.web.tsx).
export default function Jet3D(_props: { status: string; phase: Phase }) {
  return (
    <View style={s.box}>
      <Text style={s.text}>3D jet view is available in the web build.</Text>
    </View>
  );
}
const s = StyleSheet.create({
  box: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  text: { color: "#8a8780", fontSize: 12 },
});
