import { useState } from "react";
import tests from "../lib/model-benchmarks.json";
import type { ModelOption, RankingDocument, RankingEntry, TaskType } from "../lib/types";

type Draft = { task: TaskType; modelKey: string; checked: boolean[] };
const storageKey = "smartrouter.benchmark-draft.v1";
const initial: Draft = { task: "coding", modelKey: "", checked: [] };
function readDraft(): Draft {
  try {
    const value = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as Draft | null;
    return value && tests.some((test) => test.task_type === value.task) && Array.isArray(value.checked) ? value : initial;
  } catch { return initial; }
}
const keyFor = (entry: RankingEntry) => JSON.stringify([entry.provider_id, entry.model_id]);

export function LocalBenchmark({ ranking, disabled, onRun, onApply }: {
  ranking: RankingDocument | null;
  disabled: boolean;
  onRun: (prompt: string, model: ModelOption) => void;
  onApply: (entry: RankingEntry) => void;
}) {
  const [draft, setDraft] = useState<Draft>(readDraft);
  const [applied, setApplied] = useState(false);
  const update = (next: Draft) => {
    setDraft(next); setApplied(false);
    try { sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* session storage may be unavailable */ }
  };
  const test = tests.find((item) => item.task_type === draft.task) ?? tests[0];
  const models = (ranking?.entries ?? []).filter((entry) => entry.task_type === draft.task);
  const entry = models.find((item) => keyFor(item) === draft.modelKey);
  const checked = test.criteria.map((_, index) => draft.checked[index] === true);
  const apply = () => {
    if (!entry) return;
    onApply({ ...entry, score: checked.filter(Boolean).length / test.criteria.length,
      sample_count: 1, updated_at: new Date().toISOString(), source_url: undefined, source_label: "Test lokalny · ocena ręczna" });
    setApplied(true);
  };
  return <div className="memory-editor">
    <b>Własne testy modeli</b>
    <small>Uruchom stałe zadanie wybranym modelem. Po odpowiedzi zaznacz spełnione kryteria. Wynik zastąpi ocenę tego modelu w kategorii po zapisaniu rankingu.</small>
    <label className="field-label">Kategoria</label>
    <select className="text-input" value={draft.task} onChange={(event) => update({ task: event.target.value as TaskType, modelKey: "", checked: [] })}>
      {tests.map((item) => <option key={item.task_type} value={item.task_type}>{({ coding: "Kod", design: "Design", image: "Grafika", reasoning: "Rozumowanie", research: "Research", writing: "Pisanie", other: "Inne" } as Record<string, string>)[item.task_type]}</option>)}
    </select>
    <label className="field-label">Model</label>
    <select className="text-input" value={entry ? draft.modelKey : ""} onChange={(event) => update({ ...draft, modelKey: event.target.value, checked: [] })}>
      <option value="">Wybierz model</option>
      {models.map((item) => <option key={keyFor(item)} value={keyFor(item)}>{item.provider_id} · {item.model_id}</option>)}
    </select>
    <p>{test.prompt}</p>
    <button className="secondary-cta" disabled={disabled || !entry} onClick={() => entry && onRun(test.prompt, {
      providerId: entry.provider_id, modelId: entry.model_id, score: entry.score,
    })}>Otwórz zadanie w nowym czacie</button>
    {test.criteria.map((criterion, index) => <label key={criterion}>
      <input type="checkbox" checked={checked[index]} onChange={(event) => {
        const next = [...checked]; next[index] = event.target.checked; update({ ...draft, checked: next });
      }} /> {criterion}
    </label>)}
    <small>Ocena {checked.filter(Boolean).length} / {test.criteria.length}</small>
    <button className="secondary-cta" disabled={disabled || !entry} onClick={apply}>{applied ? "Dodano do edycji" : "Przenieś ocenę do rankingu"}</button>
  </div>;
}
