// Public database API. Feature queries live in their own files so each one stays small.
export {
  completeEvaluationRun,
  createEvaluationRun,
  failEvaluationRun,
  getEvaluationById,
  listEvaluations,
} from "./evaluations.js";
export {
  createGoldenCase,
  updateGoldenCase,
  deleteGoldenCase,
  getGoldenCaseById,
  listGoldenCases,
} from "./golden-cases.js";
export {
  createEvaluator,
  deleteEvaluator,
  listEnabledEvaluators,
  listEvaluatorProposals,
  listEvaluators,
  setEvaluatorEnabled,
  reviewEvaluatorProposal,
  updateEvaluator,
} from "./evaluators.js";
export { getReviewCalibration, saveHumanReview } from "./human-reviews.js";
export { deleteAutopilotPolicy, listAutopilotPolicies, runAutopilotMaintenance, saveAutopilotPolicy } from "./autopilot.js";
export {
  ingestTrafficEvents,
  listDatasetCandidates,
  reviewDatasetCandidate,
} from "./traffic-datasets.js";
export {
  createRegressionRun,
  getRegressionRunById,
  listRegressionRuns,
} from "./regressions.js";
export { disconnectDatabase } from "./client.js";
export { checkApiKey, rotateApiKeys } from "./api-keys.js";
export type { ApiKeyCheck, ApiKeyKind } from "./api-keys.js";
