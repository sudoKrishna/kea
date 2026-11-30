import "dotenv/config";
import { z } from "zod";

const optionalNumber = z.preprocess(
  (value) => (value === "" || value === undefined ? undefined : value),
  z.coerce.number().nonnegative().optional(),
);

const configSchema = z.object({
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(8000),
  DATABASE_PATH: z.string().default("./data/kea.sqlite"),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default("gpt-4o"),
  OPENAI_BASE_URL: z.string().url().optional().or(z.literal("")),
  OPENAI_INPUT_USD_PER_MILLION: optionalNumber,
  OPENAI_OUTPUT_USD_PER_MILLION: optionalNumber,
  WEB_ORIGIN: z.string().default("http://localhost:3000"),
});

const parsed = configSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error("Invalid environment configuration: " + z.prettifyError(parsed.error));
}

export const config = {
  host: parsed.data.HOST,
  port: parsed.data.PORT,
  databasePath: parsed.data.DATABASE_PATH,
  openAiApiKey: parsed.data.OPENAI_API_KEY,
  openAiModel: parsed.data.OPENAI_MODEL,
  openAiBaseUrl: parsed.data.OPENAI_BASE_URL || undefined,
  openAiInputUsdPerMillion: parsed.data.OPENAI_INPUT_USD_PER_MILLION,
  openAiOutputUsdPerMillion: parsed.data.OPENAI_OUTPUT_USD_PER_MILLION,
  webOrigin: parsed.data.WEB_ORIGIN,
};
