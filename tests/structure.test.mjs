import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("core project directories and documentation exist", () => {
  assert.ok(fs.existsSync(path.join(root, "src")), "src directory must exist");
  assert.ok(fs.existsSync(path.join(root, "README.md")), "README.md must exist");
  assert.ok(fs.existsSync(path.join(root, "index.html")), "index.html must exist");
});
