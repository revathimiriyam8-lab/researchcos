import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("package.json has required metadata and scripts", () => {
  const pkgPath = path.join(root, "package.json");
  assert.ok(fs.existsSync(pkgPath), "package.json must exist");
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  assert.ok(typeof pkg.name === "string" && pkg.name.length > 0);
  assert.ok(pkg.scripts && typeof pkg.scripts.build === "string");
  assert.ok(pkg.scripts && typeof pkg.scripts.lint === "string");
  assert.ok(pkg.scripts && typeof pkg.scripts.test === "string");
});
