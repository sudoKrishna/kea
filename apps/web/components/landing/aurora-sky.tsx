"use client";

import { useEffect, useRef } from "react";

const curtains = [
  { offset: -28, rise: 0.29, phase: 0.7, rgb: "103, 241, 164", opacity: 0.67 },
  { offset: 5, rise: 0.34, phase: 1.4, rgb: "255, 78, 106", opacity: 0.67 },
  { offset: 44, rise: 0.41, phase: 2.2, rgb: "255, 149, 214", opacity: 0.62 },
  { offset: 64, rise: 0.47, phase: 2.8, rgb: "163, 133, 255", opacity: 0.58 },
];

function makeCurtainTexture(rgb: string) {
  const texture = document.createElement("canvas");
  texture.width = 2;
  texture.height = 128;
  const context = texture.getContext("2d");
  if (!context) return texture;

  const gradient = context.createLinearGradient(0, 0, 0, texture.height);
  for (const [offset, opacity] of [
    [0, 0],
    [0.5, 0.05],
    [0.73, 0.22],
    [0.89, 0.58],
    [0.94, 0.85],
    [1, 0],
  ] as const) {
    gradient.addColorStop(offset, `rgba(${rgb}, ${opacity})`);
  }
  context.fillStyle = gradient;
  context.fillRect(0, 0, texture.width, texture.height);
  return texture;
}

function createStars() {
  let seed = 5047;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return Array.from({ length: 250 }, () => ({
    x: random(),
    y: random(),
    radius: 0.3 + Math.pow(random(), 3) * 1.12,
    brightness: 0.22 + random() * 0.65,
    phase: random() * Math.PI * 2,
  }));
}

const meteors = [
  { delay: 1.2, x: 0.86, y: 0.13, direction: -1 },
  { delay: 5.4, x: 0.34, y: 0.1, direction: 1 },
  { delay: 10.1, x: 0.91, y: 0.51, direction: -1 },
] as const;

function drawMeteors(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  elapsed: number,
) {
  for (const meteor of meteors) {
    const age = (((elapsed - meteor.delay) % 14) + 14) % 14;
    if (age > 1.65) continue;
    const flight = Math.min(age / 0.88, 1);
    const dx = Math.min(210, width * 0.4) * meteor.direction;
    const dy = Math.min(130, height * 0.19);
    const x = meteor.x * width + dx * flight;
    const y = meteor.y * height + dy * flight;
    const tail = Math.min(0.48, flight);
    const fade = Math.min(1, age * 6, (1.65 - age) * 1.85);
    const tailX = x - dx * tail;
    const tailY = y - dy * tail;
    const trail = context.createLinearGradient(tailX, tailY, x + 0.01, y);
    trail.addColorStop(0, "rgba(143, 152, 246, 0)");
    trail.addColorStop(0.76, `rgba(170, 179, 255, ${fade * 0.6})`);
    trail.addColorStop(1, `rgba(247, 246, 255, ${fade})`);
    context.strokeStyle = trail;
    context.lineWidth = 1.7;
    context.beginPath();
    context.moveTo(tailX, tailY);
    context.lineTo(x, y);
    context.stroke();

    if (age < 0.78) continue;
    const sparks = age - 0.78;
    for (let index = 0; index < 9; index++) {
      const angle = (index * Math.PI * 2) / 9;
      const travel = sparks * (24 + (index % 4) * 17);
      const sparkX = x + Math.cos(angle) * travel + dx * sparks * 0.12;
      const sparkY = y + Math.sin(angle) * travel + sparks * sparks * 35;
      const opacity = Math.max(
        0,
        (1 - sparks / 0.87) * (0.45 + (index % 3) * 0.22),
      );
      context.fillStyle = `rgba(235, 233, 255, ${opacity})`;
      context.beginPath();
      context.arc(sparkX, sparkY, 0.65 + (index % 3) * 0.3, 0, Math.PI * 2);
      context.fill();
    }
  }
}

