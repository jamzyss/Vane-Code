import packageInfo from "../../package.json";
import { useEffect, useState } from "react";
import { getProviders, isNative, listModels, runRouterReview } from "../lib/bridge";
import { checkForUpdates, getUpdatePreferences, installUpdateWhenIdle, saveUpdatePreferences, type UpdatePreferences } from "../lib/localSettings";
import { Icon } from "./workspace/icons";

const WHATS_NEW: [string, string[]][] = [
  ["0.16.0", [
    "Zużycie tokenów liczy się w każdej odpowiedzi: najpierw wartości zgłoszone przez dostawcę, a gdy ich brak, szacunek z długości tekstu.",
    "Podgląd Vite zapisuje lokalnie tokeny, wiadomości i żądania, więc statystyki profilu, wykres aktywności i cel dnia liczą się także bez Tauri.",
    "Tokeny obejmują też odpowiedzi OpenCode, porównania modeli i generowanie obrazów.",
  ]],
  ["0.15.0", [
    "Nowy wygląd Vane Code zgodny z przepisem: tokeny kolorów, czcionki DM Sans i Geist Mono, układ z listą czatów, panelem aktywności i pływającym dockiem.",
    "Nowe animacje: powiększanie docka, zlewające się krople pod „+”, menu modelu wyrastające z przycisku, wpadające cyfry, iskry i rozgrzewanie pola, przechył kart i płynne przejścia.",
    "Nowe zachowania: menu czatu pod prawym przyciskiem, cofnięcie usunięcia, komendy /nowy /wyczysc /pauza /aktywnosc /panel oraz oznaczenie „●” w tytule okna po zakończeniu pracy w tle.",
  ]],
  ["0.14.0", [
    "Nowy układ przestrzeni roboczej z trybami Code i Chat, listą rozmów oraz panelem aktywności.",
    "Dodano animowany dolny dock, menu narzędzi kompozytora, wybór modelu i responsywne karty startowe.",
    "Dodano lokalne szkice rozmów, skrót Alt+N, polskie etykiety dostępności i obsługę ograniczenia ruchu.",
    "Wykres serii i profil pobierają statystyki lokalnie; widok Vite używa jawnie oznaczonych danych demonstracyjnych.",
  ]],
];

