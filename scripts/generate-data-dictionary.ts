import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "docs", "compliance");
mkdirSync(outDir, { recursive: true });

const schemaFiles = [
  "packages/schemas/src/helpline.ts",
  "packages/schemas/src/scenario.ts",
  "packages/schemas/src/session.ts",
  "packages/schemas/src/telemetry.ts",
];

let dict = "# DPIA Data Dictionary\n\n";
dict += "_Auto-generated from `packages/schemas` zod definitions. Do not edit by hand._\n\n";
dict += "## Schemas\n\n";

for (const f of schemaFiles) {
  const content = readFileSync(join(root, f), "utf-8");
  const exports = [...content.matchAll(/export const (\w+Schema)/g)].map((m) => m[1]);
  dict += `### ${f}\n\n`;
  for (const name of exports) {
    dict += `- \`${name}\` — strict zod schema (rejects unknown keys)\n`;
  }
  dict += "\n";
}

dict += "## Data Retention\n\n";
dict += "| Data category | Retention | After expiry |\n";
dict += "|---|---|---|\n";
dict += "| Anonymous session vectors | 24 months from `created_at` | Aggregate statistics only |\n";
dict += "| SGAIC SHA-256 hashes | 24 months | Purged (automated purge job) |\n";
dict += "| Session records | Until `expires_at` (max 240 min) | Deleted |\n\n";

dict += "## Zero-PII Guarantees\n\n";
dict += "- No `inet`/`cidr` columns in any table\n";
dict += "- No unbounded `TEXT` on student-facing tables\n";
dict += "- No cookies, no device fingerprints, no raw IPs in logs\n";
dict += "- Edge proxy consumes IPs in volatile memory for rate limiting only\n";
dict += "- Cohort k-anonymity: aggregates suppressed when k < 5\n";

writeFileSync(join(outDir, "dpia-data-dictionary.md"), dict);
console.log("Generated docs/compliance/dpia-data-dictionary.md");
