import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import * as THREE from "three";
import { AIRBORNE, Phase } from "./phase";

type Props = { status: string; phase: Phase };

function wing(scale: number): THREE.Group {
  // Swept wing in (chord, span) coordinates, extruded thin, then laid flat for both sides.
  const shape = new THREE.Shape();
  shape.moveTo(0.5, 0); shape.lineTo(-0.3, 3.0); shape.lineTo(-0.75, 3.0); shape.lineTo(-0.9, 0); shape.closePath();
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: false });
  const group = new THREE.Group();
  const material = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.35, metalness: 0.2 });
  const port = new THREE.Mesh(geometry, material); port.rotation.x = -Math.PI / 2;
  const starboard = new THREE.Mesh(geometry, material); starboard.rotation.x = Math.PI / 2;
  group.add(port, starboard);
  group.scale.setScalar(scale);
  return group;
}

function buildJet() {
  const jet = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.35, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.5 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc08a2b, roughness: 0.4, metalness: 0.4 });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 4.2, 32), white);
  body.rotation.z = Math.PI / 2;
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.42, 32, 16), white);
  nose.scale.set(2.2, 1, 1); nose.position.x = 2.1;
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.42, 1.6, 32), white);
  tail.rotation.z = Math.PI / 2; tail.position.x = -2.9;
  jet.add(body, nose, tail);

  const wings = wing(1); wings.position.set(0.2, -0.14, 0);
  jet.add(wings);

  const fin = new THREE.Shape();
  fin.moveTo(0.4, 0); fin.lineTo(-0.4, 1.1); fin.lineTo(-0.8, 1.1); fin.lineTo(-0.6, 0); fin.closePath();
  const finMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(fin, { depth: 0.06, bevelEnabled: false }), white);
  finMesh.position.set(-2.2, 0.3, -0.03);
  const stab = wing(0.4); stab.position.set(-2.55, 1.42, 0);
  jet.add(finMesh, stab);

  for (const side of [-1, 1]) {
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 1.1, 24), dark);
    engine.rotation.z = Math.PI / 2; engine.position.set(-2.0, 0.28, side * 0.62);
    const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.22), white);
    pylon.position.set(-1.9, 0.18, side * 0.5);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.05, 0.02), gold);
    stripe.position.set(0.1, -0.03, side * 0.425);
    jet.add(engine, pylon, stripe);
    for (let i = 0; i < 8; i++) {
      const window = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.02), dark);
      window.position.set(1.5 - i * 0.37, 0.13, side * 0.405);
      jet.add(window);
    }
  }

  const tipRed = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), new THREE.MeshBasicMaterial({ color: 0xd33a2c }));
  tipRed.position.set(-0.4, -0.1, -3.0);
  const tipGreen = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), new THREE.MeshBasicMaterial({ color: 0x3aa655 }));
  tipGreen.position.set(-0.4, -0.1, 3.0);
  const beaconMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), beaconMaterial);
  beacon.position.set(-2.4, 1.2, 0);
  jet.add(tipRed, tipGreen, beacon);
  return { jet, white, beaconMaterial };
}

