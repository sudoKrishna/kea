import { readWorkspaceToken } from "./workspace-session";
import type {
  BenchmarkDimension,
  BenchmarkProvider,
  BenchmarkSkill,
  BenchmarkTurn,
} from "../../../backend/src/domain/benchmark";

export type {
  BenchmarkAnswer,
  BenchmarkHistoryTurn,
  BenchmarkProvider,
  BenchmarkSkill,
  BenchmarkTrace,
  BenchmarkTurn,
  BenchmarkUsage,
} from "../../../backend/src/domain/benchmark";

export const providerNames: Record<BenchmarkProvider, string> = {
  deepseek: "DeepSeek",
  groq: "Groq",
  cerebras: "Cerebras",
  cohere: "Cohere",
};

export const skillNames: Record<BenchmarkSkill, string> = {
  math: "Math",
  coding: "Coding",
  writing: "Writing",
  reasoning: "Reasoning",
  general: "General knowledge",
};

export const dimensionNames: Record<BenchmarkDimension, string> = {
  correctness: "Correctness",
  reasoning: "Reasoning",
  clarity: "Clarity",
  helpfulness: "Helpfulness",
  skill: "Task skill",
};

export type StoredTurn = BenchmarkTurn & { conversationId: string };

function openHistory(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("kea-benchmark", 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore("turns", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadHistory(): Promise<StoredTurn[]> {
  if (readWorkspaceToken()) return [];
  const database = await openHistory();
  try {
    return await new Promise((resolve, reject) => {
      const request = database
        .transaction("turns")
        .objectStore("turns")
        .getAll();
      request.onsuccess = () =>
        resolve(
          (request.result as StoredTurn[]).sort((a, b) =>
            a.createdAt.localeCompare(b.createdAt),
          ),
        );
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}

export async function saveTurn(turn: StoredTurn): Promise<void> {
  if (readWorkspaceToken()) return;
  const database = await openHistory();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction("turns", "readwrite");
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      transaction.objectStore("turns").put(turn);
    });
  } finally {
    database.close();
  }
}

export function getLeaderboard(
  turns: BenchmarkTurn[],
  skill: BenchmarkSkill | "all",
) {
  const standings = new Map<
    string,
    {
      model: string;
      provider: BenchmarkProvider;
      scores: number[];
    }
  >();
  for (const turn of turns) {
    if (skill !== "all" && turn.skill !== skill) continue;
    for (const answer of turn.answers) {
      if (
        answer.status !== "answered" ||
        answer.overall === null ||
        answer.judgments.length < 2
      )
        continue;
      const key = `${answer.provider}:${answer.model}`;
      const row = standings.get(key) ?? {
        model: answer.model,
        provider: answer.provider,
        scores: [],
      };
      row.scores.push(
        skill === "all"
          ? answer.overall
          : (answer.scores?.skill ?? answer.overall),
      );
      standings.set(key, row);
    }
  }
  return [...standings.values()]
    .map(({ scores, ...model }) => ({
      ...model,
      count: scores.length,
      score: scores.reduce((sum, score) => sum + score, 0) / scores.length,
    }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.count - a.count ||
        a.model.localeCompare(b.model),
    );
}
