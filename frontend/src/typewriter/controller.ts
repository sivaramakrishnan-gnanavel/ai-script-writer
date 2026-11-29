import { useEffect, useMemo } from "react";
export type Source = "keyboard" | "pointer" | "idle" | "external";
export type Point = [number, number, number];
export type Strike = {
  character: string;
  timestamp: number;
  source: Source;
  origin: Point;
};
export type Options = {
  origin?: Point;
  direction?: Point;
  intensity?: number;
  amplitude?: number;
  frequency?: number;
  size?: number;
  lifetime?: number;
  maxLetters?: number;
  colors?: string[];
  ribbons?: boolean;
  idle?: boolean;
  interval?: [number, number];
  inactivity?: number;
  press?: number;
  hold?: number;
  release?: number;
  highlight?: number;
  reducedMotion?: boolean;
  quality?: number;
  transparent?: boolean;
  theme?: string;
  avatarScale?: number;
  avatarPosition?: Point;
};
export const rows = [
  "1234567890",
  "QWERTYUIOP",
  "ASDFGHJKL;",
  "ZXCVBNM,./",
  " ",
];
export function useTypewriterController(
  origin: Point,
  onStrike?: (s: Strike) => void,
) {
  return useMemo(() => {
    const listeners = new Set<(s: Strike) => void>();
    let lastInput = -Infinity;
    return {
      listen(fn: (s: Strike) => void) {
        listeners.add(fn);
        return () => {
          listeners.delete(fn);
        };
      },
      emit(character: string, source: Source) {
        const timestamp = performance.now();
        if (source !== "idle") lastInput = timestamp;
        const event = { character, source, timestamp, origin };
        listeners.forEach((fn) => fn(event));
        onStrike?.(event);
      },
      lastInput: () => lastInput,
    };
  }, [origin, onStrike]);
}
export type Controller = ReturnType<typeof useTypewriterController>;
export function useKeyboardInput(c: Controller, enabled: boolean, captureSpace = true) {
  useEffect(() => {
    if (!enabled) return;
    function input(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        target.closest(
          'input,textarea,select,button,a,[contenteditable="true"]',
        ) ||
        !rows.join("").includes(e.key.toUpperCase()) ||
        e.key.length !== 1
      )
        return;
      if (e.key === " ") {
        if (!captureSpace) return;
        e.preventDefault();
      }
      c.emit(e.key, "keyboard");
    }
    window.addEventListener("keydown", input);
    return () => window.removeEventListener("keydown", input);
  }, [c, enabled, captureSpace]);
}
export function useIdleTyping(c: Controller, o: Options, enabled: boolean) {
  useEffect(() => {
    if (!enabled || o.idle === false || o.reducedMotion) return;
    let timer: number;
    const letters = rows.slice(1, 4).join("");
    function schedule() {
      const [min, max] = o.interval ?? [280, 650];
      timer = window.setTimeout(
        () => {
          if (
            !document.hidden &&
            performance.now() - c.lastInput() > (o.inactivity ?? 1800)
          )
            c.emit(letters[Math.floor(Math.random() * letters.length)], "idle");
          schedule();
        },
        min + Math.random() * (max - min),
      );
    }
    schedule();
    return () => clearTimeout(timer);
  }, [c, o, enabled]);
}
