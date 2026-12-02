export type Mode = "walk" | "run";
export type Focus = "balance" | "stride" | "cadence" | "drive" | "jump";
export type Policy = Record<Focus, number>;
export type Foot = { x: number; y: number };
export type Frame = { x: number; height: number; pitch: number; crouch: number; feet: [Foot, Foot] };
export type Metrics = {
  score: number; distance: number; duration: number; speed: number; tilt: number;
  contacts: number; fallen: boolean; obstaclesCleared: number; obstacleHits: number;
};
export type Trial = { policy: Policy; metrics: Metrics; frames: Frame[] };
export type Generation = { number: number; best: Trial; replay: Trial; failures: number; trials: number };

export const initialPolicy: Policy = { balance: 7, stride: 0.28, cadence: 1.45, drive: 3.6, jump: 0.34 };
export const gravity = 9.81;
export const obstacleCourse = [
  { x: 2.1, width: 0.42, height: 0.48 },
  { x: 4.35, width: 0.48, height: 0.62 },
  { x: 6.6, width: 0.42, height: 0.52 },
] as const;
const duration = 5;
const dt = 1 / 120;
const batchSize = 8;
const bounds: Record<Focus, [number, number]> = {
  balance: [1, 42], stride: [0.08, 0.5], cadence: [0.85, 3.8], drive: [0.8, 9], jump: [0.12, 0.58],
};

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const round = (value: number) => Math.round(value * 100) / 100;
export const targetSpeed = (mode: Mode) => mode === "walk" ? 1.45 : 3.05;

