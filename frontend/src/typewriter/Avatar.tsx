import { useMemo, useEffect, useRef } from "react";
import { RoundedBox } from "@react-three/drei/core/RoundedBox.js";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { rows, type Controller, type Options } from "./controller";
const gold = "#d5a758";
const trim = "#d1d3df",
  enamel = "#4450e8";
function Block({
  p,
  size,
  color,
  r = 0.1,
}: {
  p: [number, number, number];
  size: [number, number, number];
  color: string;
  r?: number;
}) {
  return (
    <RoundedBox position={p} args={size} radius={r} smoothness={4}>
      <meshStandardMaterial color={color} metalness={0.35} roughness={0.28} />
    </RoundedBox>
  );
}
function Roller({
  x = 0,
  y,
  z,
  width,
  r,
  color,
}: {
  x?: number;
  y: number;
  z: number;
  width: number;
  r: number;
  color: string;
}) {
  return (
    <mesh position={[x, y, z]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[r, r, width, 48]} />
      <meshStandardMaterial color={color} metalness={0.48} roughness={0.28} />
    </mesh>
  );
}
export function TypewriterAvatar() {
  return (
    <group>
      <Block
        p={[0, 0.12, 0]}
        size={[4.35, 0.44, 3.1]}
        color="#20294d"
        r={0.19}
      />
      <Block p={[0, 0.34, 0]} size={[4.27, 0.13, 3.02]} color={trim} r={0.06} />
      <Block p={[0, 0.43, 0]} size={[4.2, 0.26, 2.99]} color={enamel} />
      <Block
        p={[0, 0.79, -0.71]}
        size={[4.14, 0.85, 1.5]}
        color={enamel}
        r={0.23}
      />
      <Block
        p={[0, 1.52, -1.32]}
        size={[3.3, 1.52, 0.055]}
        color="#faf8f4"
        r={0.025}
      />
      <Roller y={1.28} z={-1.09} width={3.86} r={0.21} color="#22243d" />
      <Roller y={1.43} z={-1.02} width={4.12} r={0.045} color={trim} />
      {[-1, 1].map((i) => (
        <group key={i}>
          <Roller
            x={i * 2.04}
            y={1.27}
            z={-1.09}
            width={0.26}
            r={0.27}
            color="#222438"
          />
          <mesh position={[i * 1.22, 1.23, -0.64]}>
            <cylinderGeometry args={[0.38, 0.41, 0.11, 40]} />
            <meshStandardMaterial
              color={gold}
              metalness={0.62}
              roughness={0.25}
            />
          </mesh>
        </group>
      ))}
      {Array.from({ length: 27 }, (_, i) => (
        <mesh
          key={i}
          position={[(i - 13) * 0.045, 1.224, -0.54]}
          rotation={[0, (i - 13) * 0.055, 0]}
        >
          <boxGeometry args={[0.019, 0.023, 0.48]} />
          <meshStandardMaterial color={gold} />
        </mesh>
      ))}
    </group>
  );
}
function capTexture(letter: string) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#232438";
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "#faf8f4";
  ctx.font = "bold 67px Georgia";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(letter, 64, 65);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  return tex;
}
export function TypewriterKeys({
  controller,
  options,
}: {
  controller: Controller;
  options: Options;
}) {
  const keys = useRef(new Map<string, T.Group>()),
    times = useRef(new Map<string, number>());
  const textures = useMemo(
    () => Object.fromEntries([...rows.join("")].map((k) => [k, capTexture(k)])),
    [],
  );
  useEffect(
    () => () => Object.values(textures).forEach((t) => t.dispose()),
    [textures],
  );
  useEffect(
    () =>
      controller.listen((e) => {
        times.current.set(e.character.toUpperCase(), e.timestamp);
      }),
    [controller],
  );
  useFrame(() => {
    const now = performance.now();
    for (const [k, start] of times.current) {
      const g = keys.current.get(k);
      if (!g) { times.current.delete(k); continue; }
      const t = now - start,
        p = options.press ?? 70,
        h = options.hold ?? 40,
        r = options.release ?? 140;
      const u = Math.max(0, (t - p - h) / r);
      const depression =
        t < p
          ? Math.sin(((t / p) * Math.PI) / 2)
          : t < p + h
            ? 1
            : Math.exp(-5 * u) * Math.cos(6 * u);
      g.position.y = g.userData.rest - 0.09 * depression;
      g.scale.y = 1 - 0.12 * depression;
      const rim = (g.children[0] as T.Mesh).material as T.MeshStandardMaterial;
      rim.emissiveIntensity = Math.max(0, 1 - t / (options.highlight ?? 250));
      if (t > Math.max(p + h + r * 2, options.highlight ?? 250)) {
        g.position.y = g.userData.rest;
        g.scale.y = 1;
        times.current.delete(k);
      }
    }
  });
  return (
    <group>
      {rows.slice(1).flatMap((row, j) =>
        [...row].map((k, i) => {
          const y = 0.785 - j * 0.055;
          return (
            <group
              key={k}
              ref={(el) => {
                if (el) keys.current.set(k, el);
                else keys.current.delete(k);
              }}
              position={[
                (i - (row.length - 1) / 2) * 0.385,
                y,
                0.28 + j * 0.32,
              ]}
              userData={{ rest: y }}

              onPointerDown={(e) => {
                e.stopPropagation();
                controller.emit(k, "pointer");
              }}
            >
              <mesh>
                {k === " " ? <boxGeometry args={[2.65, 0.12, 0.28]} /> : <cylinderGeometry args={[0.173, 0.15, 0.12, 32]} />}
                <meshStandardMaterial
                  color={gold}
                  emissive="#7885ff"
                  emissiveIntensity={0}
                  metalness={0.57}
                  roughness={0.28}
                />
              </mesh>
              <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.063, 0]}>
                {k === " " ? <planeGeometry args={[2.61, 0.24]} /> : <circleGeometry args={[0.148, 32]} />}
                <meshStandardMaterial map={textures[k]} roughness={0.36} />
              </mesh>
            </group>
          );
        }),
      )}
    </group>
  );
}
