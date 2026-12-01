import { z } from "zod";

const numeric = (schema: z.ZodNumber) =>
  z.preprocess((value) => {
    if (
      typeof value === "string" &&
      /^-?(?:\d+\.?\d*|\.\d+)$/.test(value.trim())
    ) {
      return Number(value);
    }
    return value;
  }, schema);

const controller = z.object({
  lookAhead: numeric(z.number().min(35).max(240)),
  aimOffset: numeric(z.number().min(-38).max(38)),
  velocityLead: numeric(z.number().min(0).max(0.32)),
  deadband: numeric(z.number().min(0).max(40)),
  cooldown: numeric(z.number().int().min(5).max(30)),
});

function summarize(value: unknown, limit: number) {
  if (typeof value !== "string") return "";
  const text = value.trim();
  return text.length > limit ? `${text.slice(0, limit - 1).trimEnd()}…` : text;
}

export function parseFlightStrategy(payload: unknown) {
  const object = z.record(z.string(), z.unknown()).parse(payload);
  const policy = controller.parse(object.policy ?? object);
  const strategy = summarize(object.strategy ?? object.explanation, 380);
  return {
    policy,
    strategy:
      strategy || "The model supplied flight settings without an explanation.",
  };
}

const judgeNotes = z.object({ reviews: z.array(z.unknown()).max(4) });
const note = z.object({
  id: z.union([z.string(), z.number()]),
  explanation: z.string().trim().min(1),
});

export function parseFlightReviews(payload: unknown) {
  return judgeNotes.parse(payload).reviews.flatMap((entry) => {
    const parsed = note.safeParse(entry);
    return parsed.success
      ? [
          {
            id: String(parsed.data.id),
            explanation: summarize(parsed.data.explanation, 450),
          },
        ]
      : [];
  });
}
