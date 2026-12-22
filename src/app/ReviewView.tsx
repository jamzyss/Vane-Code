import { useEffect, useState } from "react";
import { Check, ClipboardCheck } from "lucide-react";
import { getReleaseReview, runRouterReview, saveReleaseReview } from "../lib/bridge";
import type { RegressionResult, ReleaseReview, TesterResult } from "../lib/types";

const initialReview = (): ReleaseReview => ({
  version: "",
  changes: "",
  buildPath: "",
  testers: ["Właściciel", "Tester 2", "Tester 3", "Tester 4", "Tester 5"].map((name) => ({
    name, outcome: "pending", notes: "",
  })),
  approvedAt: null,
});

export function ReviewView({ onPropose }: { onPropose: (prompt: string) => void }) {
  const [review, setReview] = useState<ReleaseReview>(initialReview);
  const [results, setResults] = useState<RegressionResult[] | null>(null);
  const [notice, setNotice] = useState("");
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void getReleaseReview().then((saved) => { if (saved) setReview(saved); })
      .catch(() => setNotice("Nie udało się odczytać przeglądu."))
      .finally(() => setLoaded(true));
  }, []);

  const edit = (next: ReleaseReview) => setReview({ ...next, approvedAt: null });
  const editCandidate = (patch: Partial<ReleaseReview>) => {
    setResults(null);
    edit({ ...review, ...patch, testers: review.testers.map((tester) => ({ ...tester, outcome: "pending", notes: "" })) });
  };
  const editTester = (index: number, patch: Partial<TesterResult>) => {
    edit({ ...review, testers: review.testers.map((tester, i) => i === index ? { ...tester, ...patch } : tester) });
  };
  const run = async () => {
    try { const report = await runRouterReview(); setResults(report); setNotice("Zakończono testy routera."); return report; }
    catch (error) { setNotice(error instanceof Error ? error.message : "Nie udało się uruchomić testów."); return null; }
  };
  const save = async (value: ReleaseReview) => {
    try { await saveReleaseReview(value); setReview(value); setNotice("Zapisano przegląd lokalnie."); }
    catch { setNotice("Nie udało się zapisać przeglądu."); }
  };
  const approve = async () => {
    if (!review.version.trim() || !review.buildPath?.trim() || review.testers.some((tester) => !tester.name.trim() || tester.outcome !== "pass")) {
      setNotice("Uzupełnij wersję, pakiet i pozytywne wyniki pięciu testerów."); return;
    }
    const report = await run();
    if (!report?.length || report.some((item) => !item.passed)) {
      setNotice("Zatwierdzenie wymaga zaliczonych testów routera."); return;
    }
    await save({ ...review, approvedAt: new Date().toISOString() });
  };
  return <div className="secondary-view memory-view">
    <div className="secondary-heading"><span className="secondary-icon"><ClipboardCheck size={18} /></span><div>
      <span className="eyebrow">WYDANIE TESTOWE</span><h2>Przegląd wydania</h2>
      <p>Zapisz wyniki pięciu testerów i sprawdź regresje przed ręczną publikacją.</p>
    </div></div>
    <div className="memory-editor">
      <label className="field-label">Wersja kandydata</label>
      <input className="text-input" disabled={!loaded} value={review.version} placeholder="np. 0.1.1-rc.1"
        onChange={(event) => {
          editCandidate({ version: event.target.value });
        }} />
      <small>Zmiana kandydata zeruje wyniki testerów.</small>
      <label className="field-label">Zakres zmian</label>
      <textarea value={review.changes ?? ""} placeholder="Opisz problem lub planowane zmiany"
        onChange={(event) => editCandidate({ changes: event.target.value })} />
      <label className="field-label">Pakiet testowy</label>
      <input className="text-input" value={review.buildPath ?? ""} placeholder="Ścieżka do pakietu testowego"
        onChange={(event) => editCandidate({ buildPath: event.target.value })} />
      <button className="secondary-cta" disabled={!review.changes?.trim()} onClick={() => onPropose(
        `Przygotuj propozycję poprawki dla SmartRoutera. Opisz zmiany i sposób ich przetestowania.\n\n${review.changes}`
      )}>Przygotuj pytanie o poprawkę</button>
      <button className="secondary-cta" onClick={() => void run()}>Uruchom testy routera</button>
    </div>
    {results && <div className="notes-list">{results.map((result, index) => <div className="note-card" key={index}>
      <div><b>{result.passed ? "Zaliczony" : "Niezaliczony"}</b><p>{result.prompt}</p>
      <small>Oczekiwano {result.expected ?? "brak modelu"} · Wynik {result.actual ?? "brak modelu"}</small></div>
    </div>)}</div>}
    <div className="notes-list">{review.testers.map((tester, index) => <div className="memory-editor" key={index}>
      <b>Tester {index + 1}</b>
      <input className="text-input" value={tester.name} onChange={(event) => editTester(index, { name: event.target.value })} />
      <select className="text-input" value={tester.outcome} onChange={(event) => editTester(index, { outcome: event.target.value as TesterResult["outcome"] })}>
        <option value="pending">Oczekuje</option><option value="pass">Zaliczony</option><option value="fail">Niezaliczony</option>
      </select>
      <input className="text-input" placeholder="Uwagi z testów" value={tester.notes} onChange={(event) => editTester(index, { notes: event.target.value })} />
    </div>)}</div>
    <div className="ranking-actions"><small>{notice}</small><button className="secondary-cta" onClick={() => void save(review)}>Zapisz przegląd</button></div>
    <button className="secondary-cta" onClick={() => void approve()}><Check size={14} />Zapisz zatwierdzenie właściciela</button>
    {review.approvedAt && <p>Odnotowano zatwierdzenie {new Date(review.approvedAt).toLocaleString("pl-PL")}.</p>}
  </div>;
}
