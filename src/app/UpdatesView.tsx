import packageInfo from "../../package.json";
import { useEffect, useState } from "react";
import { getProviders, isNative, listModels, runRouterReview } from "../lib/bridge";
import { checkForUpdates, getUpdatePreferences, getUpdateStatus, installUpdateWhenIdle, onUpdateStatus, saveUpdatePreferences, type UpdatePreferences, type UpdateStatus } from "../lib/localSettings";
import { Icon } from "./workspace/icons";

const WHATS_NEW: [string, string[]][] = [
  ["0.33.0", [
    "Przeniesiono wygląd prototypu HTML do interfejsu Vane Code: neutralne powierzchnie, kompaktowy górny pasek, rail nawigacji i odświeżony composer.",
    "Zachowano prawdziwe czaty i dane lokalne. Przykładowe odpowiedzi ani statystyki z prototypu nie zostały przeniesione.",
  ]],
  ["0.32.0", [
    "Wklej zrzut ekranu przez Ctrl+V albo dodaj maksymalnie 6 obrazów z dysku. Obrazy są wysyłane do modeli vision OpenAI, Claude, Gemini lub Ollama i pozostają zapisane lokalnie przy rozmowie.",
    "Dodano logowania OpenCode dla ChatGPT, Claude, Gemini, Grok, Hermes, Mistral, DeepSeek, OpenRouter, Kimi, Inception i GitHub Copilot. Cursor, Cline, Pi, Muse i Devin są widoczne jako aplikacje bez bezpośredniego adaptera.",
  ]],
  ["0.31.0", [
    "Wiadomości OpenCode pokazują dziennik użytych narzędzi: tytuł działania, polecenie lub ścieżkę i skrócony wynik. Dziennik można rozwinąć albo zwinąć.",
    "Sekrety znalezione w szczegółach poleceń i wyników są ukrywane. Dostawcy, którzy nie udostępniają zdarzeń narzędzi, nie pokazują fikcyjnego toku pracy.",
  ]],
  ["0.29.0", [
    "Długie zadania Code nie są już przerywane po 3 minutach. Limit 30 minut bezczynności odnawia się przy każdym zdarzeniu OpenCode; tryb planowania ma limit 5 minut.",
    "Instrukcje trybu Code wymagają przejścia od planu przez wszystkie kroki i weryfikację, bez zatrzymywania się po częściowej zmianie.",
  ]],
  ["0.27.0", [
    "Tryb Code uruchamia agenta OpenCode Build: najpierw planuje, potem wdraża zmiany w wybranym folderze projektu i sprawdza wynik.",
    "Komenda /goal <zadanie> przełącza na Code i wykonuje cel w trybie Plan + Build. Zwykły Chat nadal używa agenta tylko do planowania.",
  ]],
  ["0.26.0", [
    "Dodano logowanie kontem Grok / SuperGrok przez oficjalny przepływ OpenCode.",
    "Po zalogowaniu odśwież wykrywanie, aby dodać dostępne modele Grok do selektora i routera.",
  ]],
  ["0.25.0", [
    "Nieudane żądanie AI kończy teraz pustą odpowiedź czytelnym komunikatem zamiast pozostawiać interfejs w stanie oczekiwania.",
    "Komunikaty błędów dostawcy są widoczne zarówno jako wyjątki, jak i tekst zwrócony przez Tauri.",
  ]],
  ["0.24.0", [
    "W ustawieniach wyjaśniono części numeru MAJOR.MINOR.PATCH oraz zasady wersjonowania Vane Code dla zmian wprowadzanych przez AI.",
  ]],
  ["0.23.0", [
    "Komunikaty z OpenCode wyjaśniają teraz limit dostawcy (HTTP 429) i brak logowania, zamiast ukrywać przyczynę pod ogólnym błędem.",
  ]],
  ["0.22.0", [
    "Agent po wykonaniu zadania sprawdza swoją pracę: uruchamia testy lub kompilację i dokańcza to, co jest niepełne albo nie działa.",
  ]],
  ["0.21.0", [
    "Przycisk „Zapisz rolę” w widoku zespołów aktualizuje rolę wybraną do edycji zamiast tworzyć nową.",
    "Każda rola ma przycisk edycji, który wczytuje jej dane do formularza. Edycję można anulować.",
  ]],
  ["0.20.0", [
    "Naprawiono budowanie wersji dla Linuksa: logowanie dostawcy w terminalu przekazuje polecenie jako referencję.",
    "Usunięto ostrzeżenie kompilatora o nieosiągalnym kodzie w instalacji aktualizacji na macOS i Linuksie.",
  ]],
  ["0.19.0", [
    "Nowa rozmowa dziedziczy projekt bieżącej rozmowy, także wtedy, gdy pierwsza wiadomość dopiero ją zapisuje w bazie.",
    "Komenda /wyczysc usuwa wiadomości i wyniki porównań rozmowy z lokalnej bazy.",
    "W widoku Pamięć projektu można zmienić nazwę i usunąć projekt. Rozmowy usuniętego projektu wracają do projektu domyślnego.",
  ]],
  ["0.18.0", [
    "Usunięto niedziałające dyktowanie głosem z menu kompozytora. WebView2 nie ma wbudowanego rozpoznawania mowy.",
  ]],
  ["0.17.0", [
    "Sprawdzanie aktualizacji korzysta z kanału wydań GitHub. Kanał Stabilny czyta najnowsze wydanie, a kanał Wczesny dostęp wydanie z tagiem early-access.",
    "Przełączniki działają w tle: automatyczne pobieranie, instalacja po zakończeniu pracy agentów i prośby członków zespołu o aktualizację na bezczynnym komputerze.",
    "Aplikacja sprawdza podpis aktualizacji, pokazuje postęp pobierania i uruchamia się ponownie po instalacji.",
  ]],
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

function describeStatus(status: UpdateStatus | null): string {
  if (!status) return "";
  switch (status.state) {
    case "checking": return "Sprawdzam kanał wydań…";
    case "upToDate": return status.message || "Masz najnowszą wersję.";
    case "available": return status.message || `Dostępna wersja ${status.availableVersion ?? ""}.`;
    case "downloading": return status.message || `Pobieranie wersji ${status.availableVersion ?? ""}…`;
    case "ready": return status.message || `Wersja ${status.availableVersion ?? ""} jest gotowa do instalacji.`;
    case "installing": return status.message || "Instalowanie aktualizacji…";
    case "error": return status.message || "Nie udało się sprawdzić aktualizacji.";
    default: return "";
  }
}

export function UpdatesView({ busy, onDiagnose }: { busy: boolean; onDiagnose: (prompt: string) => void }) {
  const [prefs, setPrefs] = useState<UpdatePreferences | null>(null);
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [notice, setNotice] = useState("");
  const [notes, setNotes] = useState(false);
  const [working, setWorking] = useState(false);
  const [diagnosing, setDiagnosing] = useState(false);
  const [diagnostics, setDiagnostics] = useState("");
  useEffect(() => {
    getUpdatePreferences().then(setPrefs).catch((e) => setNotice(String(e)));
    getUpdateStatus().then(setStatus).catch(() => {});
    return onUpdateStatus(setStatus);
  }, []);
  const phase = status?.state ?? "idle";
  const inFlight = phase === "checking" || phase === "downloading" || phase === "installing";
  const channel = prefs?.earlyAccess ? "early" : (status?.channel ?? "stable");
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
    try { setStatus(await checkForUpdates()); } catch (e) { setNotice(e instanceof Error ? e.message : String(e)); } finally { setWorking(false); }
  };
  const install = async () => {
    setWorking(true); setNotice("");
    try { setStatus(await installUpdateWhenIdle()); } catch (e) { setNotice(e instanceof Error ? e.message : String(e)); } finally { setWorking(false); }
  };
  const statusText = describeStatus(status);
  const installLabel = phase === "downloading" ? "Pobieranie…" : phase === "installing" ? "Instalowanie…" : phase === "ready" ? "Zainstaluj i uruchom ponownie" : "Zainstaluj, gdy bezczynny";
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
      <div className="upd-row"><div><h3>Wersja {packageInfo.version}</h3>
        <p>Kanał: {channel === "early" ? "Wczesny dostęp" : "Stabilny"}. {statusText || "Sprawdź dostępność nowej wersji."}</p></div>
        <button className="btn" onClick={() => void check()} disabled={working || busy || inFlight} title="Sprawdza kanał wydań GitHub">{phase === "checking" ? "Sprawdzam…" : "Sprawdź aktualizacje"}</button></div>
      <section className="version-guide" aria-labelledby="version-guide-title"><h3 id="version-guide-title">Jak czytać numer wersji?</h3><div><p><code>0</code> — MAJOR: Vane Code jest przed stabilnym wydaniem 1.0; nie deklarujemy jeszcze stabilności API ani formatów danych.</p><p><code>23</code> — MINOR: numer wydania funkcji. W tym repozytorium AI zwiększa tę część o 1 przy każdej zmianie.</p><p><code>0</code> — PATCH: licznik poprawek w obrębie wydania minor. Tutaj jest zerowany przy każdym nowym wydaniu minor.</p></div><small>Przykład: <code>0.23.0</code> = linia 0, wydanie minor 23, patch 0.</small></section>
      {toggle("earlyAccess", "Wczesny dostęp", "Vane Code otrzymuje każde wydanie w trakcie wdrażania, przed większością komputerów. Kanał czyta wydanie z tagiem early-access.", "Może być niestabilny")}
      <div className="upd-row"><div><h3>Uruchom ponownie Vane Code</h3><p>Instalacja w tle, gdy żaden agent nie pracuje.</p></div>
        <button className="btn" disabled={busy || working || inFlight} title={status?.state === "error" ? status.message : "Pobiera i instaluje najnowszą wersję z wybranego kanału"} onClick={() => void install()}>{installLabel}</button></div>
      {toggle("autoDownload", "Automatycznie pobieraj aktualizacje", "Pobieraj nowe wersje, gdy staną się dostępne na wybranym kanale.")}
      {toggle("autoInstall", "Instaluj aktualizacje automatycznie", "Aplikacja uruchamia się ponownie z pobraną aktualizacją, gdy agenci są bezczynni.")}
      {toggle("teamUpdates", "Zezwalaj członkom zespołu na aktualizacje", "Prośba z pliku team-update-request (skrypt scripts/request-team-update.ps1) uruchamia aktualizację, gdy ten komputer jest bezczynny.")}
    </section>
    <p className="upd-note">Preferencje zapisują się lokalnie i sterują pracą w tle. Sprawdzanie i instalacja aktualizacji działają w aplikacji desktopowej i wymagają opublikowanego kanału wydań.</p>
    {notice && <p role="status">{notice}</p>}
  </>;
}
