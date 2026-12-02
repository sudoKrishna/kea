"use client";

import { useEffect, useRef, useState } from "react";
import { createHumanScene } from "./human-scene";
import { drawScene } from "./scene";
import type { Frame } from "./simulation";
import styles from "./lab.module.css";

export function Viewport({ frames, orbit, onOrbitChange, playing, playbackId, obstaclesEnabled }: {
  frames: Frame[];
  orbit: number;
  onOrbitChange: (orbit: number) => void;
  playing: boolean;
  playbackId: number;
  obstaclesEnabled: boolean;
}) {
  const host = useRef<HTMLDivElement>(null);
  const illustration = useRef<HTMLCanvasElement>(null);
  const model = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<ReturnType<typeof createHumanScene> | null>(null);
  const paintRef = useRef<() => void>(() => undefined);
  const playhead = useRef(0);
  const drag = useRef<{ id: number; x: number; orbit: number } | null>(null);
  const [humanReady, setHumanReady] = useState(false);

  useEffect(() => {
    const canvas = model.current;
    if (!canvas) return;
    try {
      renderer.current = createHumanScene(canvas, () => {
        paintRef.current();
        setHumanReady(true);
      });
    } catch {
      // Browsers without WebGL still render the simulator replay on the other canvas.
    }

    function loseContext(event: Event) {
      event.preventDefault();
      renderer.current?.dispose();
      renderer.current = null;
      setHumanReady(false);
      paintRef.current();
    }
    canvas.addEventListener("webglcontextlost", loseContext);
    return () => {
      canvas.removeEventListener("webglcontextlost", loseContext);
      renderer.current?.dispose();
      renderer.current = null;
    };
  }, []);

  useEffect(() => {
    playhead.current = 0;
  }, [frames, playbackId]);

  useEffect(() => {
    const element = host.current;
    const canvas = illustration.current;
    const context = canvas?.getContext("2d");
    if (!element || !canvas || !context || !frames.length) return;
    let animation = 0;
    let previous = 0;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function sampleFrame(): Frame {
      if (reducedMotion && playing) return frames[frames.length - 1]!;
      const index = Math.min(frames.length - 1, Math.floor(playhead.current));
      const first = frames[index]!;
      const second = frames[index + 1];
      if (!second) return first;
      const amount = playhead.current - index;
      const blend = (a: number, b: number) => a + (b - a) * amount;
      const foot = (i: 0 | 1) => ({
        x: blend(first.feet[i].x, second.feet[i].x),
        y: blend(first.feet[i].y, second.feet[i].y),
      });
      return {
        x: blend(first.x, second.x),
        height: blend(first.height, second.height),
        pitch: blend(first.pitch, second.pitch),
        crouch: blend(first.crouch, second.crouch),
        feet: [foot(0), foot(1)],
      };
    }

    function paint() {
      if (!element || !canvas || !context) return;
      const { clientWidth: width, clientHeight: height } = element;
      if (!width || !height) return;
      const frame = sampleFrame();
      if (renderer.current?.render(width, height, frame, orbit, obstaclesEnabled)) return;

      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const pixelWidth = Math.round(width * dpr);
      const pixelHeight = Math.round(height * dpr);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawScene(context, width, height, frame, orbit, obstaclesEnabled);
    }

    function tick(timestamp: number) {
      if (previous) playhead.current += Math.min(timestamp - previous, 80) * 0.075;
      previous = timestamp;
      paint();
      if (playhead.current < frames.length - 1) animation = requestAnimationFrame(tick);
    }

    paintRef.current = paint;
    const observer = new ResizeObserver(paint);
    observer.observe(element);
    paint();
    if (playing && !reducedMotion) animation = requestAnimationFrame(tick);
    return () => {
      paintRef.current = () => undefined;
      cancelAnimationFrame(animation);
      observer.disconnect();
    };
  }, [frames, orbit, playing, playbackId, obstaclesEnabled]);

  return (
    <div ref={host} className={styles.canvas} data-renderer={humanReady ? "human" : "illustration"}
      role="img" aria-label="Perspective view of a human athlete on the simulation track"
      onPointerDown={event => {
        if (!event.isPrimary || event.button !== 0) return;
        drag.current = { id: event.pointerId, x: event.clientX, orbit };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event => {
        const start = drag.current;
        if (start?.id !== event.pointerId) return;
        onOrbitChange(Math.max(-1.1, Math.min(1.1, start.orbit + (event.clientX - start.x) * 0.008)));
      }}
      onLostPointerCapture={() => { drag.current = null; }}>
      <canvas ref={illustration} className={styles.canvasLayer} aria-hidden="true" />
      <canvas ref={model} className={styles.canvasLayer} data-visible={humanReady} aria-hidden="true" />
    </div>
  );
}
