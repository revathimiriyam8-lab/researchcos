import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("tsconfig.json is valid JSONC", () => {
  const tsPath = path.join(root, "tsconfig.json");
  assert.ok(fs.existsSync(tsPath), "tsconfig.json must exist");
  const raw = fs.readFileSync(tsPath, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  const parsed = JSON.parse(raw);
  assert.equal(typeof parsed, "object");
  assert.ok(parsed.compilerOptions, "compilerOptions must be defined");
});
