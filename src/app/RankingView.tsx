import { useEffect, useState } from "react";
import { Copy, Gauge, Plus, X } from "lucide-react";
import { exportPublicRanking, exportVoteAggregates, getRanking, listBudgets, registerLocalModels, registerProviderModels, saveBudget, saveRanking } from "../lib/bridge";
import type { ModelBudget, ModelOption, RankingDocument, TaskType } from "../lib/types";
import type { RankingEntry } from "../lib/types";
import { AutomaticBenchmark } from "./AutomaticBenchmark";
import { LocalBenchmark } from "./LocalBenchmark";
import { BenchmarkImport } from "./BenchmarkImport";

const tasks: [TaskType, string][] = [
  ["coding", "Kod"], ["design", "Design"], ["image", "Grafika"], ["reasoning", "Rozumowanie"],
  ["research", "Research"], ["writing", "Pisanie"], ["other", "Inne"],
];

export function RankingView({ onRunBenchmark }: { onRunBenchmark: (prompt: string, model: ModelOption) => void }) {
  const [ranking, setRanking] = useState<RankingDocument | null>(null);
  const [task, setTask] = useState<TaskType>("coding");
  const [model, setModel] = useState("");
  const [provider, setProvider] = useState("ollama");
  const [score, setScore] = useState("0.75");
  const [notice, setNotice] = useState("");
  const [dirty, setDirty] = useState(false);
  useEffect(() => { void getRanking().then(setRanking).catch(() => setNotice("Nie udało się wczytać rankingu.")); }, []);
  const add = () => {
    if (!ranking || !model.trim() || !Number.isFinite(Number(score)) || Number(score) < 0 || Number(score) > 1) return;
    if (ranking.entries.some((entry) => entry.task_type === task && entry.provider_id === provider && entry.model_id === model.trim())) {
      setNotice("Ten model jest już w rankingu dla tego zadania."); return;
    }
    setRanking({ ...ranking, entries: [...ranking.entries, { task_type: task, provider_id: provider, model_id: model.trim(), score: Number(score), sample_count: 0, updated_at: new Date().toISOString() }] });
    setModel(""); setDirty(true); setNotice("");
  };
  const save = async () => {
    if (!ranking) return;
    try { await saveRanking(ranking); setRanking(await getRanking()); setDirty(false); setNotice("Zapisano ranking."); }
    catch (error) { setNotice(error instanceof Error ? error.message : "Nie udało się zapisać rankingu."); }
  };
  const copyExport = async () => {
    try {
      const document = await exportPublicRanking();
      await navigator.clipboard.writeText(JSON.stringify(document, null, 2));
      setNotice("Skopiowano dane rankingu do publikacji.");
    } catch { setNotice("Nie udało się skopiować rankingu."); }
  };
  const copyVotes = async () => {
    try {
      const votes = await exportVoteAggregates();
      await navigator.clipboard.writeText(JSON.stringify(votes, null, 2));
      setNotice("Skopiowano zbiorcze głosy bez treści rozmów.");
    } catch { setNotice("Nie udało się skopiować głosów."); }
  };
  const importLocal = async () => {
    try {
      const count = await registerLocalModels();
      setRanking(await getRanking());
      setNotice(count ? `Dodano ${count} nieocenionych wpisów Ollama.` : "Brak nowych modeli Ollama.");
    } catch { setNotice("Nie udało się dodać modeli Ollama."); }
  };
  const importProvider = async () => {
    try {
      const count = await registerProviderModels(provider);
      setRanking(await getRanking());
      setNotice(count ? `Dodano ${count} nieocenionych wpisów.` : "Brak nowych modeli tego dostawcy.");
    } catch { setNotice("Nie udało się dodać modeli dostawcy."); }
  };
  const importBenchmarks = (entries: RankingEntry[]) => {
    if (!ranking) return;
    const matches = (a: RankingEntry, b: RankingEntry) =>
      a.task_type === b.task_type && a.provider_id === b.provider_id && a.model_id === b.model_id;
    setRanking({ ...ranking, entries: [
      ...ranking.entries.filter((entry) => !entries.some((incoming) => matches(entry, incoming))),
      ...entries,
    ] });
    setDirty(true);
  };
  return <div className="secondary-view memory-view"><div className="secondary-heading"><span className="secondary-icon"><Gauge size={18} /></span><div><span className="eyebrow">DANE ROUTERA</span><h2>Ranking modeli</h2><p>Router wybiera model na podstawie tych wyników. Możesz dostosować je lokalnie.</p></div></div><div className="ranking-tabs">{tasks.map(([id, label]) => <button key={id} className={task === id ? "active" : ""} onClick={() => setTask(id)}>{label}</button>)}</div><div className="notes-list">{ranking?.entries.map((entry, index) => entry.task_type === task && <div className="note-card ranking-editor-row" key={`${entry.provider_id}:${entry.model_id}:${index}`}><div><b>{entry.model_id}</b><small>{entry.provider_id}{entry.source_label ? ` · ${entry.source_label}` : ""}</small></div><input aria-label="Wynik" type="number" min="0" max="1" step="0.01" value={entry.score} onChange={(event) => { const next = structuredClone(ranking); next.entries[index].score = Number(event.target.value); next.entries[index].updated_at = new Date().toISOString(); delete next.entries[index].source_url; delete next.entries[index].source_label; setRanking(next); setDirty(true); }} /><button className="icon-button" title="Usuń wpis" onClick={() => { setRanking({ ...ranking, entries: ranking.entries.filter((_, i) => i !== index) }); setDirty(true); }}><X size={14} /></button></div>)}</div><div className="memory-editor"><b>Pobrane modele Ollama</b><small>Dodaj brakujące modele do kategorii tekstowych bez oceny benchmarkowej. Wpisy z oceną 0 są wybierane po ocenionych modelach.</small><button className="secondary-cta" disabled={dirty} onClick={() => void importLocal()}><Plus size={14} />Dodaj pobrane modele</button></div><div className="memory-editor"><b>Dodaj model do rankingu</b><input className="text-input" placeholder="Nazwa modelu" value={model} onChange={(event) => setModel(event.target.value)} /><select className="text-input" value={provider} onChange={(event) => setProvider(event.target.value)}><option value="ollama">Ollama</option><option value="openai">OpenAI</option><option value="anthropic">Claude</option><option value="google">Gemini</option><option value="xai">Grok</option></select><button className="secondary-cta" disabled={dirty} onClick={() => void importProvider()}>Dodaj modele wybranego dostawcy bez oceny</button><input className="text-input" type="number" min="0" max="1" step="0.01" value={score} onChange={(event) => setScore(event.target.value)} /><button className="secondary-cta" onClick={add} disabled={!model.trim()}><Plus size={14} />Dodaj</button></div><div className="ranking-actions"><small>{notice}</small><button className="secondary-cta" disabled={!dirty} onClick={() => void save()}>Zapisz ranking</button></div><div className="memory-editor"><b>Dane do publikacji</b><small>Eksport zawiera wyniki modeli i liczbę porównań z lokalnych głosów. Nie zawiera treści rozmów.</small><button className="secondary-cta" disabled={dirty} onClick={() => void copyExport()}><Copy size={14} />Kopiuj JSON rankingu</button></div><div className="memory-editor"><b>Zbiorcze głosy</b><small>Eksport obejmuje liczbę porównań i wygranych dla modeli. Udostępnij go dobrowolnie administratorowi rankingu.</small><button className="secondary-cta" disabled={dirty} onClick={() => void copyVotes()}><Copy size={14} />Kopiuj zbiorcze głosy</button></div><AutomaticBenchmark ranking={ranking} disabled={dirty} onApply={(entries) => {
    if (!ranking || !entries.length) return;
    const matches = (a: RankingEntry, b: RankingEntry) =>
      a.task_type === b.task_type && a.provider_id === b.provider_id && a.model_id === b.model_id;
    setRanking({ ...ranking, entries: [...ranking.entries.filter((item) => !entries.some((entry) => matches(item, entry))), ...entries] });
    setDirty(true); setNotice("Przeniesiono wyniki. Zapisz ranking.");
  }} /><LocalBenchmark ranking={ranking} disabled={dirty} onRun={onRunBenchmark} onApply={(entry) => {
    if (!ranking) return;
    setRanking({ ...ranking, entries: ranking.entries.map((item) =>
      item.task_type === entry.task_type && item.provider_id === entry.provider_id && item.model_id === entry.model_id ? entry : item) });
    setDirty(true); setNotice("Przeniesiono ocenę. Zapisz ranking.");
  }} /><BenchmarkImport onImport={importBenchmarks} /><BudgetEditor ranking={ranking} /></div>;
}

