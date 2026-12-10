import "dotenv/config";
import { z } from "zod";
import { judgeProviderSchema } from "./domain/evaluation.js";

const optionalNumber = z.preprocess(
  (value) => (value === "" || value === undefined ? undefined : value),
  z.coerce.number().nonnegative().optional(),
);

const configSchema = z.object({
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(8000),
  DATABASE_URL: z.url({ protocol: /^postgres(?:ql)?$/ }),
  DEEPSEEK_API_KEY: z.string().optional(),
  DEEPSEEK_MODEL: z.string().default("deepseek-flash"),
  DEEPSEEK_BASE_URL: z.string().url().default("https://api.deepseek.com"),
  DEEPSEEK_INPUT_USD_PER_MILLION: optionalNumber,
  DEEPSEEK_OUTPUT_USD_PER_MILLION: optionalNumber,
  JUDGE_PROVIDER: judgeProviderSchema.default("deepseek"),
  GROQ_API_KEY: z.string().optional(),
  GROQ_MODEL: z.string().default("openai/gpt-oss-120b"),
  GROQ_INPUT_USD_PER_MILLION: optionalNumber,
  GROQ_OUTPUT_USD_PER_MILLION: optionalNumber,
  CEREBRAS_API_KEY: z.string().optional(),
  CEREBRAS_MODEL: z.string().default("qwen-3.8-27b"),
  CEREBRAS_INPUT_USD_PER_MILLION: optionalNumber,
  CEREBRAS_OUTPUT_USD_PER_MILLION: optionalNumber,
  COHERE_API_KEY: z.string().optional(),
  COHERE_MODEL: z.string().default("command-a-plus-05-2026"),
  COHERE_INPUT_USD_PER_MILLION: optionalNumber,
  COHERE_OUTPUT_USD_PER_MILLION: optionalNumber,
  WEB_ORIGIN: z.string().default("http://localhost:3000"),
  TRAFFIC_INGEST_API_KEY: z.string().min(16).optional(),
  DATASET_REVIEW_API_KEY: z.string().min(16).optional(),
});

const parsed = configSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error("Invalid environment configuration: " + z.prettifyError(parsed.error));
}

export const config = {
  host: parsed.data.HOST,
  port: parsed.data.PORT,
  databaseUrl: parsed.data.DATABASE_URL,
  deepSeekApiKey: parsed.data.DEEPSEEK_API_KEY,
  deepSeekModel: parsed.data.DEEPSEEK_MODEL,
  deepSeekBaseUrl: parsed.data.DEEPSEEK_BASE_URL,
  deepSeekInputUsdPerMillion: parsed.data.DEEPSEEK_INPUT_USD_PER_MILLION,
  deepSeekOutputUsdPerMillion: parsed.data.DEEPSEEK_OUTPUT_USD_PER_MILLION,
  judgeProvider: parsed.data.JUDGE_PROVIDER,
  groqApiKey: parsed.data.GROQ_API_KEY,
  groqModel: parsed.data.GROQ_MODEL,
  groqInputUsdPerMillion: parsed.data.GROQ_INPUT_USD_PER_MILLION,
  groqOutputUsdPerMillion: parsed.data.GROQ_OUTPUT_USD_PER_MILLION,
  cerebrasApiKey: parsed.data.CEREBRAS_API_KEY,
  cerebrasModel: parsed.data.CEREBRAS_MODEL,
  cerebrasInputUsdPerMillion: parsed.data.CEREBRAS_INPUT_USD_PER_MILLION,
  cerebrasOutputUsdPerMillion: parsed.data.CEREBRAS_OUTPUT_USD_PER_MILLION,
  cohereApiKey: parsed.data.COHERE_API_KEY,
  cohereModel: parsed.data.COHERE_MODEL,
  cohereInputUsdPerMillion: parsed.data.COHERE_INPUT_USD_PER_MILLION,
  cohereOutputUsdPerMillion: parsed.data.COHERE_OUTPUT_USD_PER_MILLION,
  webOrigin: parsed.data.WEB_ORIGIN,
  trafficIngestApiKey: parsed.data.TRAFFIC_INGEST_API_KEY,
  datasetReviewApiKey: parsed.data.DATASET_REVIEW_API_KEY,
};
