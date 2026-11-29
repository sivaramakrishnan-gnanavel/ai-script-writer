import {
  Component,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as THREE from "three";
import { Canvas, useThree } from "@react-three/fiber";
import { TypewriterAvatar, TypewriterKeys } from "./Avatar";
import { LetterWave } from "./LetterWave";
import {
  useIdleTyping,
  useKeyboardInput,
  useTypewriterController,
  rows,
  type Options,
  type Point,
  type Strike,
} from "./controller";
import "./typewriter.css";

const defaults: Options = { colors: ["#4450e8", "#2c36b8", "#30334b"], intensity: 1.4, interval: [75, 130], amplitude: 0.23, direction: [1, 0.065, 0], size: 0.21, ribbons: false };
const heroDefaults: Options = { ...defaults, lifetime: 5, intensity: 1.12 };
const placement: Point = [-2.1, -0.75, 0];
const avatarYaw = Math.PI / 3;
class GraphicsBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
function Framing({ portrait, embedded, frontView, avatarX }: { portrait: boolean; embedded: boolean; frontView: boolean; avatarX: number }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const zoom = frontView ? Math.min(size.width / 7, size.height / 4, 140) : embedded ? Math.min(size.width / 10, size.height / 5.6, 100) : Math.min(size.width / (portrait ? 8 : 13), size.height / 7.6, 105);
    const targetX = frontView ? avatarX : embedded ? placement[0] - 2.52 + size.width / (2 * zoom) : portrait ? -1.85 : -1.6;
    camera.position.set(targetX, frontView ? 0.65 : 4.9, 12);
    camera.lookAt(targetX, 0.65, 0);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
  }, [camera, size, portrait, embedded, frontView, avatarX]);
  return null;
}
function AvatarExport({
  action,
  position,
  scale,
}: {
  action: React.MutableRefObject<(() => void) | null>;
  position: Point;
  scale: number;
}) {
  const { scene } = useThree();
  useEffect(() => {
    action.current = () => {
      const renderer = new THREE.WebGLRenderer({
        alpha: true,
        antialias: true,
      });
      try {
        renderer.setSize(2048, 2048);
        renderer.setClearColor(0, 0);
        const half = 2.95 * scale;
        const camera = new THREE.OrthographicCamera(
          -half,
          half,
          half,
          -half,
          0.01,
          100,
        );
        const center = new THREE.Vector3(...position).add(
          new THREE.Vector3(0, 1, 0).multiplyScalar(scale),
        );
        camera.position
          .copy(center)
          .add(new THREE.Vector3(0, 3.2, 9).multiplyScalar(scale));
        camera.lookAt(center);
        renderer.render(scene, camera);
        const link = document.createElement("a");
        link.download = "typewriter-avatar.png";
        link.href = renderer.domElement.toDataURL("image/png");
        link.click();
      } finally {
        renderer.dispose();
        renderer.forceContextLoss();
      }
    };
    return () => {
      action.current = null;
    };
  }, [action, position, scale, scene]);
  return null;
}
export function TypewriterExperience({
  config,
  onStrike,
  preview = "all",
  embedded = false,
  frontView = false,
}: {
  embedded?: boolean;
  frontView?: boolean;
  config?: Options;
  onStrike?: (s: Strike) => void;
  preview?: "keys" | "wave" | "all";
}) {
  const exportAvatar = useRef<(() => void) | null>(null);
  const root = useRef<HTMLElement>(null),
    sound = useRef<AudioContext | null>(null);
  const [muted, mute] = useState(true),
    [visible, show] = useState(true),
    [small, setSmall] = useState(false);
  const [reduce, setReduce] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const settings = config ?? (frontView ? heroDefaults : defaults);
  const options = useMemo(
    () => ({ ...settings, reducedMotion: settings.reducedMotion ?? reduce }),
    [settings, reduce],
  );
  const pos = options.avatarPosition ?? placement,
    scale = options.avatarScale ?? 1;
  const yaw = frontView ? 0 : avatarYaw;
  const origin = useMemo<Point>(() => {
    if (options.origin) return options.origin;
    const strike = new THREE.Vector3(0.25, 1.5, -0.85).applyAxisAngle(
      new THREE.Vector3(0, 1, 0), yaw,
    );
    return [
      pos[0] + strike.x * scale,
      pos[1] + strike.y * scale * 1.34,
      pos[2] + strike.z * scale,
    ];
  }, [options.origin, pos, scale, yaw]);
  const controller = useTypewriterController(origin, onStrike);
  useEffect(() => {
    const el = root.current!;
    let inside = true;
    const sync = () => show(inside && !document.hidden);
    const io = new IntersectionObserver(([entry]) => {
      inside = entry.isIntersecting;
      sync();
    });
    io.observe(el);
    const ro = new ResizeObserver(() => setSmall(el.clientWidth < 620));
    ro.observe(el);
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduce(mq.matches);
    mq.addEventListener("change", change);
    document.addEventListener("visibilitychange", sync);
    return () => {
      io.disconnect();
      ro.disconnect();
      mq.removeEventListener("change", change);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  useKeyboardInput(controller, visible, !embedded);
  useIdleTyping(controller, options, visible);
  useEffect(
    () =>
      controller.listen(() => {
        const ctx = sound.current;
        if (!ctx || muted || ctx.state !== "running") return;
        const osc = ctx.createOscillator(),
          g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(430, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(65, ctx.currentTime + 0.046);
        g.gain.setValueAtTime(0.12, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
        osc.connect(g).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.055);
        osc.onended = () => {
          osc.disconnect();
          g.disconnect();
        };
      }),
    [controller, muted],
  );
  useEffect(
    () => () => {
      void sound.current?.close();
    },
    [],
  );
  const fallback = (
    <div className="tw-fallback">
      <p>3D graphics are unavailable. Tap a key to type.</p>
      {[...rows.slice(1, 4).join("")].map((k) => (
        <button key={k} onClick={() => controller.emit(k, "pointer")}>
          {k}
        </button>
      ))}
    </div>
  );
  return (
    <section
      ref={root}
      className="tw-stage"
      style={{
        background: embedded || options.transparent ? "transparent" : options.theme,
      }}
      aria-label="Interactive typewriter"
    >
      <GraphicsBoundary fallback={fallback}>
        <Canvas
          style={embedded ? { touchAction: "pan-y pinch-zoom" } : undefined}
          orthographic
          dpr={[1, options.quality ?? 1.6]}
          frameloop={visible ? "always" : "never"}
          gl={{ alpha: true, antialias: true, preserveDrawingBuffer: true }}
          fallback={fallback}
        >
          <Framing portrait={small} embedded={embedded} frontView={frontView} avatarX={pos[0]} />
          {preview === "keys" && (
            <AvatarExport action={exportAvatar} position={pos} scale={scale} />
          )}
          <hemisphereLight args={["#fff3ef", "#aab1cc", 2.2]} />
          <directionalLight position={[2, 6, 5]} intensity={3.8} />
          <directionalLight
            position={[-5, 3, -2]}
            color="#c1caff"
            intensity={3}
          />
          <Suspense fallback={null}>
            {preview !== "wave" && (
              <group position={pos} rotation={[0, yaw, 0]} scale={[scale, scale * 1.34, scale]}>
                <TypewriterAvatar />
                <TypewriterKeys controller={controller} options={options} />
              </group>
            )}
            {preview !== "keys" && (
              <LetterWave
                controller={controller}
                options={options}
                origin={origin}
                twoSided={frontView}
              />
            )}
          </Suspense>
        </Canvas>
      </GraphicsBoundary>
      {!embedded && <div className="tw-tools">
        <span>Type a letter or tap a key</span>
        {preview === "keys" && (
          <button onClick={() => exportAvatar.current?.()}>
            Save avatar PNG
          </button>
        )}
        <button
          aria-pressed={!muted}
          onClick={async () => {
            if (muted) {
              sound.current ??= new AudioContext();
              await sound.current.resume();
            }
            mute(!muted);
          }}
        >
          Sound {muted ? "off" : "on"}
        </button>
      </div>}
    </section>
  );
}
export default function TypewriterPage() {
  const mode = new URLSearchParams(location.search).get("preview");
  return (
    <main className="tw-page">
      <TypewriterExperience
        frontView
        preview={mode === "keys" || mode === "wave" ? mode : "all"}
      />
    </main>
  );
}
