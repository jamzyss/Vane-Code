import type { TaskType } from "./types";

export function gradeBenchmark(response: string, expected: Record<string, unknown>): number {
  const cleaned = response.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    const actual: unknown = JSON.parse(cleaned);
    if (!actual || typeof actual !== "object" || Array.isArray(actual)) return 0;
    const record = actual as Record<string, unknown>;
    const keys = Object.keys(expected);
    if (!keys.length) return 0;
    return keys.filter((key) => JSON.stringify(record[key]) === JSON.stringify(expected[key])).length / keys.length;
  } catch { return 0; }
}

export interface AutomaticResult {
  task: TaskType;
  score: number;
  response: string;
  error?: string;
}
