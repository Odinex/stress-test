import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { ScenarioGraphSchema } from "../packages/schemas/src/index.js";

const raw = JSON.parse(readFileSync("apps/student-pwa/public/scenarios/bg/house-party.v1.json", "utf-8"));
const graph = ScenarioGraphSchema.parse(raw);

let md = `# ${graph.title} (${graph.id} ${graph.version})\n\n`;
md += `Език: ${graph.language} | Възли: ${graph.nodes.length}\n\n---\n\n`;
for (const node of graph.nodes) {
  md += `## [${node.kind}] ${node.title}\n\n${node.body}\n\n`;
  if (node.contentWarning) md += `> ⚠️ ${node.contentWarning}\n\n`;
  for (const c of node.choices ?? []) {
    md += `- **${c.fiveRTag.toUpperCase()}**: ${c.label}${c.legalNoForwardWarning ? " ⚖️ (правно предупреждение)" : ""}\n`;
  }
  md += "\n";
}
mkdirSync("docs/scenarios", { recursive: true });
writeFileSync("docs/scenarios/house-party.review.md", md);
console.log("Exported docs/scenarios/house-party.review.md for clinical review");
