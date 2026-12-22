import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getActivityHeatmap, getProfile, getProfileStats, updateProfile, type LocalProfile, type ProfileStats, type UsageDay } from "../lib/localSettings";
import { popIn } from "./workspace/anim";
import { Icon } from "./workspace/icons";

const dateLabel = (date: string | null | undefined, year = true) => date ? new Date(date + "T12:00:00").toLocaleDateString("pl-PL", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}) }) : "Brak danych";
const number = (n: number) => new Intl.NumberFormat("pl-PL", { notation: "compact", maximumFractionDigits: 2 }).format(n);
const dayWord = (n: number) => n === 1 ? "dzień" : "dni";
const months = ["sty", "lut", "mar", "kwi", "maj", "cze", "lip", "sie", "wrz", "paź", "lis", "gru"];

function PopIn({ text, className }: { text: string; className?: string }) {
  const ref = useRef<HTMLElement>(null);
  const prev = useRef("");
  useEffect(() => {
    popIn(ref.current, text, prev.current);
    prev.current = text;
  }, [text]);
  return <strong ref={ref as React.RefObject<HTMLElement & HTMLElement>} className={className} />;
}

function Modal({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const listener = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", listener); return () => window.removeEventListener("keydown", listener);
  }, [close]);
  return <div className="dialog-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
    <section className="local-modal" role="dialog" aria-modal="true" aria-label={title}>
      <header><h2>{title}</h2><button className="local-icon" onClick={close} aria-label="Zamknij"><Icon n="x" /></button></header>{children}
    </section>
  </div>;
}

