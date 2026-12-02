import { obstacleCourse, type Frame } from "./simulation";

type Point = { x: number; y: number; z: number };
type Screen = { x: number; y: number; scale: number; depth: number };
const nearColor = "#6cf5e0";
const farColor = "#438980";

export function drawScene(ctx: CanvasRenderingContext2D, width: number, height: number, pose: Frame, orbit: number, obstaclesEnabled = true) {
  const magnitude = Math.min(width, height) * 1.66;
  const angle = orbit;
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const cameraX = pose.x + 0.72;
  const elevation = 0.22;
  function project(point: Point): Screen {
    const x = point.x - cameraX;
    const y = point.y - 0.86;
    const across = x * cos + point.z * sin;
    const depth = point.z * cos - x * sin;
    const scale = magnitude / (5.3 + depth);
    return { x: width * 0.5 + across * scale, y: height * 0.52 - (y + depth * elevation) * scale, scale, depth };
  }
  function line(a: Point, b: Point, color: string, thickness: number) {
    const p = project(a), q = project(b);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(q.x, q.y);
    ctx.lineCap = "round";
    ctx.lineWidth = thickness;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  function polygon(points: Point[], fill: string, outline?: string) {
    ctx.beginPath();
    points.map(project).forEach((p, index) => {
      if (index === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    if (outline) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = outline;
      ctx.stroke();
    }
  }
  const backdrop = ctx.createLinearGradient(0, 0, 0, height);
  backdrop.addColorStop(0, "#ffffff");
  backdrop.addColorStop(1, "#ffffff");
  ctx.fillStyle = backdrop;
  ctx.fillRect(0, 0, width, height);

  const start = Math.floor(cameraX) - 5;
  const end = start + 12;
  polygon([{ x: start, y: 0, z: -2.8 }, { x: end, y: 0, z: -2.8 },
    { x: end, y: 0, z: 2.8 }, { x: start, y: 0, z: 2.8 }], "#f2f3f4");
  polygon([{ x: start, y: 0.001, z: -0.78 }, { x: end, y: 0.001, z: -0.78 },
    { x: end, y: 0.001, z: 0.78 }, { x: start, y: 0.001, z: 0.78 }], "#e6e8ed");
  for (let x = start; x <= end; x++) {
    line({ x, y: 0.002, z: -2.8 }, { x, y: 0.002, z: 2.8 }, "#cbd0d9", 0.8);
    line({ x, y: 0.004, z: -0.72 }, { x, y: 0.004, z: -0.55 }, "#757d92", 1);
    const label = project({ x, y: 0.006, z: 1.14 });
    ctx.fillStyle = "#657083";
    ctx.font = "11px monospace";
    if (x >= 0) ctx.fillText(`${x} m`, label.x, label.y);
  }
  for (let z = -2.8; z <= 2.81; z += 0.56) {
    line({ x: start, y: 0.002, z }, { x: end, y: 0.002, z }, "#d4d8e0", 0.8);
  }
  for (const z of [-0.78, 0.78]) line({ x: start, y: 0.005, z }, { x: end, y: 0.005, z }, "#8f95a7", 1.3);

  for (const [index, obstacle] of (obstaclesEnabled ? obstacleCourse : []).entries()) {
    const half = obstacle.width / 2;
    const color = index === 1 ? "#bb7134" : "#d38a42";
    polygon([
      { x: obstacle.x - half, y: 0, z: -0.7 }, { x: obstacle.x + half, y: 0, z: -0.7 },
      { x: obstacle.x + half, y: obstacle.height, z: -0.7 }, { x: obstacle.x - half, y: obstacle.height, z: -0.7 },
    ], color, "#83512e");
    polygon([
      { x: obstacle.x + half, y: 0, z: -0.7 }, { x: obstacle.x + half, y: 0, z: 0.7 },
      { x: obstacle.x + half, y: obstacle.height, z: 0.7 }, { x: obstacle.x + half, y: obstacle.height, z: -0.7 },
    ], "#a96132", "#83512e");
    polygon([
      { x: obstacle.x - half, y: obstacle.height * 0.68, z: -0.7 }, { x: obstacle.x + half, y: obstacle.height * 0.68, z: -0.7 },
      { x: obstacle.x + half, y: obstacle.height * 0.82, z: -0.7 }, { x: obstacle.x - half, y: obstacle.height * 0.82, z: -0.7 },
    ], "#f6dfb2");
    for (const z of [-0.72, 0.72]) {
      line({ x: obstacle.x - half - 0.09, y: 0, z }, { x: obstacle.x - half - 0.09, y: obstacle.height * 1.35, z }, "#8d653f", 2.2);
      line({ x: obstacle.x + half + 0.09, y: 0, z }, { x: obstacle.x + half + 0.09, y: obstacle.height * 1.35, z }, "#8d653f", 2.2);
    }
  }

  const shadow = project({ x: pose.x + 0.15, y: 0, z: 0 });
  ctx.beginPath();
  ctx.ellipse(shadow.x, shadow.y, shadow.scale * 0.45, shadow.scale * 0.12, -0.1, 0, Math.PI * 2);
  ctx.fillStyle = "#36405638";
  ctx.fill();

  function limb(a: Point, b: Point, radius: number, tone: string) {
    const p = project(a), q = project(b);
    const size = (p.scale + q.scale) * radius;
    line(a, b, "#071822", size + 3);
    line(a, b, tone, size);
    line({ ...a, z: a.z - 0.022 }, { ...b, z: b.z - 0.022 }, "#d4fff74f", size * 0.25);
  }
  function joint(point: Point, radius: number, color: string) {
    const p = project(point), r = p.scale * radius;
    if (r <= 0) return;
    const gradient = ctx.createRadialGradient(p.x - r * 0.32, p.y - r * 0.35, 0, p.x, p.y, r);
    gradient.addColorStop(0, "#e1fffa");
    gradient.addColorStop(0.38, color);
    gradient.addColorStop(1, "#224e57");
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.strokeStyle = "#142b34";
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  const forward = Math.sin(pose.pitch);
  const up = Math.cos(pose.pitch);
  const torso = (distance: number, z = 0): Point => ({
    x: pose.x + distance * forward, y: pose.height + distance * up, z,
  });
  function leg(index: 0 | 1) {
    const z = index === 0 ? 0.155 : -0.155;
    const tone = index === 0 ? nearColor : farColor;
    const hip = torso(0, z);
    const foot = { x: pose.feet[index].x, y: pose.feet[index].y + 0.055, z };
    const dx = foot.x - hip.x, dy = foot.y - hip.y;
    const length = Math.max(0.01, Math.hypot(dx, dy));
    const bend = Math.sqrt(Math.max(0, 0.55 ** 2 - (length * 0.5) ** 2));
    const knee = { x: (hip.x + foot.x) / 2 - dy / length * bend, y: Math.max(0.09, (hip.y + foot.y) / 2 + dx / length * bend), z };
    limb(hip, knee, 0.079, tone);
    limb(knee, foot, 0.061, tone);
    limb({ ...foot, x: foot.x - 0.065 }, { ...foot, x: foot.x + 0.145 }, 0.048, tone);
    joint(knee, 0.047, tone);
  }
  function arm(index: 0 | 1) {
    const z = index === 0 ? 0.24 : -0.24;
    const tone = index === 0 ? nearColor : farColor;
    const swing = Math.max(-0.43, Math.min(0.43, (pose.x - pose.feet[index].x) * 0.85));
    const shoulder = torso(0.46, z);
    const elbow = { x: shoulder.x + swing, y: shoulder.y - 0.255 * up, z };
    const hand = { x: elbow.x + 0.12 + swing * 0.38, y: elbow.y - 0.15 * up, z };
    limb(shoulder, elbow, 0.048, tone);
    limb(elbow, hand, 0.038, tone);
    joint(shoulder, 0.044, tone);
  }
  leg(1);
  arm(1);
  limb(torso(0.03), torso(0.45), 0.17, "#54c7be");
  limb(torso(0.07, -0.13), torso(0.07, 0.13), 0.10, "#68dbce");
  limb(torso(0.45, -0.19), torso(0.45, 0.19), 0.12, "#75e5d7");
  joint(torso(0.08), 0.085, "#53bfb7");
  limb(torso(0.46), torso(0.56), 0.06, nearColor);
  joint(torso(0.68), 0.125, "#81e7df");
  const visor = torso(0.71, -0.015);
  line({ ...visor, x: visor.x + 0.089, z: -0.017 }, { ...visor, x: visor.x + 0.102, z: 0.073 }, "#0d3842", 3);
  leg(0);
  arm(0);
}
