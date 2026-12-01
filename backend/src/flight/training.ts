import {
  fly,
  world,
  type FlightPolicy,
  type FlightTrial,
  type Gate,
} from "./simulator.js";

export const attemptLimit = 7;

export interface FlightAttempt {
  trial: FlightTrial;
  adjustment: string;
}

function better(next: FlightTrial, best: FlightTrial) {
  return (
    next.cleared > best.cleared ||
    (next.cleared === best.cleared && next.ticks > best.ticks)
  );
}

export function trainCourse(course: Gate[], policy: FlightPolicy) {
  let best = fly(course, policy);
  let bestPolicy = policy;
  let bestPath = new Map<number, number>();
  let stalled = 0;
  const attempts: FlightAttempt[] = [
    { trial: best, adjustment: "Original model strategy" },
  ];

  for (
    let index = 1;
    index < attemptLimit && best.cause !== "finished";
    index++
  ) {
    const gate = course[best.cleared];
    const y = best.frames.at(-1)?.y ?? world.height / 2;
    const wentHigh =
      best.cause === "ceiling" ||
      (best.cause === "gate" && gate !== undefined && y < gate.center);
    const direction = wentHigh ? 1 : -1;
    const path = new Map(bestPath);
    let candidate = bestPolicy;
    let adjustment: string;
    if (best.cause === "gate" && gate) {
      const step = [22, 38, 12, 52, 65, 32][stalled % 6]!;
      const target = Math.max(
        -78,
        Math.min(78, (path.get(best.cleared) ?? 0) + direction * step),
      );
      path.set(best.cleared, target);
      if (stalled >= 2) {
        candidate = {
          ...candidate,
          lookAhead: Math.max(
            35,
            Math.min(240, candidate.lookAhead + (stalled % 2 ? -32 : 28)),
          ),
        };
      }
      adjustment = `Aim ${wentHigh ? "lower" : "higher"} at gate ${best.cleared + 1}${candidate === bestPolicy ? "" : " and adjust look-ahead"}.`;
    } else {
      candidate = {
        ...candidate,
        aimOffset: Math.max(
          -38,
          Math.min(38, candidate.aimOffset + direction * (12 + stalled * 5)),
        ),
      };
      adjustment = wentHigh
        ? "Lower the default flight altitude."
        : "Raise the default flight altitude.";
    }
    const trial = fly(course, candidate, path);
    attempts.push({ trial, adjustment });
    if (better(trial, best)) {
      best = trial;
      bestPolicy = candidate;
      bestPath = path;
      stalled = 0;
    } else {
      stalled++;
    }
  }
  return { best, attempts };
}
