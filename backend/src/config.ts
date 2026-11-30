import "dotenv/config";
import { z } from "zod";

const optionalNumber = z.preprocess(
  (value) => (value === "" || value === undefined ? undefined : value),
  z.coerce.number().nonnegative().optional(),
);

const configSchema = z.object({
  HOST: z.string().default("0.0.0.0"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(8000),
  DATABASE_URL: z.string().default("file:../data/kea.sqlite"),
  DEEPSEEK_API_KEY: z.string().optional(),
  DEEPSEEK_MODEL: z.string().default("deepseek-flash"),
  DEEPSEEK_BASE_URL: z.string().url().default("https://api.deepseek.com"),
  DEEPSEEK_INPUT_USD_PER_MILLION: optionalNumber,
  DEEPSEEK_OUTPUT_USD_PER_MILLION: optionalNumber,
  WEB_ORIGIN: z.string().default("http://localhost:3000"),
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
  webOrigin: parsed.data.WEB_ORIGIN,
};
