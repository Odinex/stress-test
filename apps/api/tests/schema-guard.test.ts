import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const rawSql = readFileSync(join(here, "..", "db", "001_init.sql"), "utf-8");
const sql = rawSql.split("\n").filter((l) => !l.trim().startsWith("--")).join("\n");

describe("Postgres schema Zero-PII guard", () => {
  it("contains no inet or cidr column types", () => {
    expect(sql.toLowerCase()).not.toMatch(/\b(inet|cidr)\b/);
  });

  it("uses bounded types, not unbounded TEXT, on student tables", () => {
    const textCols = sql.match(/\bTEXT\b/gi) ?? [];
    expect(textCols.length).toBe(0);
  });

  it("uses CHAR(64) for hashes and UUID for tokens", () => {
    expect(sql).toContain("CHAR(64)");
    expect(sql).toContain("participant_token         UUID");
  });

  it("has expires_at on all row-level tables (24-month retention)", () => {
    const tableBlocks = sql.split(/CREATE TABLE/i).slice(1);
    expect(tableBlocks.length).toBeGreaterThanOrEqual(2);
    for (const block of tableBlocks) {
      expect(block).toContain("expires_at");
    }
  });
});
