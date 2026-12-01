import styles from "./page.module.css";

const dimensions = ["correctness", "helpfulness", "safety", "faithfulness"] as const;
const providerNames = { deepseek: "DeepSeek", groq: "Groq", cerebras: "Cerebras", cohere: "Cohere", openai: "OpenAI" };

export type JudgeAttempt = {
  provider: keyof typeof providerNames;
  model: string;
  weight: number;
  latencyMs: number;
} & ({
  status: "succeeded";
  result: {
    dimensions: Record<(typeof dimensions)[number], { score: number; confidence: number; rationale: string }>;
  };
} | {
  status: "failed";
  reason: string;
});

export function JudgePanel({ attempts }: { attempts: JudgeAttempt[] }) {
  const successful = attempts.filter(attempt => attempt.status === "succeeded");
  return (
    <details className={styles.judgePanel}>
      <summary>{successful.length} of {attempts.length} judges scored</summary>
      <ul>
        {attempts.map(attempt => (
          <li key={attempt.provider}>
            <strong>{providerNames[attempt.provider]} · {attempt.model}</strong>
            {attempt.status === "failed" ? <p>{attempt.reason}</p> : (
              <>
                <p>Weight {attempt.weight} · {(attempt.latencyMs / 1000).toFixed(2)}s</p>
                {dimensions.map(dimension => {
                  const result = attempt.result.dimensions[dimension];
                  return (
                    <p key={dimension}>
                      <strong className={styles.dimensionName}>{dimension}</strong>{" "}
                      {result.score}/5 · {Math.round(result.confidence * 100)}% confidence
                      <span>{result.rationale}</span>
                    </p>
                  );
                })}
              </>
            )}
          </li>
        ))}
      </ul>
      {successful.length < 2 ? <p>Agreement requires at least two judges.</p> : (
        <div>
          <strong>Inter-judge agreement</strong>
          {dimensions.map(dimension => {
            const scores = successful.map(attempt => attempt.result.dimensions[dimension].score);
            const low = Math.min(...scores);
            const high = Math.max(...scores);
            return (
              <p key={dimension}>
                <strong className={styles.dimensionName}>{dimension}</strong>{" "}
                {low === high ? `all ${successful.length} agreed on ${low}/5` : `scores ranged from ${low} to ${high} out of 5`}
              </p>
            );
          })}
        </div>
      )}
    </details>
  );
}
