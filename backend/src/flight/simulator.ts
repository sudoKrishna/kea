export const world = {
  width: 960,
  height: 360,
  birdX: 122,
  radius: 9,
  tickRate: 60,
  sampleEvery: 5,
  gateWidth: 36,
  gates: 14,
  startingGap: 192,
  gapStep: 6.5,
  minimumGap: 108,
  gravity: 760,
  flapVelocity: -267,
  speed: 174,
} as const;

export interface FlightPolicy {
  lookAhead: number;
  aimOffset: number;
  velocityLead: number;
  deadband: number;
  cooldown: number;
}

export interface Gate {
  x: number;
  center: number;
  gap: number;
}

export interface FlightFrame {
  tick: number;
  y: number;
}

export interface FlightTrial {
  cleared: number;
  ticks: number;
  cause: "gate" | "floor" | "ceiling" | "finished";
  flaps: number;
  frames: FlightFrame[];
  gateTicks: number[];
}

export function makeCourse(seed: number): Gate[] {
  let state = seed >>> 0;
  let center: number = world.height / 2;
  return Array.from({ length: world.gates }, (_, index) => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    center = Math.max(
      102,
      Math.min(258, center + (state / 4294967296 - 0.5) * 122),
    );
    return {
      x: 455 + index * 218,
      center,
      gap: Math.max(
        world.minimumGap,
        world.startingGap - index * world.gapStep,
      ),
    };
  });
}

export function fly(
  course: Gate[],
  policy: FlightPolicy,
  corrections: ReadonlyMap<number, number> = new Map(),
): FlightTrial {
  let y: number = world.height / 2;
  let vy = 0;
  let lastFlap = -100;
  let flaps = 0;
  let cleared = 0;
  const frames = [{ tick: 0, y }];
  const gateTicks: number[] = [];

  function finish(tick: number, cause: FlightTrial["cause"]): FlightTrial {
    if (frames.at(-1)?.tick !== tick) frames.push({ tick, y });
    return { cleared, ticks: tick, cause, flaps, frames, gateTicks };
  }

  for (let tick = 1; tick <= 1_800; tick++) {
    const scroll = (tick * world.speed) / world.tickRate;
    const next = course[cleared];
    if (!next) return finish(tick, "finished");
    const distance = next.x - world.birdX - scroll;
    const target =
      (distance <= policy.lookAhead
        ? next.center + (corrections.get(cleared) ?? 0)
        : world.height / 2) + policy.aimOffset;
    if (
      y + Math.max(0, vy) * policy.velocityLead > target + policy.deadband &&
      tick - lastFlap >= policy.cooldown
    ) {
      vy = world.flapVelocity;
      lastFlap = tick;
      flaps++;
    }

    vy += world.gravity / world.tickRate;
    y += vy / world.tickRate;
    if (tick % world.sampleEvery === 0) frames.push({ tick, y });

    if (y - world.radius < 0) return finish(tick, "ceiling");
    if (y + world.radius > world.height) return finish(tick, "floor");
    if (distance < world.radius && distance + world.gateWidth > -world.radius) {
      if (
        y - world.radius < next.center - next.gap / 2 ||
        y + world.radius > next.center + next.gap / 2
      ) {
        return finish(tick, "gate");
      }
    }
    if (distance + world.gateWidth <= -world.radius) {
      gateTicks.push(tick);
      cleared++;
    }
  }
  return finish(1_800, "finished");
}
