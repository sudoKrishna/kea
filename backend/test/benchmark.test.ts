import assert from "node:assert/strict";
import test from "node:test";
import { runBenchmark } from "../src/benchmark/run.js";
import {
  benchmarkDimensions,
  benchmarkProviders,
} from "../src/domain/benchmark.js";

type Model = Parameters<typeof runBenchmark>[0][number];

test(
  "benchmarks parallel answers with provider-specific history and excludes self-judging",
  { timeout: 2000 },
  async () => {
    const started = new Set<string>();
    let releaseAnswers!: () => void;
    const allStarted = new Promise<void>((resolve) => {
      releaseAnswers = resolve;
    });
    const models = benchmarkProviders.map((provider): Model => ({
      provider,
      model: `${provider}-test`,
      configured: true,
      inputUsdPerMillion: 1,
      outputUsdPerMillion: 2,
      evaluate: async () => {
        throw new Error("Unexpected evaluator");
      },
      async completeText(messages) {
        const prior = messages.find((message) => message.role === "assistant");
        assert.equal(prior?.content, `previous ${provider}`);
        started.add(provider);
        if (started.size === 4) releaseAnswers();
        await allStarted;
        return {
          text: `answer from ${provider}`,
          truncated: false,
          inputTokens: 20,
          outputTokens: 10,
        };
      },
      async completeJson(messages) {
        const payload = JSON.parse(String(messages.at(-1)?.content));
        if (!payload.candidates)
          return {
            payload: { skill: "math" },
            inputTokens: 10,
            outputTokens: 5,
          };
        assert.equal(started.size, 4);
        assert.equal(payload.candidates.length, 3);
        assert.ok(
          payload.candidates.every(
            (candidate: { answer: string }) =>
              candidate.answer !== `answer from ${provider}`,
          ),
        );
        return {
          payload: {
            scores: payload.candidates.map(
              (candidate: { id: string; answer: string }) => ({
                id: candidate.id,
                confidence: 0.8,
                dimensions: Object.fromEntries(
                  benchmarkDimensions.map((key) => [
                    key,
                    {
                      score: candidate.answer.includes("groq") ? 5 : 4,
                      rationale: "Checked the calculation.",
                    },
                  ]),
                ),
              }),
            ),
          },
          inputTokens: 200,
          outputTokens: 50,
        };
      },
    }));

    const turn = await runBenchmark(
      models,
      "What if we double it?",
      [
        {
          prompt: "Calculate five squared.",
          answers: Object.fromEntries(
            benchmarkProviders.map((provider) => [
              provider,
              `previous ${provider}`,
            ]),
          ),
        },
      ],
      new AbortController().signal,
    );

    assert.equal(turn.skill, "math");
    assert.equal(turn.classification, "model");
    assert.ok(turn.trace);
    const spans = turn.trace.spans;
    assert.equal(spans.length, 9);
    const answers = spans.filter((span) => span.phase === "answer");
    const judges = spans.filter((span) => span.phase === "judge");
    assert.equal(answers.length, 4);
    assert.equal(judges.length, 4);
    const answersEnd = Math.max(
      ...answers.map((span) => span.startMs + span.durationMs),
    );
    assert.ok(judges.every((span) => span.startMs >= answersEnd));
    assert.ok(
      spans.every(
        (span) =>
          span.startMs >= 0 &&
          span.startMs + span.durationMs <= turn.trace!.durationMs,
      ),
    );
    for (const answer of turn.answers) {
      assert.equal(answer.status, "answered");
      if (answer.status !== "answered") continue;
      assert.equal(answer.expectedJudges, 3);
      assert.equal(answer.judgments.length, 3);
      assert.ok(
        answer.judgments.every((judge) => judge.provider !== answer.provider),
      );
      assert.equal(answer.overall, answer.provider === "groq" ? 5 : 4);
      assert.equal(answer.agreement, 1);
      assert.equal(answer.usage.costUsd, 0.00004);
    }
  },
);

test("keeps available answers when classification, one candidate and one judge fail", async () => {
  const models = benchmarkProviders.map((provider, index): Model => ({
    provider,
    model: `${provider}-test`,
    configured: index < 3,
    evaluate: async () => {
      throw new Error("Unexpected evaluator");
    },
    async completeText() {
      if (index === 2) throw new Error("provider down");
      return {
        text: `candidate ${provider}`,
        truncated: false,
        inputTokens: null,
        outputTokens: null,
      };
    },
    async completeJson(messages) {
      const payload = JSON.parse(String(messages.at(-1)?.content));
      if (!payload.candidates || index === 0)
        return { payload: null, inputTokens: null, outputTokens: null };
      return {
        payload: {
          scores: payload.candidates.map(({ id }: { id: string }) => ({
            id,
            confidence: 0.5,
            dimensions: Object.fromEntries(
              benchmarkDimensions.map((key) => [
                key,
                {
                  score: index === 1 ? 3 : 5,
                  rationale: "Different assessments.",
                },
              ]),
            ),
          })),
        },
        inputTokens: null,
        outputTokens: null,
      };
    },
  }));

  const turn = await runBenchmark(
    models,
    "Calculate 18 * 7.",
    [],
    new AbortController().signal,
  );
  assert.equal(turn.skill, "math");
  assert.equal(turn.classification, "fallback");
  assert.ok(turn.trace);
  assert.equal(
    turn.trace.spans.find((span) => span.phase === "classification")?.status,
    "failed",
  );
  assert.ok(turn.trace.spans.every((span) => span.provider !== "cohere"));
  const [first, second, failed, missing] = turn.answers;
  assert.equal(first?.status, "answered");
  assert.equal(second?.status, "answered");
  if (first?.status === "answered") {
    assert.equal(first.overall, 4);
    assert.equal(first.agreement, 0.5);
  }
  if (second?.status === "answered") {
    assert.equal(second.judgments.length, 1);
    assert.equal(second.agreement, null);
  }
  assert.equal(failed?.status, "failed");
  assert.equal(missing?.status, "failed");
});
