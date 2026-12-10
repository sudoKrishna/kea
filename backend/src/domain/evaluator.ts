import { z } from "zod";

export const evaluatorRuleSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("contains"), value: z.string().min(1).max(500) }),
  z.object({ type: z.literal("not_contains"), value: z.string().min(1).max(500) }),
  z.object({ type: z.literal("max_chars"), value: z.number().int().min(1).max(50_000) }),
  z.object({ type: z.literal("valid_json") }),
]);

export const evaluatorSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(1000),
  rules: z.array(evaluatorRuleSchema).min(1).max(30),
});

export type EvaluatorRule = z.infer<typeof evaluatorRuleSchema>;
export type EvaluatorDefinition = z.infer<typeof evaluatorSchema> & {
  id: string;
  version: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};
export type DeterministicCheck = {
  evaluatorId: string;
  evaluatorName: string;
  evaluatorVersion: number;
  rule: EvaluatorRule;
  passed: boolean;
  message: string;
};

export function suggestEvaluator(prompt: string, referenceAnswer: string) {
  const rules: EvaluatorRule[] = [{ type: "max_chars", value: 50_000 }];
  if (/\b(json|json object|json array)\b/i.test(prompt)) rules.push({ type: "valid_json" });
  const phrase = referenceAnswer.trim().split(/[.!?\n]/).map((part) => part.trim()).find((part) => part.length >= 8 && part.length <= 100);
  if (phrase) rules.push({ type: "contains", value: phrase });
  return { name: "Suggested response checks", description: "Drafted from a human-approved golden example. Review rules before publishing.", rules };
}
