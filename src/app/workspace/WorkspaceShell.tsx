import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import vaneIcon from "../../assets/vane-icon.png";
import { isNative, listSpaces, listThreadMetadata, type ProjectSpace, type ThreadMetadata } from "../../lib/bridge";
import type { ChatSummary, Message, UsageSummary, ViewKey } from "../../lib/types";
import { DockIcon, GLYPH_KEYS, Glyph, Icon } from "./icons";
import { dockMagnify, placeGlide, popIn } from "./anim";

type WindowAction = "drag" | "minimize" | "maximize" | "close";
const windowAction = (action: WindowAction) => {
  if (isNative) void invoke("window_action", { action }).catch(() => {});
};

const AVATARS = ["#12dcf5", "#8f7cff", "#8b93ff", "#5aa9ff", "#f27bb5", "#4fd1c5", "#e8c95a"];
function hash(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h);
}
function shortTime(value: string) {
  const date = new Date(value), now = new Date();
  if (Number.isNaN(date.getTime())) return "";
  const minutes = Math.floor(Math.max(0, now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return "teraz";
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h`;
  return `${Math.floor(hours / 24)} d`;
}
function readMarks(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem("vane-code.thread-read.v1") ?? "{}"); } catch { return {}; }
}
function writeMarks(marks: Record<string, string>) {
  try { localStorage.setItem("vane-code.thread-read.v1", JSON.stringify(marks)); } catch { /* Local storage may be unavailable. */ }
}

export interface WeekDay { key: string; letter: string; on: boolean; today: boolean; }
const LETTERS = ["P", "W", "Ś", "C", "P", "S", "N"];
export function dayKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
export function buildWeek(days: { date: string; messages: number; tokens: number }[], litToday = false): WeekDay[] {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayKey = dayKey(today);
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today); date.setDate(date.getDate() - (6 - index));
    const key = dayKey(date);
    const entry = days.find((day) => day.date === key);
    return {
      key,
      letter: LETTERS[(date.getDay() + 6) % 7],
      on: !!(entry && (entry.messages || entry.tokens)) || (litToday && key === todayKey),
      today: key === todayKey,
    };
  });
}

/* Górna belka (48px) */
export function TopBar({ title, titleKey, view, canBack, canForward, sideOpen, inspOpen, mode, onMode, onBack, onForward, onSide, onInsp, onMenu }: {
  title: string; titleKey: string; view: ViewKey; canBack: boolean; canForward: boolean; sideOpen: boolean; inspOpen: boolean;
  mode: "code" | "chat"; onMode: (mode: "code" | "chat") => void;
  onBack: () => void; onForward: () => void; onSide: () => void; onInsp: () => void; onMenu: (x: number, y: number) => void;
}) {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  const modeRef = useRef<HTMLDivElement>(null);
  const [tile, setTile] = useState({ x: 0, w: 0 });
  useLayoutEffect(() => {
    const place = () => {
      const box = modeRef.current;
      if (!box) return;
      const active = box.querySelector<HTMLElement>("button[aria-pressed='true']");
      if (active) setTile({ x: active.offsetLeft - 3, w: active.offsetWidth });
    };
    place();
    window.addEventListener("resize", place);
    const font = (document as Document & { fonts?: FontFaceSet }).fonts;
    void font?.ready.then(place).catch(() => {});
    return () => window.removeEventListener("resize", place);
  }, [mode]);
  const controls = (
    <div className={`win ${mac ? "mac" : ""}`}>
      <button aria-label="Minimalizuj okno" title="Minimalizuj" onClick={() => windowAction("minimize")}><Icon n="down" /></button>
      <button aria-label="Maksymalizuj okno" title="Maksymalizuj" onClick={() => windowAction("maximize")}><Icon n="side" /></button>
      <button className="win-close" aria-label="Zamknij okno" title="Zamknij" onClick={() => windowAction("close")}><Icon n="x" /></button>
    </div>
  );
  return (
    <header className="top" data-tauri-drag-region
      onMouseDown={(e) => { if (e.button === 0 && !(e.target as HTMLElement).closest("button")) { e.preventDefault(); windowAction("drag"); } }}
      onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest("button")) windowAction("maximize"); }}>
      {mac && controls}
      <div className="brand"><img src={vaneIcon} alt="" /><span>Vane Code</span></div>
      <button className="tbtn" title="Wstecz" aria-label="Wstecz" disabled={!canBack} onClick={onBack}><Icon n="left" /></button>
      <button className="tbtn" title="Dalej" aria-label="Dalej" disabled={!canForward} onClick={onForward}><Icon n="right" /></button>
      <button className="tbtn" title={sideOpen ? "Zwiń listę czatów" : "Rozwiń listę czatów"} aria-label="Lista czatów" aria-pressed={sideOpen} onClick={onSide}><Icon n="side" /></button>
      <div className="mode" ref={modeRef} role="group" aria-label="Tryb pracy">
        <span className="tile" style={{ width: tile.w, transform: `translateX(${tile.x}px)`, opacity: tile.w ? 1 : 0 }} />
        <button aria-pressed={mode === "code"} onClick={() => onMode("code")}>Kod</button>
        <button aria-pressed={mode === "chat"} onClick={() => onMode("chat")}>Czat</button>
      </div>
      <div className="top-title">
        <b key={titleKey} className="truncate">{title}</b>
        {view === "chat" && <button className="more" title="Menu czatu" aria-label="Menu czatu"
          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onMenu(r.left, r.bottom + 6); }}>⋯</button>}
      </div>
      <div className="top-right">
        <button className="tbtn" title={inspOpen ? "Ukryj panel aktywności" : "Pokaż panel aktywności"} aria-label="Panel aktywności" aria-pressed={inspOpen} onClick={onInsp}><Icon n="panel" /></button>
        {!mac && controls}
      </div>
    </header>
  );
}

/* Lista czatów */
export function ChatSidebar({ chats, spacesVersion, activeId, workingId, pinned, unreadOnly, onUnreadOnly, sort, onSort, goal, week, showWeek, litAnim, loading, error, onRetry, onOpen, onMenu, onNew }: {
  chats: ChatSummary[]; spacesVersion: number; activeId: string; workingId: string | null; pinned: string[];
  unreadOnly: boolean; onUnreadOnly: (value: boolean) => void; sort: "recent" | "title"; onSort: (value: "recent" | "title") => void;
  goal: { value: number; max: number }; week: WeekDay[]; showWeek: boolean; litAnim?: boolean; loading: boolean; error: string; onRetry: () => void;
  onOpen: (chat: ChatSummary) => void; onMenu: (chat: ChatSummary, x: number, y: number) => void; onNew: () => void;
}) {
  const [read, setRead] = useState(readMarks);
  const [spaces, setSpaces] = useState<ProjectSpace[]>([]);
  const [metadata, setMetadata] = useState<ThreadMetadata[]>([]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [filterOpen, setFilterOpen] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const glideRef = useRef<HTMLSpanElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<HTMLSpanElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);
  const [ink, setInk] = useState({ x: 0, w: 0 });

  useEffect(() => {
    let live = true;
    void Promise.all([listSpaces(), listThreadMetadata()]).then(([s, m]) => { if (live) { setSpaces(s); setMetadata(m); } }).catch(() => {});
    return () => { live = false; };
  }, [chats, spacesVersion]);
  useEffect(() => {
    const active = chats.find((c) => c.id === activeId);
    if (active && read[active.id] !== active.updatedAt) {
      const next = { ...read, [active.id]: active.updatedAt }; setRead(next); writeMarks(next);
    }
  }, [chats, activeId, read]);
  useEffect(() => {
    if (!filterOpen) return;
    const close = (e: MouseEvent) => { if (!filterRef.current?.contains(e.target as Node)) setFilterOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [filterOpen]);

  const byId = useMemo(() => new Map(metadata.map((item) => [item.id, item])), [metadata]);
  const known = useMemo(() => new Set(spaces.map((s) => s.id)), [spaces]);
  const filtered = useMemo(() => {
    const pin = new Set(pinned);
    return chats.filter((chat) => {
      const preview = byId.get(chat.id)?.preview ?? "";
      return (chat.title !== "Nowa rozmowa" || !!preview) &&
        (!unreadOnly || (chat.id !== activeId && read[chat.id] !== chat.updatedAt));
    }).sort((a, b) => {
      const pa = pin.has(a.id) ? 0 : 1, pb = pin.has(b.id) ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return sort === "title" ? a.title.localeCompare(b.title, "pl") : b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [chats, byId, pinned, unreadOnly, activeId, read, sort]);
  const groups = useMemo(() => [{ id: "", name: "Czaty" }, ...spaces], [spaces]);

  useLayoutEffect(() => {
    const box = tabsRef.current;
    if (!box) return;
    const place = () => {
      const active = box.querySelector<HTMLElement>('button[aria-selected="true"]');
      if (active) setInk({ x: active.offsetLeft, w: active.offsetWidth });
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [unreadOnly]);
  useEffect(() => {
    const place = () => placeGlide(listRef.current, glideRef.current);
    place();
    const ro = new ResizeObserver(place);
    if (listRef.current) ro.observe(listRef.current);
    return () => ro.disconnect();
  }, [filtered, unreadOnly, sort, collapsed, activeId, showWeek]);

  const markAllRead = () => {
    const next = Object.fromEntries(chats.map((chat) => [chat.id, chat.updatedAt]));
    setRead(next); writeMarks(next); setFilterOpen(false);
  };
  const circle = 2 * Math.PI * 15;
  const progress = Math.max(0, Math.min(1, goal.max > 0 ? goal.value / goal.max : goal.value / 10));

  return (
    <aside className="side-in" aria-label="Lista czatów">
      <button className="new-chat" onClick={onNew}><Icon n="plus" />Nowy czat</button>
      <div className="goal">
        <span className="goal-ring" aria-hidden="true">
          <svg viewBox="0 0 34 34"><circle className="r0" cx="17" cy="17" r="15" /><circle className="r1" cx="17" cy="17" r="15" strokeDasharray={circle} strokeDashoffset={circle * (1 - progress)} /></svg>
          <b>{Math.round(progress * 100)}%</b>
        </span>
        <span className="goal-copy"><b>Cel dnia</b><small>{goal.max > 0 ? `${goal.value} z ${goal.max} żądań` : `${goal.value} żądań dziś`}</small></span>
      </div>
      <div className="list-tools">
        <div className="tabs" role="tablist" ref={tabsRef}>
          <span className="ink" ref={inkRef} style={{ width: ink.w, transform: `translateX(${ink.x}px)` }} />
          <button role="tab" aria-selected={!unreadOnly} onClick={() => onUnreadOnly(false)}>Wszystkie</button>
          <button role="tab" aria-selected={unreadOnly} onClick={() => onUnreadOnly(true)}>Nieprzeczytane</button>
        </div>
        <div className="filter-wrap" ref={filterRef}>
          <button className="filter-btn" title="Filtruj i sortuj czaty" aria-label="Filtruj i sortuj czaty" aria-expanded={filterOpen} onClick={() => setFilterOpen((v) => !v)}><Icon n="gear" /></button>
          {filterOpen && <div className="filter-pop">
            <button onClick={() => { onUnreadOnly(false); setFilterOpen(false); }}>Wszystkie {!unreadOnly && <i />}</button>
            <button onClick={() => { onUnreadOnly(true); setFilterOpen(false); }}>Nieprzeczytane {unreadOnly && <i />}</button>
            <button onClick={() => { onSort("recent"); setFilterOpen(false); }}>Ostatnio zmienione {sort === "recent" && <i />}</button>
            <button onClick={() => { onSort("title"); setFilterOpen(false); }}>Alfabetycznie {sort === "title" && <i />}</button>
            <button onClick={markAllRead}>Oznacz wszystkie jako przeczytane</button>
          </div>}
        </div>
      </div>
      <div className="chats" ref={listRef}>
        <span className="glide" ref={glideRef} aria-hidden="true" />
        {loading && <p className="side-empty" role="status">Wczytywanie czatów…</p>}
        {error && <p className="side-empty" role="alert">{error}<button onClick={onRetry}>Ponów</button></p>}
        {!loading && groups.map((group) => {
          const items = filtered.filter((chat) => {
            const space = byId.get(chat.id)?.spaceId;
            return group.id ? space === group.id : !space || !known.has(space);
          });
          if (!items.length && group.id) return null;
          const closed = collapsed.has(group.id);
          return <section className={`folder ${closed ? "closed" : ""}`} key={group.id || "all"}>
            {group.id && <button className="folder-head" aria-expanded={!closed} onClick={() => setCollapsed((current) => {
              const next = new Set(current); if (next.has(group.id)) next.delete(group.id); else next.add(group.id); return next;
            })}><Icon n="chev" /><span>{group.name}</span><small>{items.length}</small></button>}
            <div className="folder-body"><div>
              {items.map((chat) => {
                const unread = chat.id !== activeId && read[chat.id] !== chat.updatedAt;
                const preview = byId.get(chat.id)?.preview ?? "";
                const h = hash(chat.id);
                const current = chat.id === activeId;
                return <button key={chat.id} className={`item ${workingId === chat.id ? "working" : ""}`} title={chat.title}
                  aria-current={current ? "true" : undefined} onClick={() => onOpen(chat)}
                  onContextMenu={(e) => { e.preventDefault(); onMenu(chat, e.clientX, e.clientY); }}>
                  <span className="av" style={{ background: AVATARS[h % AVATARS.length] }}><Glyph n={GLYPH_KEYS[h % GLYPH_KEYS.length]} /></span>
                  <span className="copy">
                    <b className="name">{chat.title}</b>
                    {preview && <span className="prev">{preview}</span>}
                  </span>
                  {pinned.includes(chat.id) && <Icon n="check" className="pin" />}
                  {unread && <i className="dot" />}
                  <time>{shortTime(chat.updatedAt)}</time>
                </button>;
              })}
            </div></div>
          </section>;
        })}
        {!loading && !error && !filtered.length && <p className="side-empty">{unreadOnly ? "Brak nieprzeczytanych czatów." : "Brak czatów."}</p>}
      </div>
      <div className={`side-days ${showWeek ? "" : "hidden"}`} aria-label="Seria dni">
        <div className="week">{week.map((day) => <span key={day.key} className={`${day.on ? "on" : ""} ${day.today ? "today" : ""} ${litAnim && day.today ? "lit-anim" : ""}`} title={day.key}>{day.letter}</span>)}</div>
      </div>
    </aside>
  );
}

/* Panel aktywności */
export function Inspector({ title, messages, busy, usage, onClose }: {
  title: string; messages: Message[]; busy: boolean; usage: UsageSummary; onClose: () => void;
}) {
  const entries = messages.slice(-14).reverse();
  const clock = (value: string) => {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
  };
  return (
    <aside className="inspector-in" aria-label="Aktywność">
      <header><h2>Aktywność</h2><button aria-label="Zamknij panel" title="Zamknij panel" onClick={onClose}><Icon n="x" /></button></header>
      <p className="insp-title">{title}</p>
      <p className="insp-meta">{busy ? "Agent pracuje…" : `${messages.length} wiadomości`} · {usage.todayRequests} żądań dziś</p>
      {!entries.length ? <p className="act-empty">Po wysłaniu zadania pojawią się tu wiadomości, godziny i wybrany model.</p> : (
        <div className="act-list">
          {entries.map((message) => <article className="act" key={message.id}>
            <i />
            <div>
              <p>{message.content || (message.done ? "Brak treści" : "Generowanie odpowiedzi…")}</p>
              <small><time>{clock(message.createdAt)}</time><b>{message.role === "user" ? "Ty" : message.modelId || "Asystent"}</b></small>
            </div>
          </article>)}
        </div>
      )}
    </aside>
  );
}

/* Dock */
export function Dock({ view, home, onHome, onNew, onSearch, onUpdates, onProfile, onLimits, updatesDot, initials, limits }: {
  view: ViewKey; home: boolean; onHome: () => void; onNew: () => void; onSearch: () => void;
  onUpdates: () => void; onProfile: () => void; onLimits: () => void; updatesDot: boolean; initials: string;
  limits: { today: number; outer: number; inner: number };
}) {
  const dockRef = useRef<HTMLElement>(null);
  const numberRef = useRef<HTMLElement>(null);
  const prevLabel = useRef("");
  const label = String(limits.today);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dock = dockRef.current;
    if (!dock) return;
    return dockMagnify(dock);
  }, []);
  useEffect(() => {
    popIn(numberRef.current, label, prevLabel.current);
    prevLabel.current = label;
  }, [label]);
  const outer = Math.max(0, Math.min(1, limits.outer));
  const inner = Math.max(0, Math.min(1, limits.inner));
  const R1 = 15.9, R2 = 11.5;
  const C1 = 2 * Math.PI * R1, C2 = 2 * Math.PI * R2;
  return (
    <nav className="dock" ref={dockRef} aria-label="Nawigacja główna">
      <button className="dock-item" aria-current={home ? "page" : undefined} aria-label="Start" onClick={onHome}><DockIcon n="home" /><span className="tip">Start</span></button>
      <button className="dock-item" aria-label="Nowy agent" onClick={onNew}><DockIcon n="bot" /><span className="tip">Nowy agent</span></button>
      <button className="dock-item" aria-label="Szukaj" onClick={onSearch}><DockIcon n="search" /><span className="tip">Szukaj</span></button>
      <span className="dock-sep" aria-hidden="true" />
      <button className="dock-item" aria-label={`Limity: ${limits.today} żądań dziś`} onClick={onLimits} onMouseEnter={() => popIn(numberRef.current, label, "")}>
        <span className="rings">
          <svg viewBox="0 0 36 36" aria-hidden="true">
            <circle className="r0" cx="18" cy="18" r={R1} /><circle className="r1" cx="18" cy="18" r={R1} strokeDasharray={C1} strokeDashoffset={C1 * (1 - outer)} />
            <circle className="r2" cx="18" cy="18" r={R2} /><circle className="r3" cx="18" cy="18" r={R2} strokeDasharray={C2} strokeDashoffset={C2 * (1 - inner)} />
          </svg>
          <b ref={numberRef} />
        </span>
        <span className="tip">Limity</span>
      </button>
      <button className="dock-item" aria-current={view === "updates" ? "page" : undefined} aria-label={updatesDot ? "Aktualizacje (nowe)" : "Aktualizacje"} onClick={onUpdates}>
        <DockIcon n="redo" />{updatesDot && <i className="dock-dot" />}<span className="tip">Aktualizacje</span>
      </button>
      <button className="dock-item" aria-current={view === "profile" ? "page" : undefined} aria-label="Profil" onClick={onProfile}>
        <span className="ini">{initials}</span><span className="tip">Profil</span>
      </button>
    </nav>
  );
}
