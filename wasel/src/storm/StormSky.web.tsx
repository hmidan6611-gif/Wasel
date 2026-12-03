/** الويب: نرسم السماء على <canvas> مباشرة */
import { createElement, forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import { STORM_JS, type StormApi } from "./engine";

export type StormHandle = Omit<StormApi, "destroy">;

let factory: ((cv: HTMLCanvasElement) => StormApi) | null = null;
function create(cv: HTMLCanvasElement): StormApi {
  factory ??= new Function(STORM_JS + "\nreturn createStorm;")() as (cv: HTMLCanvasElement) => StormApi;
  return factory(cv);
}

export const StormSky = forwardRef<StormHandle>(function StormSky(_, ref) {
  const cv = useRef<HTMLCanvasElement | null>(null);
  const api = useRef<StormApi | null>(null);
  useEffect(() => {
    if (!cv.current) return;
    const a = create(cv.current);
    api.current = a;
    return () => {
      a.destroy();
      api.current = null;
    };
  }, []);
  useImperativeHandle(ref, () => ({
    unlock: () => api.current?.unlock(),
    sound: (on) => api.current?.sound(on),
    tap: (x) => api.current?.tap(x),
    hit: (x, y) => api.current?.hit(x, y),
    clear: () => api.current?.clear(),
    reset: () => api.current?.reset(),
  }));
  return createElement("canvas", {
    ref: cv,
    "aria-hidden": true,
    style: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%", display: "block", background: "#05070b" },
  });
});
