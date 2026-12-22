import { useState } from "react";
import snapshot from "../../src-tauri/resources/benchmarks/swe-bench.snapshot.json";
import type { RankingEntry, TaskType } from "../lib/types";

const tasks = new Set<TaskType>(["coding", "design", "image", "reasoning", "research", "writing", "other"]);
const providers = new Set(["ollama", "openai", "anthropic", "google", "xai"]);

function parseEntries(value: unknown): RankingEntry[] {
  const document = value as { schema_version?: number; entries?: RankingEntry[] };
  if (!document || document.schema_version !== 1 || !Array.isArray(document.entries) || !document.entries.length) {
    throw new Error("Nieprawidłowy dokument benchmarku.");
  }
  for (const entry of document.entries) {
    if (!entry || !tasks.has(entry.task_type) || !providers.has(entry.provider_id) ||
      typeof entry.model_id !== "string" || !entry.model_id.trim() ||
      !Number.isFinite(entry.score) || entry.score < 0 || entry.score > 1 ||
      !Number.isSafeInteger(entry.sample_count) || entry.sample_count < 1 ||
      typeof entry.updated_at !== "string" || typeof entry.source_url !== "string" ||
      !entry.source_url.startsWith("https://") || typeof entry.source_label !== "string") {
      throw new Error("Nieprawidłowy wpis benchmarku.");
    }
  }
  return document.entries;
}

export function BenchmarkImport({ onImport }: { onImport: (entries: RankingEntry[]) => void }) {
  const [entries, setEntries] = useState<RankingEntry[]>([]);
  const [notice, setNotice] = useState("");
  const load = (value: unknown) => {
    try { setEntries(parseEntries(value)); setNotice(""); }
    catch (error) { setEntries([]); setNotice(error instanceof Error ? error.message : "Błąd importu."); }
  };
  return <div className="memory-editor">
    <b>Benchmarki publiczne</b>
    <small>Sprawdź źródło i wyniki przed dodaniem ich do rankingu.</small>
    <button className="secondary-cta" onClick={() => load(snapshot)}>Pokaż zestaw SWE-bench</button>
    <input type="file" accept=".json,application/json" onChange={async (event) => {
      const file = event.target.files?.[0];
      if (!file) return;
      try { load(JSON.parse(await file.text())); }
      catch { setNotice("Nie udało się odczytać JSON."); setEntries([]); }
      event.target.value = "";
    }} />
    {entries.map((entry, index) => <div className="note-card" key={index}><div>
      <b>{entry.model_id} · {entry.task_type} · {entry.score.toFixed(3)}</b>
      <small>{entry.source_label} · {entry.sample_count} prób</small>
      <small>{entry.source_url}</small>
    </div></div>)}
    {entries.length > 0 && <button className="secondary-cta" onClick={() => {
      onImport(entries); setEntries([]); setNotice("Dodano do edycji rankingu. Zapisz zmiany, aby je zastosować.");
    }}>Zastosuj do edycji rankingu</button>}
    <small>{notice}</small>
  </div>;
}