export default function Jet3D({ status, phase }: Props) {
  const host = useRef<any>(null);
  const live = useRef({ status, phase });
  const [failed, setFailed] = useState(false);
  live.current = { status, phase };

  useEffect(() => {
    const el: HTMLElement | null = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const canvas = renderer.domElement;
    canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:none;cursor:grab";
    canvas.setAttribute("aria-label", "3D private jet. Drag to rotate.");
    el.appendChild(canvas);

    const scene = new THREE.Scene();
    // Night sky with a low amber horizon glow, painted once on a tiny canvas.
    const sky = document.createElement("canvas"); sky.width = 2; sky.height = 256;
    const g2 = sky.getContext("2d")!;
    const gradient = g2.createLinearGradient(0, 0, 0, 256);
    gradient.addColorStop(0, "#050506"); gradient.addColorStop(0.6, "#0e0d0c");
    gradient.addColorStop(0.8, "#35230f"); gradient.addColorStop(1, "#0d0c0b");
    g2.fillStyle = gradient; g2.fillRect(0, 0, 2, 256);
    const skyTexture = new THREE.CanvasTexture(sky); skyTexture.colorSpace = THREE.SRGBColorSpace;
    scene.background = skyTexture;
    scene.fog = new THREE.Fog(0x0d0c0b, 14, 27);
    const starPositions = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * 1.1 + 0.05, r = 45;
      starPositions.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r], i * 3);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: 0xfff1d6, size: 0.16, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.7 }));
    scene.add(stars);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    scene.add(new THREE.HemisphereLight(0xfff1d6, 0x20232a, 1.1));
    const sun = new THREE.DirectionalLight(0xffe2b0, 2.2); sun.position.set(5, 8, 4); scene.add(sun);
    const rim = new THREE.DirectionalLight(0x8a93a6, 0.8); rim.position.set(-6, 3, -5); scene.add(rim);

    const grid = new THREE.GridHelper(40, 80, 0x6a5128, 0x2a2620); grid.position.y = -1.05; scene.add(grid);
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.6, 4.66, 96), new THREE.MeshBasicMaterial({ color: 0xc08a2b, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = -1.04; scene.add(ring);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(2.4, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4 }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = -1.03; shadow.scale.set(1.5, 0.6, 1); scene.add(shadow);

    const { jet, white, beaconMaterial } = buildJet();
    const pivot = new THREE.Group(); pivot.add(jet); scene.add(pivot);
    const trail = Array.from({ length: 30 }, (_, i) => {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), new THREE.MeshBasicMaterial({ color: 0xfff1d6, transparent: true, opacity: 0, fog: false }));
      puff.position.set(-3.7 - i * 0.4, 0.05, 0);
      jet.add(puff);
      return puff;
    });
    let trailAmount = 0;

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const view = { yaw: 0.9, pitch: 0.28, dist: 11.5, drag: false, x: 0, y: 0 };
    const down = (e: PointerEvent) => { view.drag = true; view.x = e.clientX; view.y = e.clientY; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; };
    const move = (e: PointerEvent) => {
      if (!view.drag) return;
      view.yaw -= (e.clientX - view.x) * 0.008;
      view.pitch = Math.min(1.1, Math.max(0.03, view.pitch + (e.clientY - view.y) * 0.006));
      view.x = e.clientX; view.y = e.clientY;
    };
    const up = () => { view.drag = false; canvas.style.cursor = "grab"; };
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);

    const resize = () => {
      const w = el.clientWidth || 1, h = el.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h; camera.updateProjectionMatrix();
      view.dist = w / h < 1.2 ? 15 : 11.5; // portrait phones need more room
    };
    const observer = new ResizeObserver(resize); observer.observe(el); resize();

    let frame = 0, raf = 0, lift = 0, tilt = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      frame++;
      const { status: st, phase: ph } = live.current;
      const airborne = AIRBORNE.includes(ph);
      const targetLift = airborne ? 0.9 : 0, targetTilt = ph === "CLIMB" ? 0.24 : ph === "DESCENT" ? -0.16 : 0;
      lift += (targetLift - lift) * 0.04; tilt += (targetTilt - tilt) * 0.04;
      const bob = reduceMotion || !airborne ? 0 : Math.sin(frame * 0.03) * 0.08;
      pivot.position.y = lift + bob; pivot.rotation.z = tilt;
      shadow.scale.set(1.5 - lift * 0.35, 0.6 - lift * 0.15, 1);
      (shadow.material as THREE.MeshBasicMaterial).opacity = 0.4 - lift * 0.18;

      trailAmount += ((airborne ? 1 : 0) - trailAmount) * 0.04;
      trail.forEach((puff, i) => {
        const fade = 1 - i / trail.length;
        puff.scale.setScalar(fade * (0.8 + 0.25 * Math.sin(frame * 0.12 + i)) * 1.6);
        (puff.material as THREE.MeshBasicMaterial).opacity = fade * 0.5 * trailAmount;
      });
      stars.rotation.y += reduceMotion ? 0 : 0.0003;

      const tint = st === "CANCELLED" ? 0x77746c : 0xe9e6df;
      white.color.setHex(tint);
      const strobe = Math.floor(frame / 30) % 2 === 0;
      beaconMaterial.color.setHex(st === "CANCELLED" ? 0xd33a2c : st === "DELAYED" ? (strobe ? 0xe0a030 : 0x4a3a10) : strobe ? 0xffffff : 0x333333);

      if (!view.drag && !reduceMotion) view.yaw += 0.0035;
      camera.position.set(Math.cos(view.yaw) * Math.cos(view.pitch) * view.dist, Math.sin(view.pitch) * view.dist, Math.sin(view.yaw) * Math.cos(view.pitch) * view.dist);
      camera.lookAt(0, 0.1, 0);
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        mesh.geometry?.dispose();
        const m = mesh.material;
        (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => x.dispose());
      });
      skyTexture.dispose();
      renderer.dispose();
      canvas.remove();
    };
  }, []);

  return (
    <View style={StyleSheet.absoluteFill}>
      <View ref={host} style={StyleSheet.absoluteFill} />
      {failed && <View style={s.center}><Text style={s.text}>3D is not available in this browser.</Text></View>}
    </View>
  );
}
const s = StyleSheet.create({
  center: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" },
  text: { color: "#8a8780", fontSize: 12 },
});
