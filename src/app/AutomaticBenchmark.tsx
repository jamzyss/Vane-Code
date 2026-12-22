import { useEffect, useRef, useState } from "react";
import cases from "../lib/automatic-benchmarks.json";
import { gradeBenchmark } from "../lib/benchmarkGrading";
import type { AutomaticResult } from "../lib/benchmarkGrading";
import { createChat, isNative, renameChat, sendMessage, stopGeneration } from "../lib/bridge";
import type { ModelOption, RankingDocument, RankingEntry, TaskType } from "../lib/types";

export function AutomaticBenchmark({ ranking, disabled, onApply }: {
  ranking: RankingDocument | null;
  disabled: boolean;
  onApply: (entries: RankingEntry[]) => void;
}) {
  const models = [...new Map((ranking?.entries ?? []).map((entry) => [
    JSON.stringify([entry.provider_id, entry.model_id]),
    { providerId: entry.provider_id, modelId: entry.model_id, score: entry.score } satisfies ModelOption,
  ])).entries()];
  const [key, setKey] = useState("");
  const [results, setResults] = useState<AutomaticResult[]>([]);
  const [running, setRunning] = useState(false);
  const [applied, setApplied] = useState(false);
  const stop = useRef(false);
  const currentChat = useRef<string | null>(null);
  useEffect(() => () => {
    stop.current = true;
    if (currentChat.current) void stopGeneration(currentChat.current).catch(() => {});
  }, []);
  const model = models.find(([id]) => id === key)?.[1];
  const halt = async () => {
    stop.current = true;
    if (currentChat.current) {
      try { await stopGeneration(currentChat.current); } catch { /* finish current request */ }
    }
  };
  const run = async () => {
    if (!model || running) return;
    stop.current = false; setRunning(true); setApplied(false); setResults([]);
    try {
      for (const test of cases) {
        if (stop.current) break;
        const task = test.task_type as TaskType;
        let response = "";
        try {
          const chat = await createChat();
          currentChat.current = chat.id;
          await renameChat(chat.id, `Test modelu · ${model.modelId} · ${task}`.slice(0, 100));
          if (stop.current) break;
          await sendMessage(chat.id, test.prompt, (delta) => { response += delta.delta; }, model, undefined, [], false);
          if (!stop.current) setResults((items) => [...items, { task, response, score: gradeBenchmark(response, test.expected) }]);
        } catch (error) {
          if (!stop.current) setResults((items) => [...items, { task, response, score: 0, error: String(error) }]);
        } finally { currentChat.current = null; }
      }
    } finally { setRunning(false); }
  };
  const apply = () => {
    if (!model) return;
    const now = new Date().toISOString();
    onApply(results.filter((result) => !result.error).map((result) => ({
      task_type: result.task, provider_id: model.providerId, model_id: model.modelId,
      score: result.score, sample_count: 1, updated_at: now, source_label: "Test lokalny · wynik automatyczny",
    })));
    setApplied(true);
  };
  return <div className="memory-editor">
    <b>Automatyczny zestaw testów</b>
    <small>Siedem krótkich zadań sprawdza zgodność odpowiedzi JSON z oczekiwanymi wartościami. Każde zadanie tworzy rozmowę i wysyła żądanie do wybranego modelu. Dostawca może naliczyć koszt.</small>
    <select className="text-input" value={key} disabled={running} onChange={(event) => {
      setKey(event.target.value); setResults([]); setApplied(false);
    }}>
      <option value="">Wybierz model</option>
      {models.map(([id, item]) => <option key={id} value={id}>{item.providerId} · {item.modelId}</option>)}
    </select>
    {running ? <button className="secondary-cta" onClick={() => void halt()}>Zatrzymaj zestaw</button> :
      <button className="secondary-cta" disabled={disabled || !model || !isNative} onClick={() => void run()}>Uruchom 7 testów</button>}
    {results.map((result) => <details key={result.task}>
      <summary>{result.task} · {result.error ? "Błąd" : `${Math.round(result.score * 100)}%`}</summary>
      <pre className="mcp-json">{result.error || result.response}</pre>
    </details>)}
    <button className="secondary-cta" disabled={disabled || running || applied || !results.some((item) => !item.error)}
      onClick={apply}>{applied ? "Dodano do edycji" : "Przenieś wyniki do rankingu"}</button>
  </div>;
}
