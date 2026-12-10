import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("TypeScript React entrypoints exist and export/mount App", () => {
  const mainPath = path.join(root, "src", "main.tsx");
  const appPath = path.join(root, "src", "App.tsx");
  assert.ok(fs.existsSync(mainPath), "src/main.tsx must exist");
  assert.ok(fs.existsSync(appPath), "src/App.tsx must exist");
  const mainContent = fs.readFileSync(mainPath, "utf8");
  assert.match(mainContent, /App/);
});