function heatLabel(key: string) {
  return new Date(key + "T12:00:00").toLocaleDateString("pl-PL", { day: "numeric", month: "short", year: "numeric" });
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

  // 53 tygodnie × 7 dni, poniedziałek na górze kolumny.
  const heat = useMemo(() => {
    const map = new Map(days.map((d) => [d.date, d]));
    const max = Math.max(1, ...days.map((d) => d.tokens || d.messages));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const monday = new Date(today); monday.setDate(today.getDate() - ((today.getDay() + 6) % 7) - 52 * 7);
    const cells: { key: string; date: Date; level: number; title: string; future: boolean }[] = [];
    const labels: string[] = [];
    let lastMonth = -1;
    for (let w = 0; w < 53; w++) {
      const weekStart = new Date(monday); weekStart.setDate(monday.getDate() + w * 7);
      const m = weekStart.getMonth();
      labels.push(w === 0 || m !== lastMonth ? months[m] : "");
      lastMonth = m;
      for (let d = 0; d < 7; d++) {
        const date = new Date(weekStart); date.setDate(weekStart.getDate() + d);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
        const entry = map.get(key);
        const future = date.getTime() > today.getTime();
        const value = entry ? entry.tokens || entry.messages : 0;
        const intensity = entry ? value / max : 0;
        const level = value === 0 ? 0 : intensity <= 0.25 ? 1 : intensity <= 0.5 ? 2 : 3;
        const title = future ? heatLabel(key) : entry ? `${heatLabel(key)} · ${entry.messages} wiadomości · ${entry.tokens.toLocaleString("pl-PL")} tokenów` : `${heatLabel(key)} · brak aktywności`;
        cells.push({ key, date, level, title, future });
      }
    }
    return { cells, labels, max };
  }, [days]);

  const shareText = profile && stats ? `Vane Code · ${profile.name}\nOstatni rok\nTokeny: ${number(stats.tokens)}\nWiadomości: ${stats.messages}\nAktywne dni: ${stats.activeDays}\nNajdłuższa seria: ${stats.longestStreak} dni` : "";
  const copyText = async () => { try { await navigator.clipboard.writeText(shareText); setNotice("Skopiowano tekst."); } catch { setNotice("Nie udało się skopiować tekstu."); } };
  const copyImage = async (download = false) => {
    try {
      const canvas = document.createElement("canvas"); canvas.width = 1000; canvas.height = 520;
      const ctx = canvas.getContext("2d"); if (!ctx) throw new Error();
      ctx.fillStyle = "#0f0a24"; ctx.fillRect(0, 0, 1000, 520);
      ctx.fillStyle = "#12dcf5"; ctx.fillRect(48, 48, 8, 420);
      ctx.fillStyle = "#f3f1ff"; ctx.font = "bold 42px sans-serif"; ctx.fillText(profile?.name ?? "Vane Code", 85, 110, 850);
      ctx.fillStyle = "#aea8d8"; ctx.font = "24px sans-serif"; ctx.fillText("Vane Code · Ostatni rok", 85, 157);
      ctx.fillStyle = "#f3f1ff"; ctx.font = "30px sans-serif";
      [`Tokeny  ${number(stats?.tokens ?? 0)}`, `Wiadomości  ${stats?.messages ?? 0}`, `Aktywne dni  ${stats?.activeDays ?? 0}`, `Najdłuższa seria  ${stats?.longestStreak ?? 0} dni`].forEach((s, i) => ctx.fillText(s, 85, 230 + i * 65, 850));
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error()), "image/png"));
      if (download) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a"); link.href = url; link.download = "Vane Code-profil.png"; link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000); setNotice("Przygotowano obraz do zapisania.");
      } else {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); setNotice("Skopiowano obraz.");
      }
    } catch { setNotice("Kopiowanie obrazu jest niedostępne. Możesz skopiować tekst."); }
  };

  if (loading) return <><div className="page-head"><div><h1>Profil</h1><p>Wczytywanie profilu…</p></div></div><section className="prof-card" /><div className="stats"><section className="stat" /><section className="stat" /><section className="stat" /><section className="stat" /><section className="stat" /></div><section className="panel" style={{ height: 200 }} /></>;
  if (loadError) return <div className="panel" role="alert"><h2>Profil</h2><p>{loadError}</p><button className="btn" onClick={() => setRetry((v) => v + 1)}>Ponów</button></div>;
  if (!profile || !stats) return <div className="panel" role="status"><p>Brak danych profilu.</p></div>;

  const cards: [string, string, string][] = [
    ["Tokeny", number(stats.tokens), "Ostatni rok"],
    ["Wiadomości", number(stats.messages), "Ostatni rok"],
    ["Rekordowy dzień", number(stats.record?.tokens ?? 0), dateLabel(stats.record?.date)],
    ["Obecna seria", `${stats.currentStreak} ${dayWord(stats.currentStreak)}`, stats.currentStart ? `Od ${dateLabel(stats.currentStart, false)}` : "Brak serii"],
    ["Najdłuższa seria", `${stats.longestStreak} ${dayWord(stats.longestStreak)}`, stats.longestStart ? `${dateLabel(stats.longestStart, false)} – ${dateLabel(stats.longestEnd)}` : "Brak serii"],
  ];

  return <>
    <div className="page-head"><div><h1>Profil</h1><p>Lokalne statystyki na tym komputerze</p></div></div>
    <section className="prof-card card">
      <div className="prof-av" style={{ background: profile.color }}>{profile.initials}</div>
      <div className="prof-meta"><h2>{profile.name}</h2><p>Profil lokalny</p></div>
      <div className="prof-actions">
        <button className="btn" onClick={() => { setNotice(""); setDialog("share"); }}><Icon n="share" />Udostępnij</button>
        <button className="btn" onClick={() => { setDraft({ ...profile }); setNotice(""); setDialog("edit"); }}><Icon n="edit" />Edytuj</button>
      </div>
    </section>
    <div className="stats">
      {cards.map(([title, value, sub]) => <section key={title} className="stat">
        <span>{title}</span><PopIn text={value} /><small>{sub}</small>
      </section>)}
    </div>
    <section className="panel">
      <h2>Aktywność na tym komputerze</h2>
      <p>{stats.activeDays} aktywnych dni w ostatnim roku</p>
      {days.length ? <div className="heat-scroll"><div className="heat">
        <div className="heat-months">{heat.labels.map((m, i) => <span key={i}>{m}</span>)}</div>
        <div className="heat-grid">{heat.cells.map((cell, index) => <span key={cell.key} tabIndex={cell.future ? -1 : 0}
          className={`heat-cell l${cell.level}`} style={{ "--w": Math.floor(index / 7) } as React.CSSProperties}
          title={cell.title} aria-label={cell.title} />)}</div>
      </div></div> : <p>Brak zapisanej aktywności.</p>}
      <div className="heat-legend">Mniej {[0, 1, 2, 3].map((n) => <i key={n} className={`heat-cell l${n}`} style={{ "--w": 0 } as React.CSSProperties} />)} Więcej</div>
      <small>Statystyki są zapisywane lokalnie. Tokeny obejmują wartości zgłoszone przez modele.</small>
    </section>
    {notice && !dialog && <p role="status">{notice}</p>}
    {dialog === "edit" && draft && <Modal title="Edytuj profil" close={() => setDialog(null)}>
      <form className="form-grid" onSubmit={async (e) => { e.preventDefault(); try { const p = await updateProfile(draft); setProfile(p); onProfileChange(p); setDialog(null); } catch (error) { setNotice(String(error)); } }}>
        <label>Nazwa<input autoFocus required maxLength={60} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
        <label>Inicjały<input required maxLength={3} value={draft.initials} onChange={(e) => setDraft({ ...draft, initials: e.target.value })} /></label>
        <label>Kolor awatara<input type="color" value={draft.color} onChange={(e) => setDraft({ ...draft, color: e.target.value })} /></label>
        <button className="btn primary" type="submit"><Icon n="check" />Zapisz profil</button>{notice && <p role="alert">{notice}</p>}
      </form>
    </Modal>}
    {dialog === "share" && <Modal title="Udostępnij statystyki" close={() => { setDialog(null); setNotice(""); }}>
      <pre className="share-preview">{shareText}</pre>
      <div className="row-actions">
        <button className="btn" onClick={() => void copyText()}><Icon n="copy" />Kopiuj tekst</button>
        <button className="btn" onClick={() => void copyImage()}><Icon n="share" />Kopiuj obraz</button>
        <button className="btn" onClick={() => void copyImage(true)}><Icon n="down" />Zapisz PNG</button>
      </div>
      {notice && <p role="status">{notice}</p>}
    </Modal>}
  </>;
}

export { Modal };
