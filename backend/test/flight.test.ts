import assert from "node:assert/strict";
import test from "node:test";
import {
  parseFlightStrategy,
  parseFlightReviews,
} from "../src/flight/policy.js";
import { fly, makeCourse, world } from "../src/flight/simulator.js";
import { attemptLimit, trainCourse } from "../src/flight/training.js";

const steady = {
  lookAhead: 75,
  aimOffset: 3,
  velocityLead: 0.11,
  deadband: 18,
  cooldown: 14,
};
const late = {
  lookAhead: 48,
  aimOffset: 34,
  velocityLead: 0,
  deadband: 35,
  cooldown: 29,
};

test("the same seed and policy yield a reproducible replay and keep gates within bounds", () => {
  const course = makeCourse(1432);
  assert.equal(course.length, world.gates);
  assert.deepEqual(course, makeCourse(1432));
  assert.notDeepEqual(course, makeCourse(9351));
  assert.ok(
    course.every(
      (gate) =>
        gate.center - gate.gap / 2 > 0 &&
        gate.center + gate.gap / 2 < world.height,
    ),
  );
  const trial = fly(course, steady);
  assert.deepEqual(trial, fly(makeCourse(1432), steady));
  assert.equal(trial.frames.at(-1)?.tick, trial.ticks);
  assert.equal(trial.gateTicks.length, trial.cleared);
  assert.ok(
    trial.gateTicks.every(
      (tick, index) =>
        tick < trial.ticks &&
        (index === 0 || tick > trial.gateTicks[index - 1]!),
    ),
  );
  assert.ok(
    trial.frames.every(
      (frame, index) =>
        index === 0 || frame.tick > trial.frames[index - 1]!.tick,
    ),
  );
});

test("different policies can rank differently on shared seeded courses", () => {
  const seeds = [1432, 9351, 17270];
  const cleared = (policy: typeof steady) =>
    seeds.reduce(
      (total, seed) => total + fly(makeCourse(seed), policy).cleared,
      0,
    );
  assert.ok(cleared(steady) > cleared(late));
});

test("model prose does not invalidate a valid flight controller", () => {
  const result = parseFlightStrategy({
    ...steady,
    strategy: "Why it flies. ".repeat(60),
  });
  assert.deepEqual(result.policy, steady);
  assert.equal(result.strategy.length, 380);
  assert.deepEqual(
    parseFlightStrategy({ policy: { ...steady, cooldown: "14" } }).policy,
    steady,
  );
  assert.throws(() =>
    parseFlightStrategy({ ...steady, cooldown: 100, strategy: "Too slow" }),
  );
});

test("a malformed review does not discard the valid notes", () => {
  const results = parseFlightReviews({
    reviews: [
      { id: 1, explanation: "Example ".repeat(80) },
      { id: "2", explanation: "" },
    ],
  });
  assert.equal(results.length, 1);
  assert.equal(results[0]?.id, "1");
  assert.ok(results[0]!.explanation.length <= 450);
});

test("crash feedback produces retries and retains the best learned flight", () => {
  const course = makeCourse(9351);
  const policy = {
    lookAhead: 180,
    aimOffset: 0,
    velocityLead: 0.22,
    deadband: 8,
    cooldown: 6,
  };
  const trained = trainCourse(course, policy);
  assert.deepEqual(trained.attempts[0]?.trial, fly(course, policy));
  assert.ok(
    trained.attempts.length > 1 && trained.attempts.length <= attemptLimit,
  );
  assert.ok(trained.best.cleared > trained.attempts[0]!.trial.cleared);
  assert.ok(
    trained.attempts.every(
      ({ trial }) => trial.cleared <= trained.best.cleared,
    ),
  );
  assert.deepEqual(trained, trainCourse(makeCourse(9351), policy));
});