export function UpdatesView({ busy, onDiagnose }: { busy: boolean; onDiagnose: (prompt: string) => void }) {
  const [prefs, setPrefs] = useState<UpdatePreferences | null>(null);
  const [notice, setNotice] = useState("");
  const [notes, setNotes] = useState(false);
  const [working, setWorking] = useState(false);
  const [diagnosing, setDiagnosing] = useState(false);
  const [diagnostics, setDiagnostics] = useState("");
  useEffect(() => { getUpdatePreferences().then(setPrefs).catch((e) => setNotice(String(e))); }, []);
  const change = async (key: keyof UpdatePreferences, value: boolean) => {
    if (!prefs) return;
    const next = { ...prefs, [key]: value }; setWorking(true);
    try { await saveUpdatePreferences(next); setPrefs(next); }
    catch (e) { setNotice(String(e)); } finally { setWorking(false); }
  };
  const diagnose = async () => {
    setDiagnosing(true); setDiagnostics("");
    try {
      const providers = await getProviders();
      const models = await listModels();
      const report = isNative ? await runRouterReview() : [];
      const lines = providers.map((provider) => `${provider.connected ? "OK" : "—"} ${provider.name}: ${provider.detail}`);
      lines.push(`Dostępne modele: ${models.length}${models.length ? ` · ${models.slice(0, 20).map((model) => `${model.providerId}:${model.modelId}`).join(", ")}` : ""}`);
      if (!isNative) lines.push("Testy automatyczne routera uruchom w aplikacji desktopowej.");
      else {
        lines.push(`Testy routera: ${report.filter((item) => item.passed).length}/${report.length} zaliczonych.`);
        for (const result of report.filter((item) => !item.passed)) lines.push(`Niepowodzenie: ${result.prompt} · oczekiwano ${result.expected ?? "brak modelu"} · otrzymano ${result.actual ?? "brak modelu"}`);
      }
      setDiagnostics(lines.join("\n"));
      if (isNative && report.some((item) => !item.passed)) setNotice(`${report.filter((item) => !item.passed).length} testów routera wymaga sprawdzenia.`);
    } catch (error) { setDiagnostics(`Kontrola nie powiodła się: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setDiagnosing(false); }
  };
  const check = async () => {
    setWorking(true); setNotice("");
    try { setNotice(await checkForUpdates()); } catch (e) { setNotice(String(e)); } finally { setWorking(false); }
  };
  const install = async () => {
    try { await installUpdateWhenIdle(); setNotice("Zaplanowano instalację."); } catch (e) { setNotice(String(e)); }
  };
  const toggle = (key: keyof UpdatePreferences, title: string, description: string, badge?: string) =>
    <div className="upd-row"><div><h3>{title} {badge && <span className="upd-badge">{badge}</span>}</h3><p>{description}</p></div>
      <button className="tgl" role="switch" aria-label={title} aria-checked={prefs?.[key] ?? false} disabled={!prefs || working} onClick={() => void change(key, !prefs?.[key])}><i /></button></div>;

  return <>
    <div className="page-head"><div><h1>Aktualizacje</h1><p>Aktualizacje Vane Code</p></div></div>
    <section className="upd-card">
      <div className={`whatsnew ${notes ? "open" : ""}`}>
        <button className="whatsnew-head" aria-expanded={notes} onClick={() => setNotes((v) => !v)}>
          <span><Icon n="down" />Co nowego</span><Icon n="chev" />
        </button>
        <div className="whatsnew-body"><div><div className="whatsnew-inner">
          {WHATS_NEW.map(([version, items]) => <div key={version}>
            <h4>Wersja {version}</h4>
            <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
          </div>)}
        </div></div></div>
      </div>
      <div className="upd-row"><div><h3>Sprawdź aplikację</h3><p>Sprawdź połączenia, dostępność modeli i lokalne testy routingu.</p></div>
        <button className="btn" disabled={diagnosing || busy} onClick={() => void diagnose()}>{diagnosing ? "Sprawdzam…" : "Sprawdź aplikację"}</button></div>
      {diagnostics && <div className="upd-row upd-report"><pre>{diagnostics}</pre>
        <button className="btn" disabled={busy} onClick={() => onDiagnose(`Zdiagnozuj Vane Code na podstawie poniższego raportu. Wyjaśnij konkretne problemy, oddziel potwierdzone usterki od brakujących usług i zaproponuj bezpieczne zmiany wraz ze sposobem ich sprawdzenia. Nie wykonuj i nie sugeruj automatycznego zapisywania kodu.\n\n${diagnostics}`)}>Poproś o analizę</button></div>}
      <div className="upd-row"><div><h3>Wersja {packageInfo.version}</h3><p>Aktualizacje pochodzą z kanału {prefs?.earlyAccess ? "Wczesny dostęp" : "Stabilny"}.</p></div>
        <button className="btn" onClick={() => void check()} disabled={working} title="Sprawdza kanał aktualizacji, gdy zostanie skonfigurowany">Sprawdź aktualizacje</button></div>
      {toggle("earlyAccess", "Wczesny dostęp", "Vane Code otrzymuje każde wydanie w trakcie wdrażania, przed większością komputerów.", "Może być niestabilny")}
      <div className="upd-row"><div><h3>Uruchom ponownie Vane Code</h3><p>Instalacja w tle, gdy żaden agent nie pracuje.</p></div>
        <button className="btn" disabled={busy} title="Brak skonfigurowanego kanału ani pobranej aktualizacji" onClick={() => void install()}>Zainstaluj, gdy bezczynny</button></div>
      {toggle("autoDownload", "Automatycznie pobieraj aktualizacje", "Pobieraj nowe wersje, gdy staną się dostępne.")}
      {toggle("autoInstall", "Instaluj aktualizacje automatycznie", "Aplikacja uruchamia się ponownie z pobraną aktualizacją, gdy agenci są bezczynni.")}
      {toggle("teamUpdates", "Zezwalaj członkom zespołu na aktualizacje", "Zalogowani członkowie zespołu mogą poprosić o aktualizację, gdy ten komputer jest bezczynny.")}
    </section>
    <p className="upd-note">Preferencje są zapisane lokalnie. Kanał aktualizacji i instalacja w tle nie są jeszcze skonfigurowane.</p>
    {notice && <p role="status">{notice}</p>}
  </>;
}
