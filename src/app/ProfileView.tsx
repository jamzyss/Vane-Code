import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Copy, Download, Pencil, Share2, X } from "lucide-react";
import { getActivityHeatmap, getProfile, getProfileStats, updateProfile, type LocalProfile, type ProfileStats, type UsageDay } from "../lib/localSettings";

const dateLabel = (date: string | null | undefined, year = true) => date ? new Date(date + "T12:00:00").toLocaleDateString("pl-PL", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) }) : "Brak danych";
const number = (n: number) => new Intl.NumberFormat("pl-PL", { notation: "compact", maximumFractionDigits: 2 }).format(n);
const dayWord = (n: number) => n === 1 ? "dzień" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "dni" : "dni";
const months = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];
function Modal({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const listener = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", listener); return () => window.removeEventListener("keydown", listener);
  }, [close]);
  return <div className="dialog-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
    <section className="local-modal" role="dialog" aria-modal="true" aria-label={title}>
      <header><h2>{title}</h2><button className="local-icon" onClick={close} aria-label="Zamknij"><X size={17} /></button></header>{children}
    </section>
  </div>;
}
export function ProfileView({ onProfileChange }: { onProfileChange: (p: LocalProfile) => void }) {
  const [profile, setProfile] = useState<LocalProfile | null>(null);
  const [draft, setDraft] = useState<LocalProfile | null>(null);
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const [days, setDays] = useState<UsageDay[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [dialog, setDialog] = useState<"edit" | "share" | null>(null);
  const [notice, setNotice] = useState("");
  const load = useCallback(async () => {
    setLoading(true); setLoadError("");
    try { const [p, s, d] = await Promise.all([getProfile(), getProfileStats(), getActivityHeatmap()]); setProfile(p); setStats(s); setDays(d); }
    catch (e) { setLoadError(e instanceof Error ? e.message : "Nie udało się odczytać statystyk profilu."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load, retry]);
  const labels = useMemo(() => days.filter((_, i) => i % 7 === 0).map((d, i, all) => {
    const m = Number(d.date.slice(5, 7)) - 1;
    return i === 0 || m !== Number(all[i - 1].date.slice(5, 7)) ? months[m] : "";
  }), [days]);
  const max = Math.max(1, ...days.map(d => d.tokens || d.messages));
  const shareText = profile && stats ? `Vane Code · ${profile.name}\nOstatni rok\nTokeny: ${number(stats.tokens)}\nWiadomości: ${stats.messages}\nAktywne dni: ${stats.activeDays}\nNajdłuższa seria: ${stats.longestStreak} dni` : "";
  const copyText = async () => { try { await navigator.clipboard.writeText(shareText); setNotice("Skopiowano tekst."); } catch { setNotice("Nie udało się skopiować tekstu."); } };
  const copyImage = async (download = false) => {
    try {
      const canvas = document.createElement("canvas"); canvas.width = 1000; canvas.height = 520;
      const ctx = canvas.getContext("2d"); if (!ctx) throw new Error();
      ctx.fillStyle = "#14171C"; ctx.fillRect(0, 0, 1000, 520);
      ctx.fillStyle = "#0A84FF"; ctx.fillRect(48, 48, 8, 420);
      ctx.fillStyle = "#FFFFFF"; ctx.font = "bold 42px sans-serif"; ctx.fillText(profile?.name ?? "Vane Code", 85, 110, 850);
      ctx.fillStyle = "#A5ACB8"; ctx.font = "24px sans-serif"; ctx.fillText("Vane Code · Ostatni rok", 85, 157);
      ctx.fillStyle = "#FFFFFF"; ctx.font = "30px sans-serif";
      [`Tokeny  ${number(stats?.tokens ?? 0)}`, `Wiadomości  ${stats?.messages ?? 0}`, `Aktywne dni  ${stats?.activeDays ?? 0}`, `Najdłuższa seria  ${stats?.longestStreak ?? 0} dni`].forEach((s, i) => ctx.fillText(s, 85, 230 + i * 65, 850));
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error()), "image/png"));
      if (download) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a"); link.href = url; link.download = "Vane Code-profil.png"; link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000); setNotice("Przygotowano obraz do zapisania.");
      } else {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); setNotice("Skopiowano obraz.");
      }
    } catch { setNotice("Kopiowanie obrazu jest niedostępne. Możesz skopiować tekst."); }
  };
  if (loading) return <div className="local-page" role="status">Wczytywanie profilu…</div>;
  if (loadError) return <div className="local-page" role="alert"><p>{loadError}</p><button className="secondary-cta" onClick={() => setRetry(value => value + 1)}>Ponów</button></div>;
  if (!profile || !stats) return <div className="local-page" role="status">Brak danych profilu.</div>;
  const cards = [
    ["Tokeny", number(stats.tokens), "Ostatni rok"],
    ["Rekordowy dzień", number(stats.record?.tokens ?? 0), dateLabel(stats.record?.date)],
    ["Wiadomości", number(stats.messages), "Ostatni rok"],
    ["Obecna seria", `${stats.currentStreak} ${dayWord(stats.currentStreak)}`, stats.currentStart ? `Od ${dateLabel(stats.currentStart, false)}` : "Brak serii"],
    ["Najdłuższa seria", `${stats.longestStreak} ${dayWord(stats.longestStreak)}`, stats.longestStart ? `${dateLabel(stats.longestStart, false)} – ${dateLabel(stats.longestEnd)}` : "Brak serii"],
  ];
  return <main className="local-page">
    <div className="local-profile-header"><div className="local-avatar" style={{ backgroundColor: profile.color }}>{profile.initials}</div>
      <div className="local-profile-name"><h1>{profile.name}</h1><p>Profil lokalny</p></div>
      <div className="local-actions"><button onClick={() => { setNotice(""); setDialog("share"); }}><Share2 size={15} />Udostępnij</button>
      <button onClick={() => { setDraft({ ...profile }); setNotice(""); setDialog("edit"); }}><Pencil size={15} />Edytuj profil</button></div>
    </div>
    <div className="local-kpis">{cards.map(([title, value, sub], cardIndex) => <section key={title} className="local-card"><span>{title}</span><strong className="number-pop" aria-label={String(value)}>{String(value).split("").map((digit, digitIndex) => <span key={`${digit}-${digitIndex}`} style={{ animationDelay: `${cardIndex * 90 + digitIndex * 45}ms` }}>{digit}</span>)}</strong><small>{sub}</small></section>)}</div>
    <section className="local-card activity-card"><h2>Aktywność na tym komputerze</h2><p>{stats.activeDays} aktywnych dni w ostatnim roku</p>
      {days.length ? <div className="heat-scroll"><div className="heat-content"><div className="heat-months">{labels.map((m, i) => <span key={i}>{m}</span>)}</div>
      <div className="heat-grid">{days.map(d => {
        const intensity = (d.tokens || d.messages) / max;
        return <span key={d.date} tabIndex={0} className={`heat-day level-${intensity === 0 ? 0 : intensity <= .25 ? 1 : intensity <= .5 ? 2 : intensity <= .75 ? 3 : 4}`}
          title={`${dateLabel(d.date)} · ${d.messages} wiadomości · ${d.tokens.toLocaleString("pl-PL")} tokenów`}
          aria-label={`${dateLabel(d.date)}, ${d.messages} wiadomości, ${d.tokens} tokenów`} />;
      })}</div></div></div> : <p>Brak zapisanej aktywności.</p>}
      <div className="heat-legend">Mniej {[0, 1, 2, 3, 4].map(n => <i key={n} className={`heat-day level-${n}`} />)} Więcej</div>
      <small>Statystyki są zapisywane lokalnie. Tokeny obejmują wartości zgłoszone przez modele.</small>
    </section>
    {notice && !dialog && <p role="status">{notice}</p>}
    {dialog === "edit" && draft && <Modal title="Edytuj profil" close={() => setDialog(null)}>
      <form className="local-form" onSubmit={async e => { e.preventDefault(); try { const p = await updateProfile(draft); setProfile(p); onProfileChange(p); setDialog(null); } catch (error) { setNotice(String(error)); } }}>
        <label>Nazwa<input autoFocus required maxLength={60} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
        <label>Inicjały<input required maxLength={3} value={draft.initials} onChange={e => setDraft({ ...draft, initials: e.target.value })} /></label>
        <label>Kolor awatara<input type="color" value={draft.color} onChange={e => setDraft({ ...draft, color: e.target.value })} /></label>
        <button className="local-primary" type="submit"><Check size={15} />Zapisz profil</button>{notice && <p role="alert">{notice}</p>}
      </form></Modal>}
    {dialog === "share" && <Modal title="Udostępnij statystyki" close={() => { setDialog(null); setNotice(""); }}>
      <pre className="share-preview">{shareText}</pre><div className="local-actions"><button onClick={() => void copyText()}><Copy size={15} />Kopiuj tekst</button><button onClick={() => void copyImage()}><Share2 size={15} />Kopiuj obraz</button><button onClick={() => void copyImage(true)}><Download size={15} />Zapisz PNG</button></div>
      {notice && <p role="status">{notice}</p>}</Modal>}
  </main>;
}
export { Modal };
