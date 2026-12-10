#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { KeaClient } from "@kea/sdk";

const [group, action, ...args] = process.argv.slice(2);
const client = new KeaClient();
const flags = {};
for (let index = 0; index < args.length; index += 1) {
  if (!args[index].startsWith("--")) continue;
  flags[args[index].slice(2)] = args[index + 1];
  index += 1;
}

async function input() {
  if (flags.file) return JSON.parse(await readFile(flags.file, "utf8"));
  if (flags.data) return JSON.parse(flags.data);
  throw new Error("Provide --file <json-file> or --data '<json>'");
}

try {
  let result;
  if (group === "evaluate") result = await client.createEvaluation(await input());
  else if (group === "regression") result = await client.createRegression(await input());
  else if (group === "traffic" && action === "send") result = await client.ingestTraffic((await input()).events);
  else if (group === "golden-cases" && action === "list") result = await client.listGoldenCases();
  else if (group === "evaluators" && action === "list") result = await client.listEvaluators();
  else if (group === "evaluators" && action === "proposals") result = await client.listEvaluatorProposals();
  else if (group === "evaluators" && action === "review") result = await client.reviewEvaluatorProposal(flags.id, await input());
  else if (group === "evaluators" && action === "suggest") result = await client.suggestEvaluator(flags["golden-case"]);
  else if (group === "evaluators" && action === "create") result = await client.createEvaluator(await input());
  else if (group === "reviews" && action === "calibration") result = await client.getCalibration();
  else if (group === "reviews" && action === "submit") result = await client.submitHumanReview(flags.evaluation, await input());
  else if (group === "dataset" && action === "candidates") result = await client.listDatasetCandidates({ status: flags.status || "pending" });
  else if (group === "dataset" && action === "review") result = await client.reviewDatasetCandidate(flags.id, await input());
  else if (group === "autopilot" && action === "run") result = await client.runAutopilot();
  else if (group === "autopilot" && action === "policy") result = await client.saveAutopilotPolicy(await input());
  else if (group === "mcp") {
    const { spawn } = await import("node:child_process");
    const server = spawn(process.execPath, [new URL("../../mcp-server/src/server.js", import.meta.url).pathname], { stdio: "inherit", env: process.env });
    server.on("exit", (code) => process.exit(code ?? 0));
  } else {
    console.error("Usage: kea evaluate|regression --file input.json | traffic send --file batch.json | golden-cases list | evaluators list|suggest|create | reviews calibration | autopilot run|policy --file policy.json | mcp");
    process.exitCode = 2;
    process.exit();
  }
  if (result !== undefined) console.log(JSON.stringify(result, null, 2));
  if (group === "regression" && result?.status && result.status !== "passed") process.exitCode = 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
