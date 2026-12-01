"use client";

import { useEffect, useRef, useState } from "react";
import type {
  world,
  Gate,
  FlightTrial,
} from "../../../../backend/src/flight/simulator";

type World = typeof world;
type Racer = { name: string; color: string; trial: FlightTrial };
export const birdColors = {
  deepseek: "#65bbff",
  groq: "#ff956e",
  cerebras: "#d596ff",
  cohere: "#75e0b6",
};

const previewWorld = {
  width: 960,
  height: 360,
  speed: 174,
  tickRate: 60,
  birdX: 122,
  gateWidth: 36,
  sampleEvery: 5,
};
const previewGates = [
  { x: 455, center: 194, gap: 192 },
  { x: 673, center: 146, gap: 185.5 },
  { x: 891, center: 215, gap: 179 },
];
const palette = Object.values(birdColors);

function altitude(trial: FlightTrial, tick: number, sampleEvery: number) {
  const index = Math.min(
    trial.frames.length - 1,
    Math.floor(tick / sampleEvery),
  );
  const first = trial.frames[index];
  const next = trial.frames[index + 1];
  if (!first) return 180;
  if (!next) return first.y;
  return (
    first.y +
    (next.y - first.y) *
      Math.min(1, Math.max(0, (tick - first.tick) / (next.tick - first.tick)))
  );
}

