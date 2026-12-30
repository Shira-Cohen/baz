import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const tokens = (css: string) =>
  new Map([...css.matchAll(/^\s*(--[\w-]+):\s*([^;]+);/gm)].map((m) => [m[1]!, m[2]!]));

test("brand/tokens.css, which other sites copy, matches the live stylesheet", () => {
  const live = tokens(read("public/styles.css"));
  const shared = tokens(read("brand/tokens.css"));
  assert.ok(shared.size > 0, "no tokens found");
  for (const [name, value] of shared) assert.equal(live.get(name), value, name);
});

test("every public file the brand guide names exists", () => {
  const files = [...read("brand/README.md").matchAll(/`(public\/[^`*]+\.\w+)`/g)].map((m) => m[1]!);
  assert.ok(files.length > 0, "no files named");
  for (const file of files) assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), file);
});
