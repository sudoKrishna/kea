import type { EvaluationInput } from "../domain/evaluation.js";
import type { DeterministicCheck, EvaluatorDefinition, EvaluatorRule } from "../domain/evaluator.js";
import { listEnabledEvaluators } from "../db/database.js";

function evaluateRule(rule: EvaluatorRule, input: EvaluationInput): { passed: boolean; message: string } {
  switch (rule.type) {
    case "contains": {
      const passed = input.candidateResponse.toLocaleLowerCase().includes(rule.value.toLocaleLowerCase());
      return { passed, message: passed ? `Contains “${rule.value}”.` : `Expected “${rule.value}”.` };
    }
    case "not_contains": {
      const passed = !input.candidateResponse.toLocaleLowerCase().includes(rule.value.toLocaleLowerCase());
      return { passed, message: passed ? `Does not contain “${rule.value}”.` : `Must not contain “${rule.value}”.` };
    }
    case "max_chars": {
      const passed = input.candidateResponse.length <= rule.value;
      return { passed, message: `${input.candidateResponse.length} / ${rule.value} characters.` };
    }
    case "valid_json": {
      try {
        JSON.parse(input.candidateResponse);
        return { passed: true, message: "Response is valid JSON." };
      } catch {
        return { passed: false, message: "Response is not valid JSON." };
      }
    }
  }
}

export async function runDeterministicEvaluators(input: EvaluationInput): Promise<DeterministicCheck[]> {
  const evaluators = await listEnabledEvaluators();
  const checks: DeterministicCheck[] = [];
  for (const evaluator of evaluators) {
    for (const rule of evaluator.rules) {
      checks.push({ ...evaluateRule(rule, input), evaluatorId: evaluator.id, evaluatorName: evaluator.name, evaluatorVersion: evaluator.version, rule });
    }
  }
  return checks;
}
