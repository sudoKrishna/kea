import { config } from "../config.js";
import { createChatCompletionJudge } from "./chat-completion-judge.js";

export function createJudges() {
  return {
    deepseek: createChatCompletionJudge({
      provider: "deepseek",
      model: config.deepSeekModel,
      apiKey: config.deepSeekApiKey,
      apiKeyName: "DEEPSEEK_API_KEY",
      baseURL: config.deepSeekBaseUrl,
      inputUsdPerMillion: config.deepSeekInputUsdPerMillion,
      outputUsdPerMillion: config.deepSeekOutputUsdPerMillion,
    }),
    groq: createChatCompletionJudge({
      provider: "groq",
      model: config.groqModel,
      apiKey: config.groqApiKey,
      apiKeyName: "GROQ_API_KEY",
      baseURL: "https://api.groq.com/openai/v1",
      inputUsdPerMillion: config.groqInputUsdPerMillion,
      outputUsdPerMillion: config.groqOutputUsdPerMillion,
    }),
    cerebras: createChatCompletionJudge({
      provider: "cerebras",
      model: config.cerebrasModel,
      apiKey: config.cerebrasApiKey,
      apiKeyName: "CEREBRAS_API_KEY",
      baseURL: "https://api.cerebras.ai/v1",
      inputUsdPerMillion: config.cerebrasInputUsdPerMillion,
      outputUsdPerMillion: config.cerebrasOutputUsdPerMillion,
      completionOptions: config.cerebrasModel === "qwen-3.8-27b"
        ? { temperature: 0.2, reasoning_effort: "medium", max_completion_tokens: 4096 }
        : undefined,
    }),
    cohere: createChatCompletionJudge({
      provider: "cohere",
      model: config.cohereModel,
      apiKey: config.cohereApiKey,
      apiKeyName: "COHERE_API_KEY",
      baseURL: "https://api.cohere.ai/compatibility/v1",
      inputUsdPerMillion: config.cohereInputUsdPerMillion,
      outputUsdPerMillion: config.cohereOutputUsdPerMillion,
    }),
  };
}