export function FlightScene({
  world,
  gates,
  racers,
  replay,
  speed,
  playing,
  onFinish,
}: {
  world?: World;
  gates?: Gate[];
  racers: Racer[];
  replay: number;
  speed: number;
  playing: boolean;
  onFinish: () => void;
}) {
  const [scores, setScores] = useState<{ points: number; terminal: boolean }[]>(
    [],
  );
  const lastScore = useRef("");
  const surface = useRef<HTMLCanvasElement>(null);
  const playhead = useRef(0);
  const lastReplay = useRef(-1);
  const end = Math.max(0, ...racers.map((racer) => racer.trial.ticks));

  useEffect(() => {
    const canvas = surface.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (lastReplay.current !== replay) {
      lastReplay.current = replay;
      playhead.current = 0;
    }
    const config = world ?? previewWorld;
    const course = gates ?? previewGates;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    let frame = 0;
    let last = 0;

    function draw(tick: number) {
      if (!ctx) return;
      const values = racers.map(({ trial }) => {
        const terminal = tick >= trial.ticks;
        const points =
          trial.gateTicks?.filter((gateTick) => gateTick <= tick).length ??
          (terminal ? trial.cleared : 0);
        return { points, terminal };
      });
      const signature = `${replay}:${values.map(({ points, terminal }) => `${points}/${terminal}`).join(",")}`;
      if (signature !== lastScore.current) {
        lastScore.current = signature;
        setScores(values);
      }
      const { width, height } = config;
      const scroll = (tick * config.speed) / config.tickRate;
      const gradient = ctx.createLinearGradient(0, 0, 0, height);
      gradient.addColorStop(0, "#131b38");
      gradient.addColorStop(0.68, "#3b3f6b");
      gradient.addColorStop(1, "#76546c");
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);

      ctx.fillStyle = "#f1d5ca";
      ctx.beginPath();
      ctx.arc(width * 0.79, height * 0.29, 37, 0, Math.PI * 2);
      ctx.fill();
      for (let index = 0; index < 44; index++) {
        ctx.fillStyle = index % 5 === 0 ? "#f4e6f2a8" : "#f4e6f24e";
        ctx.fillRect(
          (index * 167 + 21) % width,
          (index * 83 + 16) % 196,
          index % 5 === 0 ? 2 : 1,
          1,
        );
      }

      for (const [layer, fill] of ["#42466b", "#293654", "#1d2942"].entries()) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(0, height);
        for (let x = 0; x <= width; x += 8) {
          const worldX = x + scroll * (layer + 1) * 0.1;
          const ridge =
            270 +
            layer * 27 +
            Math.sin(worldX * 0.009 + layer) * 22 +
            Math.cos(worldX * 0.018 - layer) * 10;
          ctx.lineTo(x, ridge);
        }
        ctx.lineTo(width, height);
        ctx.fill();
      }

      for (const gate of course) {
        const x = gate.x - scroll;
        if (x < -config.gateWidth || x > width) continue;
        const high = gate.center - gate.gap / 2;
        const low = gate.center + gate.gap / 2;
        ctx.fillStyle = "#151e35";
        ctx.fillRect(x, 0, config.gateWidth, high);
        ctx.fillRect(x, low, config.gateWidth, height - low);
        ctx.fillStyle = "#445673";
        ctx.fillRect(x, high - 6, config.gateWidth, 6);
        ctx.fillRect(x, low, config.gateWidth, 6);
        ctx.fillStyle = "#9eefd3";
        ctx.fillRect(x + 5, high - 2, config.gateWidth - 10, 2);
        ctx.fillRect(x + 5, low, config.gateWidth - 10, 2);
      }

      function bird(
        x: number,
        y: number,
        color: string,
        index: number,
        finished = false,
      ) {
        if (!ctx) return;
        ctx.save();
        ctx.translate(x, y);
        ctx.globalAlpha = finished ? 0.64 : 1;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(15, 0);
        ctx.quadraticCurveTo(6, -11, -3, -6);
        ctx.lineTo(-13, -2);
        ctx.lineTo(-4, 4);
        ctx.quadraticCurveTo(6, 8, 15, 0);
        ctx.fill();
        ctx.fillStyle = "#ffffffa8";
        ctx.beginPath();
        ctx.moveTo(2, 0);
        ctx.lineTo(-12, (finished ? 4 : Math.sin(tick * 0.32 + index) * 7) - 3);
        ctx.lineTo(-4, 3);
        ctx.fill();
        ctx.restore();
      }

      if (racers.length) {
        racers.forEach(({ color, trial }, index) => {
          const aliveTick = Math.min(trial.ticks, tick);
          const finished = tick > trial.ticks;
          const x =
            config.birdX +
            (index - 1.5) * 8 -
            (finished
              ? ((tick - trial.ticks) * config.speed) / config.tickRate
              : 0);
          if (x > -20)
            bird(
              x,
              altitude(trial, aliveTick, config.sampleEvery),
              color,
              index,
              finished,
            );
        });
      } else {
        palette.forEach((color, index) =>
          bird(112 + index * 24, 150 + index * 18, color, index),
        );
      }
    }

    function step(now: number) {
      if (last)
        playhead.current +=
          ((Math.min(100, now - last) * config.tickRate) / 1000) * speed;
      last = now;
      playhead.current = Math.min(end, playhead.current);
      draw(playhead.current);
      if (playhead.current < end) frame = requestAnimationFrame(step);
      else onFinish();
    }

    if (playing && reducedMotion) {
      playhead.current = end;
      draw(end);
      onFinish();
    } else {
      draw(Math.min(end, playhead.current));
      if (playing && end > 0) frame = requestAnimationFrame(step);
    }
    return () => cancelAnimationFrame(frame);
  }, [end, gates, onFinish, playing, racers, replay, speed, world]);

  return (
    <>
      <canvas
        ref={surface}
        width={960}
        height={360}
        className="block aspect-[8/3] w-full"
        role="img"
        aria-label="Side-scrolling replay of model birds flying between checkpoints"
      />
      {racers.length > 0 && (
        <ul
          aria-label="Replay points"
          className="grid list-none grid-cols-2 gap-2 border-t border-solid border-border p-3 sm:grid-cols-4"
        >
          {racers.map(({ name, color, trial }, index) => {
            const score = scores[index];
            return (
              <li
                key={name}
                className="flex flex-wrap items-baseline justify-between gap-1 rounded-lg bg-muted px-2.5 py-2 text-xs"
              >
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <i
                    aria-hidden
                    className="size-2 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  {name}
                </span>
                <span className="font-semibold tabular-nums">
                  {score?.points ?? 0} pts
                </span>
                {score?.terminal && (
                  <span className="w-full text-[11px] text-muted-foreground">
                    {trial.cause === "finished"
                      ? "Course cleared"
                      : "Crashed · +0 points"}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