function BudgetEditor({ ranking }: { ranking: RankingDocument | null }) {
  const [budgets, setBudgets] = useState<ModelBudget[]>([]);
  const [notice, setNotice] = useState("");
  useEffect(() => { void listBudgets().then(setBudgets).catch(() => setNotice("Nie udało się wczytać limitów.")); }, []);
  const models = [...new Map((ranking?.entries ?? []).map((entry) => [`${entry.provider_id}:${entry.model_id}`, entry])).values()];
  const update = (providerId: string, modelId: string, field: "dailyRequests" | "costPerRequestPln", value: string) => {
    const previous = budgets.find((item) => item.providerId === providerId && item.modelId === modelId);
    const next: ModelBudget = { providerId, modelId, dailyRequests: previous?.dailyRequests ?? null,
      costPerRequestPln: previous?.costPerRequestPln ?? null, usedToday: previous?.usedToday ?? 0,
      [field]: value === "" ? null : Number(value) };
    setBudgets((items) => [...items.filter((item) => item.providerId !== providerId || item.modelId !== modelId), next]);
  };
  const save = async (budget: ModelBudget) => {
    if (budget.dailyRequests !== null && (!Number.isInteger(budget.dailyRequests) || budget.dailyRequests < 1)) { setNotice("Podaj dodatnią liczbę całkowitą."); return; }
    if (budget.costPerRequestPln !== null && (!Number.isFinite(budget.costPerRequestPln) || budget.costPerRequestPln < 0)) { setNotice("Podaj nieujemny koszt żądania."); return; }
    try { await saveBudget(budget); setNotice("Zapisano limit."); }
    catch { setNotice("Nie udało się zapisać limitu."); }
  };
  return <div className="memory-editor"><b>Dzienne limity żądań</b><small>Licznik obejmuje żądania odnotowane przez SmartRouter. Dzień kończy się o północy UTC. Router pomija model po wykorzystaniu 90% ustawionego limitu lokalnego. Puste pole oznacza brak limitu lokalnego. Opcjonalny koszt w złotych służy do szacowania oszczędności przy wyborze modelu z większym zapasem.</small>{models.map((model) => {
    const budget = budgets.find((item) => item.providerId === model.provider_id && item.modelId === model.model_id) ?? { providerId: model.provider_id, modelId: model.model_id, dailyRequests: null, usedToday: 0, costPerRequestPln: null };
    return <div className="note-card ranking-editor-row" key={`${model.provider_id}:${model.model_id}`}><div><b>{model.model_id}</b><small>{budget.usedToday} żądań dzisiaj (UTC){budget.dailyRequests ? ` · ${Math.round(budget.usedToday / budget.dailyRequests * 100)}%` : ""}</small></div><input type="number" min="1" step="1" aria-label="Dzienny limit" value={budget.dailyRequests ?? ""} placeholder="Limit" onChange={(event) => update(model.provider_id, model.model_id, "dailyRequests", event.target.value)} /><input type="number" min="0" step="any" aria-label="Szacowany koszt żądania w złotych" value={budget.costPerRequestPln ?? ""} placeholder="zł / żąd." onChange={(event) => update(model.provider_id, model.model_id, "costPerRequestPln", event.target.value)} /><button className="secondary-cta" onClick={() => void save(budget)}>Zapisz</button></div>;
  })}<small>{notice}</small></div>;
}