export function simulate(policy: Policy, mode: Mode, obstaclesEnabled = true): Trial {
  let x = 0, height = 0.96, pitch = 0.08, vx = 0.15, vy = 0, omega = 0.2;
  const legs = [-0.1, 0.12].map(anchor => ({ anchor, start: anchor, goal: anchor, swinging: false }));
  let elapsed = 0, peakTilt = 0, contacts = 0, fallen = false;
  let jumpCount = 0, nextObstacle = 0, obstacleHits = 0, obstaclesCleared = 0;
  const frames: Frame[] = [];
  const duty = mode === "walk" ? 0.62 : 0.45;
  const speed = targetSpeed(mode);
  const course = obstaclesEnabled ? obstacleCourse : [];
  const jumpHeight = policy.jump;

  for (let step = 0; step <= duration / dt; step++) {
    elapsed = step * dt;
    const obstacle = course[nextObstacle];
    const grounded = height <= 0.965 && vy <= 0.12;
    // Load the legs before the hurdle, then use a low, forward arc instead of a vertical hop.
    if (obstacle && grounded && x >= obstacle.x - 1.05 && x <= obstacle.x - 0.82) {
      vy = Math.sqrt(2 * gravity * jumpHeight);
      jumpCount++;
    }
    const approach = obstacle ? clamp((1.42 - (obstacle.x - x)) / 0.48, 0, 1) : 0;
    const crouch = obstaclesEnabled && obstacle && x < obstacle.x - 0.76 ? Math.sin(approach * Math.PI) * 0.12 : 0;

    let planted = 0;
    const feet = legs.map((leg, index) => {
      const phase = (elapsed * policy.cadence + index * 0.5 + 0.03) % 1;
      const swinging = phase >= duty;
      if (swinging && !leg.swinging) {
        leg.start = leg.anchor;
        leg.goal = x + vx * (1 - duty) / policy.cadence + policy.stride;
      }
      if (!swinging && leg.swinging) leg.anchor = leg.goal;
      leg.swinging = swinging;
      if (!swinging) {
        if (grounded && Math.hypot(leg.anchor - x, height - 0.96) < 1.2) planted++;
        return { x: leg.anchor, y: 0 };
      }
      const t = (phase - duty) / (1 - duty);
      const eased = t * t * (3 - 2 * t);
      const clearance = mode === "walk" ? 0.2 : 0.32;
      return { x: leg.start + (leg.goal - leg.start) * eased, y: clearance * Math.sin(Math.PI * t) };
    }) as [Foot, Foot];

    if (planted) contacts++;
    peakTilt = Math.max(peakTilt, Math.abs(pitch));
    if (step % 3 === 0) frames.push({ x, height, pitch, crouch, feet });
    const activeObstacle = course.find(item => Math.abs(x - item.x) < item.width / 2 + 0.13);
    if (activeObstacle && height < activeObstacle.height + 0.48) {
      fallen = true;
      obstacleHits++;
      for (let extra = 1; extra <= 12; extra++) {
        const t = extra / 12;
        frames.push({
          x: x + vx * t * 0.24,
          height: Math.max(0.2, height - 0.66 * t * t),
          pitch: pitch + (pitch < 0 ? -1 : 1) * (1.47 - Math.abs(pitch)) * t,
          crouch: 0,
          feet,
        });
      }
      break;
    }

    if (height < 0.52 || Math.abs(pitch) > 0.96) {
      fallen = true;
      for (let extra = 1; extra <= 12; extra++) {
        const t = extra / 12;
        frames.push({
          x: x + vx * t * 0.24,
          height: Math.max(0.2, height - 0.66 * t * t),
          pitch: pitch + (pitch < 0 ? -1 : 1) * (1.47 - Math.abs(pitch)) * t,
          crouch: 0,
          feet,
        });
      }
      break;
    }

    if (obstacle && x > obstacle.x + obstacle.width / 2) {
      obstaclesCleared++;
      nextObstacle++;
    }
    const airborne = height > 0.99 || vy > 0.16;
    const horizontal = planted && !airborne ? clamp((speed - vx) * policy.drive, -5, 6) : 0;
    const support = planted && !airborne ? clamp(gravity + (0.96 - height) * 96 - vy * 12, 0, 28) : 0;
    const gaitLean = clamp((vx - speed) * 0.045, -0.08, 0.08);
    const torque = planted && !airborne
      ? -policy.balance * (pitch - gaitLean) - 5.8 * omega
      : -0.28 * omega;
    vx += (horizontal - vx * 0.19) * dt;
    vy += (support - gravity) * dt;
    omega += (12.5 * Math.sin(pitch) + horizontal * 0.12 + torque) * dt;
    x += vx * dt;
    height += vy * dt;
    if (height <= 0.96 && vy < 0) {
      height = 0.96;
      vy = 0;
    }
    pitch += omega * dt;
  }

  const contactRatio = contacts / (elapsed / dt + 1);
  const gaitPenalty = mode === "run" ? Math.max(0, contactRatio - 0.95) * 5 : 0;
  const score = x + elapsed * 0.7 + obstaclesCleared * 1.4 - obstacleHits * 2 - peakTilt * 1.2 - gaitPenalty - (fallen ? 2 : 0) - jumpCount * 0.04;
  return {
    policy,
    frames,
    metrics: {
      score: round(score), distance: round(x), duration: round(elapsed), speed: round(x / Math.max(dt, elapsed)),
      tilt: round(peakTilt * 180 / Math.PI), contacts: round(contactRatio * 100) / 100, fallen,
      obstaclesCleared, obstacleHits,
    },
  };
}

export function createGeneration(mode: Mode, number: number, parent?: Trial, focus?: Focus, obstaclesEnabled = true): Generation {
  const baseline = parent ?? simulate(initialPolicy, mode, obstaclesEnabled);
  let seed = (number + 1) * 92821 + (mode === "run" ? 97 : 0);
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const candidates = [baseline];
  const spread = Math.max(0.09, 0.43 / Math.sqrt(number + 1));
  const searchKeys = (Object.keys(bounds) as Focus[]).filter(key => obstaclesEnabled || key !== "jump");
  for (let i = 1; i < batchSize; i++) {
    const policy = { ...baseline.policy };
    for (const key of searchKeys) {
      const [low, high] = bounds[key];
      const bias = key === focus ? 1.65 : 1;
      policy[key] = clamp(policy[key] + (random() * 2 - 1) * (high - low) * spread * bias, low, high);
    }
    candidates.push(simulate(policy, mode, obstaclesEnabled));
  }

  const best = candidates.reduce((winner, trial) => trial.metrics.score > winner.metrics.score ? trial : winner);
  return {
    number, best,
    replay: number === 1 ? baseline : candidates.slice(1).find(trial => trial.metrics.fallen) ?? best,
    failures: candidates.filter(trial => trial.metrics.fallen).length,
    trials: candidates.length,
  };
}
