import { readFileSync } from "node:fs";
import { ScenarioGraphSchema } from "../packages/schemas/src/index.js";
import { validateScenarioGraph } from "../packages/engine/src/index.js";

const raw = JSON.parse(readFileSync("apps/student-pwa/public/scenarios/bg/house-party.v1.json", "utf-8"));
const parsed = ScenarioGraphSchema.safeParse(raw);
if (!parsed.success) {
  console.log("SCHEMA ERRORS:", JSON.stringify(parsed.error.issues, null, 2));
  process.exit(1);
}
console.log("schema: valid");
const v = validateScenarioGraph(parsed.data);
console.log("graph valid:", v.valid);
if (!v.valid) console.log(v.errors);
const decisions = parsed.data.nodes.filter((n) => n.kind === "decision");
console.log("decision nodes:", decisions.length, "| total nodes:", parsed.data.nodes.length);
const recordChoices = parsed.data.nodes.flatMap((n) => n.choices ?? []).filter((c) => c.fiveRTag === "record");
console.log("record choices with legal warning:", recordChoices.every((c) => c.legalNoForwardWarning === true));