export function AuroraSky() {
  const surface = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = surface.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const stars = createStars();
    const luminousCurtains = curtains.map((curtain) => ({
      ...curtain,
      texture: makeCurtainTexture(curtain.rgb),
    }));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pointer = {
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
      strength: 0,
      targetStrength: 0,
    };
    let width = 0;
    let height = 0;
    let frame = 0;
    let last = 0;
    let elapsed = 0;
    let inView = true;

    function draw(time: number) {
      if (!context || !width || !height) return;
      context.clearRect(0, 0, width, height);

      for (const star of stars) {
        const alpha =
          star.brightness * (0.73 + Math.sin(time * 0.72 + star.phase) * 0.27);
        context.fillStyle = `rgba(221, 222, 255, ${alpha})`;
        context.beginPath();
        context.arc(
          star.x * width,
          star.y * height * 0.93,
          star.radius,
          0,
          2 * Math.PI,
        );
        context.fill();
      }

      context.globalCompositeOperation = "screen";
      const stretch = Math.min(width, height);
      const strandCount = Math.min(360, Math.max(110, Math.ceil(width / 4)));
      const strandWidth = (width * 1.1) / strandCount;
      const spread = Math.max(100, width * 0.16);
      for (const curtain of luminousCurtains) {
        const base = height * curtain.rise + (curtain.offset * stretch) / 700;
        const tall = stretch * 0.32;
        const vertical = Math.max(
          -0.7,
          Math.min(0.7, (pointer.y - base) / height),
        );
        for (let step = 0; step < strandCount; step++) {
          const ratio = step / strandCount;
          const x = (ratio * 1.1 - 0.05) * width;
          const distance = (x - pointer.x) / spread;
          const influence = Math.exp(-distance * distance) * pointer.strength;
          const wave =
            Math.sin(ratio * 8.5 + curtain.phase + time * 0.24) * 0.25 +
            Math.sin(ratio * 14.2 - curtain.phase - time * 0.19) * 0.09;
          const ripple = Math.cos(distance * 3.4 - time * 1.45) * influence;
          const lowerEdge =
            base +
            tall *
              (wave -
                ratio * 0.62 +
                ripple * 0.4 +
                vertical * influence * 0.65);
          const length =
            tall *
            (0.58 +
              0.23 * ratio +
              0.12 * Math.sin(ratio * 21 - time * 0.4) +
              Math.abs(ripple) * 0.18);
          const envelope =
            Math.pow(Math.sin(Math.PI * ratio), 2.4) * (0.35 + 0.65 * ratio);
          const grain =
            0.82 +
            0.1 * Math.sin(step * 0.93 + time * 0.8) +
            0.09 * Math.sin(step * 2.2 - time * 0.6);
          context.globalAlpha = curtain.opacity * envelope * grain;
          context.drawImage(
            curtain.texture,
            x,
            lowerEdge - length,
            strandWidth * 1.12,
            length,
          );
        }
      }
      context.globalAlpha = 1;
      context.globalCompositeOperation = "source-over";
      if (!reduced.matches) drawMeteors(context, width, height, elapsed);
    }

    function tick(now: number) {
      const delta = last ? Math.min(40, now - last) : 16;
      last = now;
      elapsed += delta / 1000;
      const ease = 1 - Math.exp(-delta / 155);
      pointer.x += (pointer.targetX - pointer.x) * ease;
      pointer.y += (pointer.targetY - pointer.y) * ease;
      pointer.strength += (pointer.targetStrength - pointer.strength) * ease;
      draw(elapsed);
      frame = requestAnimationFrame(tick);
    }

    function resize() {
      if (!canvas || !context) return;
      const bounds = canvas.getBoundingClientRect();
      width = bounds.width;
      height = bounds.height;
      const density = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.max(1, Math.round(width * density));
      canvas.height = Math.max(1, Math.round(height * density));
      context.setTransform(density, 0, 0, density, 0, 0);
      draw(reduced.matches ? 2 : elapsed);
    }

    function syncMotion() {
      cancelAnimationFrame(frame);
      if (reduced.matches) {
        pointer.strength = 0;
        pointer.targetStrength = 0;
        draw(2);
      } else if (inView) {
        last = 0;
        frame = requestAnimationFrame(tick);
      }
    }

    function move(event: PointerEvent) {
      if (
        !canvas ||
        event.pointerType === "touch" ||
        reduced.matches ||
        !inView
      )
        return;
      const bounds = canvas.getBoundingClientRect();
      const x = event.clientX - bounds.left;
      const y = event.clientY - bounds.top;
      if (x < 0 || x > width || y < 0 || y > height) {
        leave();
        return;
      }
      if (pointer.targetStrength === 0) {
        pointer.x = x;
        pointer.y = y;
      }
      pointer.targetX = x;
      pointer.targetY = y;
      pointer.targetStrength = 1;
    }

    function leave() {
      pointer.targetStrength = 0;
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    const visibility = new IntersectionObserver(([entry]) => {
      if (entry && entry.isIntersecting !== inView) {
        inView = entry.isIntersecting;
        syncMotion();
      }
    });
    visibility.observe(canvas);
    resize();
    syncMotion();
    reduced.addEventListener("change", syncMotion);
    window.addEventListener("pointermove", move, { passive: true });
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("blur", leave);
    window.addEventListener("scroll", leave, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      visibility.disconnect();
      reduced.removeEventListener("change", syncMotion);
      window.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("blur", leave);
      window.removeEventListener("scroll", leave);
    };
  }, []);

  return <canvas ref={surface} className="landing-sky" aria-hidden />;
}
