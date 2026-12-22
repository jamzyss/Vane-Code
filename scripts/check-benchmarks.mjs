import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/benchmarkGrading.ts", import.meta.url), "utf8");
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { gradeBenchmark } = await import("data:text/javascript;base64," + Buffer.from(javascript).toString("base64"));
const cases = JSON.parse((await readFile(new URL("../src/lib/automatic-benchmarks.json", import.meta.url), "utf8")).replace(/^\uFEFF/, ""));
assert.equal(new Set(cases.map((test) => test.task_type)).size, 7);
for (const test of cases) {
  const answer = JSON.stringify(test.expected);
  assert.equal(gradeBenchmark(answer, test.expected), 1);
  assert.equal(gradeBenchmark("```json\n" + answer + "\n```", test.expected), 1);
  assert.equal(gradeBenchmark("niepoprawny JSON", test.expected), 0);
}
assert.equal(gradeBenchmark('{"a":1,"b":0}', { a: 1, b: 2 }), 0.5);
console.log("Testy oceny siedmiu kategorii przeszły.");
