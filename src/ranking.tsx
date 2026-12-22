import vaneIcon from "./assets/vane-icon.png";
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import type { RankingDocument, TaskType } from "./lib/types";
import "./styles.css";

const labels: Record<TaskType, string> = {
  coding: "Kod", design: "Design", image: "Grafika", reasoning: "Rozumowanie",
  research: "Research", writing: "Pisanie", other: "Inne",
};

function currentTask(): TaskType {
  const value = new URLSearchParams(window.location.search).get("task");
  return value && Object.hasOwn(labels, value) ? value as TaskType : "coding";
}

function RankingPage() {
  const [task, setTask] = useState<TaskType>(currentTask);
  const [query, setQuery] = useState("");
  const [ranking, setRanking] = useState<RankingDocument | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(new URL("ranking-data.json", window.location.href), { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Nie udało się pobrać rankingu.");
        return response.json() as Promise<RankingDocument>;
      })
      .then((data) => {
        if (data.schema_version !== 1 || !Array.isArray(data.entries) ||
          data.entries.some((entry) => !entry || !Object.hasOwn(labels, entry.task_type) ||
            typeof entry.model_id !== "string" || typeof entry.provider_id !== "string" ||
            !Number.isFinite(entry.score) || entry.score < 0 || entry.score > 1) ||
          typeof data.updated_at !== "string" || typeof data.source !== "string") {
          throw new Error("Nieprawidłowy format rankingu.");
        }
        setRanking(data);
      })
      .catch((cause: Error) => { if (!controller.signal.aborted) setError(cause.message); });
    return () => controller.abort();
  }, []);
  useEffect(() => {
    const sync = () => setTask(currentTask());
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);
  const selectTask = (next: TaskType) => {
    const url = new URL(window.location.href);
    url.searchParams.set("task", next);
    window.history.pushState(null, "", url);
    setTask(next);
  };
  const entries = (ranking?.entries ?? []).filter((entry) => entry.task_type === task)
    .sort((a, b) => b.score - a.score || a.model_id.localeCompare(b.model_id));
  const term = query.trim().toLocaleLowerCase("pl");
  const visible = entries.map((entry, index) => ({ entry, position: index + 1 }))
    .filter(({ entry }) => (entry.model_id + " " + entry.provider_id).toLocaleLowerCase("pl").includes(term));
  return <main className="ranking-page">
    <header><div className="brand-mark vane-brand"><img src={vaneIcon} alt="" /></div><span className="brand-name">Vane <span>Code</span></span></header>
    <section>
      <span className="eyebrow">VANE CODE / DANE</span>
      <h1>Ranking modeli</h1>
      <p>Porównaj wyniki modeli według typu zadania. Wybierz kategorię, aby udostępnić jej adres.</p>
      <div className="ranking-tabs" aria-label="Kategorie zadań">
        {(Object.entries(labels) as [TaskType, string][]).map(([id, label]) =>
          <button key={id} aria-pressed={task === id} className={task === id ? "active" : ""} onClick={() => selectTask(id)}>{label}</button>)}
      </div>
      <input className="text-input ranking-search" aria-label="Szukaj modelu lub dostawcy" placeholder="Szukaj modelu lub dostawcy" value={query} onChange={(event) => setQuery(event.target.value)} />
      {error ? <p role="alert">{error}</p> : !ranking ? <p>Ładowanie rankingu…</p> : <>
        {ranking.source === "bundled-initial" && <p>To dane początkowe. Wyniki wymagają potwierdzenia pomiarami.</p>}
        <div className="ranking-table">
          <div className="ranking-row ranking-head"><span>Pozycja</span><span>Model</span><span>Wynik</span></div>
          {visible.map(({ entry, position }) => <div className="ranking-row" key={`${entry.provider_id}:${entry.model_id}`}>
            <span>{String(position).padStart(2, "0")}</span>
            <span><b>{entry.model_id}</b><small>{entry.provider_id} · {entry.sample_count ?? 0} prób
              {entry.source_label && <> · {entry.source_url?.startsWith("https://") ? <a href={entry.source_url}>{entry.source_label}</a> : entry.source_label}</>}</small></span>
            <span className="ranking-score"><i style={{ width: `${entry.score * 100}%` }} />{entry.score.toFixed(2)}</span>
          </div>)}
        </div>
        {!visible.length && <p>{term ? "Brak wyników wyszukiwania." : "Brak modeli w tej kategorii."}</p>}
        <footer>Źródło {ranking.source} · Aktualizacja {ranking.updated_at.slice(0, 10)}</footer>
      </>}
    </section>
  </main>;
}

createRoot(document.getElementById("root")!).render(<RankingPage />);
