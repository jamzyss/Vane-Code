import packageInfo from "../../package.json";
import { useEffect, useState } from "react";
import { Activity, ArrowDownToLine, ChevronRight, RefreshCw, X } from "lucide-react";
import { getProviders, isNative, listModels, runRouterReview } from "../lib/bridge";
import { checkForUpdates, getUpdatePreferences, installUpdateWhenIdle, saveUpdatePreferences, type UpdatePreferences } from "../lib/localSettings";

export function UpdatesView({ busy, onDiagnose }: { busy: boolean; onDiagnose: (prompt: string) => void }) {
  const [prefs, setPrefs] = useState<UpdatePreferences | null>(null);
  const [notice, setNotice] = useState("");
  const [notes, setNotes] = useState(false);
  const [working, setWorking] = useState(false);
  const [diagnosing, setDiagnosing] = useState(false);
  const [diagnostics, setDiagnostics] = useState("");
  useEffect(() => { getUpdatePreferences().then(setPrefs).catch(e => setNotice(String(e))); }, []);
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
      const lines = providers.map(provider => `${provider.connected ? "OK" : "—"} ${provider.name}: ${provider.detail}`);
      lines.push(`Dostępne modele: ${models.length}${models.length ? ` · ${models.slice(0, 20).map(model => `${model.providerId}:${model.modelId}`).join(", ")}` : ""}`);
      if (!isNative) lines.push("Testy automatyczne routera uruchom w aplikacji desktopowej.");
      else {
        lines.push(`Testy routera: ${report.filter(item => item.passed).length}/${report.length} zaliczonych.`);
        for (const result of report.filter(item => !item.passed)) lines.push(`Niepowodzenie: ${result.prompt} · oczekiwano ${result.expected ?? "brak modelu"} · otrzymano ${result.actual ?? "brak modelu"}`);
      }
      const text = lines.join("\n"); setDiagnostics(text);
      if (isNative && report.some(item => !item.passed)) setNotice(`${report.filter(item => !item.passed).length} testów routera wymaga sprawdzenia.`);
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
    <div className="update-row"><div><h3>{title} {badge && <span className="update-badge">{badge}</span>}</h3><p>{description}</p></div>
      <button className="local-toggle" role="switch" aria-label={title} aria-checked={prefs?.[key] ?? false} disabled={!prefs || working} onClick={() => void change(key, !prefs?.[key])}><i /></button></div>;
  return <main className="local-page updates-page">
    <header><h1>Aktualizacje</h1><p>Aktualizacje Vane Code</p></header>
    <section className="local-card update-card">
      <button className="changelog-link" onClick={() => setNotes(true)}><span><ArrowDownToLine size={17} />Co nowego w Vane Code</span><ChevronRight size={16} /></button>
      <div className="update-row"><div><h3><Activity size={15} /> Sprawdź aplikację</h3><p>Sprawdź połączenia, dostępność modeli i lokalne testy routingu.</p></div><button disabled={diagnosing || busy} onClick={() => void diagnose()}><Activity size={15} />{diagnosing ? "Sprawdzam…" : "Sprawdź aplikację"}</button></div>
      {diagnostics && <div className="update-row update-report"><pre>{diagnostics}</pre><button disabled={busy} onClick={() => onDiagnose(`Zdiagnozuj Vane Code na podstawie poniższego raportu. Wyjaśnij konkretne problemy, oddziel potwierdzone usterki od brakujących usług i zaproponuj bezpieczne zmiany wraz ze sposobem ich sprawdzenia. Nie wykonuj i nie sugeruj automatycznego zapisywania kodu.\n\n${diagnostics}`)}>Poproś o analizę</button></div>}
      <div className="update-row"><div><h3>Wersja {packageInfo.version}</h3><p>Aktualizacje pochodzą z kanału {prefs?.earlyAccess ? "Wczesny dostęp" : "Stabilny"}.</p></div>
      <button onClick={() => void check()} disabled={working} title="Sprawdza kanał aktualizacji, gdy zostanie skonfigurowany"><RefreshCw size={15} />Sprawdź aktualizacje</button></div>
      {toggle("earlyAccess", "Wczesny dostęp", "Vane Code otrzymuje każde wydanie w trakcie wdrażania, przed większością komputerów.", "Może być niestabilny")}
      <div className="update-row"><div><h3>Uruchom ponownie Vane Code</h3><p>Instalacja w tle, gdy żaden agent nie pracuje.</p></div><button disabled={busy} title="Brak skonfigurowanego kanału ani pobranej aktualizacji" onClick={() => void install()}>Zainstaluj, gdy bezczynny</button></div>
      {toggle("autoDownload", "Automatycznie pobieraj aktualizacje", "Pobieraj nowe wersje, gdy staną się dostępne.")}
      {toggle("autoInstall", "Instaluj aktualizacje automatycznie", "Aplikacja uruchamia się ponownie z pobraną aktualizacją, gdy agenci są bezczynni.")}
      {toggle("teamUpdates", "Zezwalaj członkom zespołu na aktualizacje", "Zalogowani członkowie zespołu mogą poprosić o aktualizację, gdy ten komputer jest bezczynny.")}
    </section>
    <p className="update-note">Preferencje są zapisane lokalnie. Kanał aktualizacji i instalacja w tle nie są jeszcze skonfigurowane.</p>
    {notice && <p role="status">{notice}</p>}
    {notes && <div className="dialog-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setNotes(false); }}>
      <section className="local-modal" role="dialog" aria-modal="true" aria-label="Co nowego w Vane Code"><header><h2>Co nowego w Vane Code</h2><button className="local-icon" onClick={() => setNotes(false)} aria-label="Zamknij"><X size={16} /></button></header>
      <h3>{packageInfo.version}</h3><ul><li>Dodano diagnostykę połączeń, dostępnych modeli i testów routera.</li><li>Raport diagnostyczny można przekazać chatbotowi do omówienia i przygotowania propozycji poprawki.</li><li>Rozmowa OpenCode zachowuje najnowszy kontekst w ramach limitu modelu.</li></ul><h3>0.5.0</h3><ul><li>Diagnostyka połączeń, modeli i testów routera.</li></ul><h3>0.4.0</h3><ul><li>Ciemny obszar pracy z rozmowami i folderami.</li></ul><h3>0.3.0</h3><ul><li>Identyfikacja Vane Code i odświeżona ikona aplikacji.</li></ul><h3>0.2.0</h3><ul><li>Połączenie z lokalnym OpenCode i wybór modelu.</li></ul><h3>0.1.0</h3><ul><li>Lokalny profil i mapa aktywności.</li><li>Ustawienia aktualizacji i informacje o wydaniu.</li></ul></section></div>}
  </main>;
}
