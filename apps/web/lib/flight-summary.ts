import type { BenchmarkProvider } from "../../../backend/src/domain/benchmark";
import type { FlightAttempt } from "../../../backend/src/flight/training";

const key = "kea.sky-trials.summary.v1";
export const flightProviders = [
  "deepseek",
  "groq",
  "cerebras",
  "cohere",
] as const;
export const flightChartColors: Record<BenchmarkProvider, string> = {
  deepseek: "#517ebf",
  groq: "#bf694c",
  cerebras: "#9866bf",
  cohere: "#388979",
};

interface FlightSummary {
  seed: number;
  birds: { provider: BenchmarkProvider; gates: number[] }[];
}

export function saveFlightSummary(
  seed: number,
  birds: {
    provider: BenchmarkProvider;
    attempts?: FlightAttempt[][];
  }[],
) {
  const summary: FlightSummary = {
    seed,
    birds: birds.flatMap(({ provider, attempts }) => {
      if (!attempts?.length) return [];
      const count = Math.max(...attempts.map((course) => course.length));
      if (!count) return [];
      return [
        {
          provider,
          gates: Array.from({ length: count }, (_, index) =>
            attempts.reduce(
              (sum, course) =>
                sum +
                Math.max(
                  0,
                  ...course
                    .slice(0, index + 1)
                    .map(({ trial }) => trial.cleared),
                ),
              0,
            ),
          ),
        },
      ];
    }),
  };
  if (!summary.birds.length) return;
  try {
    localStorage.setItem(key, JSON.stringify(summary));
  } catch {
    // The flight replay remains available when browser storage is disabled.
  }
}

export function flightSummarySnapshot() {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function subscribeToFlightSummary(callback: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === key || event.key === null) callback();
  }
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}

export function parseFlightSummary(
  snapshot: string | null,
): FlightSummary | null {
  if (!snapshot) return null;
  try {
    const value = JSON.parse(snapshot) as FlightSummary;
    if (
      !Number.isSafeInteger(value.seed) ||
      !Array.isArray(value.birds) ||
      value.birds.length < 1 ||
      value.birds.length > 4
    )
      return null;
    if (
      !value.birds.every(
        (bird) =>
          flightProviders.includes(bird?.provider) &&
          Array.isArray(bird.gates) &&
          bird.gates.length > 0 &&
          bird.gates.length <= 20 &&
          bird.gates.every(
            (gates) => Number.isSafeInteger(gates) && gates >= 0,
          ),
      )
    )
      return null;
    if (
      new Set(value.birds.map((bird) => bird.provider)).size !==
      value.birds.length
    )
      return null;
    return value;
  } catch {
    return null;
  }
}
