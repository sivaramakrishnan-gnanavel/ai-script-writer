import { useMemo, useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import { FontLoader } from "three/examples/jsm/loaders/FontLoader.js";
import { TextGeometry } from "three/examples/jsm/geometries/TextGeometry.js";
import data from "three/examples/fonts/gentilis_regular.typeface.json";
import type { Controller, Options, Point } from "./controller";
const font = new FontLoader().parse(data);
const between = (a: number, b: number) => a + Math.random() * (b - a);
export function WaveRibbon({
  origin,
  options,
}: {
  origin: Point;
  options: Options;
}) {
  const geometry = useMemo(() => {
    const g = new T.BufferGeometry();
    g.setAttribute(
      "position",
      new T.BufferAttribute(new Float32Array(198 * 3), 3),
    );
    const indices = [];
    for (let i = 0; i < 98; i++) {
      const j = i * 2;
      indices.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
    }
    g.setIndex(indices);
    return g;
  }, []);
  useFrame(({ clock }) => {
    const pos = geometry.attributes.position;
    for (let i = 0; i < 99; i++) {
      const u = i / 98;
      const phase = u * 9 - clock.elapsedTime * 0.65;
      const y = u * 2 + Math.sin(phase) * u * 0.55;
      const width = Math.sin(Math.PI * u) * 0.11;
      for (let side = 0; side < 2; side++)
        pos.setXYZ(
          i * 2 + side,
          u * 10 * (options.direction?.[0] ?? 1),
          y + (side ? width : -width),
          Math.cos(phase) * u * 0.6,
        );
    }
    pos.needsUpdate = true;
  });
  return (
    <mesh geometry={geometry} position={origin} frustumCulled={false}>
      <meshBasicMaterial
        color="#aa8fea"
        side={T.DoubleSide}
        transparent
        opacity={0.19}
        depthWrite={false}
      />
    </mesh>
  );
}
export function LetterWave({
  controller,
  options,
  origin,
  twoSided = false,
}: {
  controller: Controller;
  options: Options;
  origin: Point;
  twoSided?: boolean;
}) {
  const cache = useMemo(() => new Map<string, TextGeometry>(), []);
  const pool = useMemo(
    () =>
      Array.from(
        { length: Math.max(1, Math.min(200, options.maxLetters ?? 64)) },
        () => ({
          mesh: new T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>(
            undefined,
            new T.MeshStandardMaterial({
              color: "#e8ac55",
              metalness: 0.5,
              roughness: 0.25,
              transparent: true,
            }),
          ),
          age: Infinity,
          life: 1,
          phase: 0,
          amp: 0,
          freq: 0,
          speed: 1,
          spin: 0,
          depth: 0,
          fade: 0.2,
          lane: 0,
          side: 1,
        }),
      ),
    [options.maxLetters],
  );
  const cursor = useRef(0);
  useEffect(() => {
    pool.forEach((p) => (p.mesh.visible = false));
    return controller.listen((e) => {
      const glyph = e.character === " " ? "·" : e.character;
      let g = cache.get(glyph);
      if (!g) {
        g = new TextGeometry(glyph, {
          font,
          size: 1,
          depth: 0.16,
          curveSegments: 4,
          bevelEnabled: true,
          bevelSegments: 2,
          bevelThickness: 0.025,
          bevelSize: 0.018,
        });
        g.center();
        cache.set(glyph, g);
      }
      const p = pool[cursor.current++ % pool.length];
      p.mesh.geometry = g;
      p.mesh.visible = true;
      p.mesh.position.fromArray(e.origin);
      p.age = 0;
      p.side = cursor.current % 2 === 0 ? -1 : 1;
      p.lane = (cursor.current - 1) % 3;
      p.life = (options.lifetime ?? 4) * between(0.82, 1.25);
      p.phase = between(0, 6.28);
      p.amp = (options.amplitude ?? 0.75) * between(0.5, 1.5);
      p.freq = (options.frequency ?? 1.9) * between(0.65, 1.5);
      p.speed =
        between(1.1, 1.55) *
        (options.intensity ?? 1) *
        (e.source === "idle" ? 1 : 1.15);
      p.spin = between(-1, 1);
      p.depth = between(-1, 1);
      p.fade = between(0.38, 0.55);
      p.mesh.scale.setScalar((options.size ?? 0.32) * between(0.65, 1.4));
      p.mesh.rotation.set(
        between(-0.3, 0.3),
        between(-0.6, 0.6),
        between(-0.5, 0.5),
      );
      p.mesh.material.opacity = 1;
      const colors = options.colors ?? ["#e3ad63", "#ffd590", "#b67a34"];
      p.mesh.material.color.set(colors[cursor.current % colors.length]);
    });
  }, [pool, controller, cache, options]);
  useEffect(
    () => () => {
      cache.forEach((g) => g.dispose());
    },
    [cache],
  );
  useEffect(() => () => pool.forEach((p) => p.mesh.material.dispose()), [pool]);
  useFrame((_, dt) => {
    for (const p of pool) {
      if (!p.mesh.visible) continue;
      const t = (p.age += Math.min(dt, 0.06)),
        u = t / p.life;
      if (u >= 1) {
        p.mesh.visible = false;
        continue;
      }
      const d = options.direction ?? [1, 0.22, 0];
      const w = Math.sin(t * p.freq + p.phase) - Math.sin(p.phase);
      const rise = (0.45 + p.lane * 0.52) * (1 - Math.exp(-2 * t)) + (p.lane === 2 ? 0.9 * u * u : 0);
      p.mesh.position.set(
        origin[0] + t * p.speed * d[0] * (twoSided ? p.side : 1),
        origin[1] + rise + t * p.speed * d[1] + w * p.amp * 0.55 * Math.min(t, 1),
        origin[2] + t * p.speed * d[2] + p.depth * Math.sin(t) * 0.15,
      );
      p.mesh.rotation.y = Math.sin(t * p.spin + p.phase) * 0.52;
      p.mesh.rotation.z += dt * p.spin * 0.4;
      const fade = Math.min(1, (1 - u) / p.fade);
      p.mesh.material.opacity = fade * fade * (3 - 2 * fade);
    }
  });
  return (
    <>
      {pool.map((p, i) => (
        <primitive key={i} object={p.mesh} />
      ))}
      {options.ribbons !== false && !options.reducedMotion && (
        <WaveRibbon origin={origin} options={options} />
      )}
    </>
  );
}
