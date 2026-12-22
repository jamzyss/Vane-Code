import { useEffect, useRef, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowLeft, ArrowRight, ChevronDown, ChevronRight, CircleHelp, Columns2,
  Folder, ListFilter, Minus, MoreHorizontal,
  PanelLeft, PanelRight, Plus, Search, Settings, Square, Wrench, X,
  Bot, Braces, Gauge, RefreshCw, Users, ClipboardCheck, Home, Activity,
} from "lucide-react";
import vaneIcon from "../../assets/vane-icon.png";
import { isNative, listSpaces, listThreadMetadata, type ProjectSpace, type ThreadMetadata } from "../../lib/bridge";
import type { ChatSummary, ViewKey } from "../../lib/types";

export type RailMode = "threads" | "tools" | "logs" | "inbox";
type WindowAction = "drag" | "minimize" | "maximize" | "close";
const windowAction = (action: WindowAction) => {
  if (isNative) void invoke("window_action", { action }).catch(() => {});
};

export function TitleBar({ title, tabOpen, canBack, canForward, sidebarOpen, panelOpen,
  mode, onMode, onBack, onForward, onSidebar, onPanel, onCloseTab }: {
  title: string; tabOpen: boolean; canBack: boolean; canForward: boolean; sidebarOpen: boolean; panelOpen: boolean;
  mode: "code" | "chat"; onMode: (mode: "code" | "chat") => void;
  onBack: () => void; onForward: () => void; onSidebar: () => void; onPanel: () => void; onCloseTab: () => void;
}) {
  const mac = /Mac|iPhone|iPad/.test(navigator.platform);
  const controls = <div className={`window-controls ${mac ? "mac-controls" : ""}`}>
    <button aria-label="Minimalizuj okno" title="Minimalizuj" onClick={() => windowAction("minimize")}><Minus size={14} /></button>
    <button aria-label="Maksymalizuj okno" title="Maksymalizuj" onClick={() => windowAction("maximize")}><Square size={12} /></button>
    <button className="window-close" aria-label="Zamknij okno" title="Zamknij" onClick={() => windowAction("close")}><X size={15} /></button>
  </div>;
  return <header className="workspace-titlebar" data-tauri-drag-region
    onMouseDown={e => { if (e.button === 0 && !(e.target as HTMLElement).closest("button")) { e.preventDefault(); windowAction("drag"); } }}
    onDoubleClick={e => { if (!(e.target as HTMLElement).closest("button")) windowAction("maximize"); }}>
    {mac && controls}
    <div className="title-brand"><img src={vaneIcon} alt="" /><span>Vane Code</span></div>
    <div className="title-divider" />
    <div className="title-nav">
      <button title="Wstecz" aria-label="Wstecz" disabled={!canBack} onClick={onBack}><ArrowLeft size={15} /></button>
      <button title="Dalej" aria-label="Dalej" disabled={!canForward} onClick={onForward}><ArrowRight size={15} /></button>
    </div>
    <div className="title-mode" role="group" aria-label="Tryb pracy">
      <button className={mode === "code" ? "active" : ""} aria-pressed={mode === "code"} onClick={() => onMode("code")}><Braces size={13} />Code</button>
      <button className={mode === "chat" ? "active" : ""} aria-pressed={mode === "chat"} onClick={() => onMode("chat")}><Bot size={13} />Chat</button>
    </div>
    <button className={sidebarOpen ? "pressed" : ""} title="Pokaż lub ukryj pasek boczny" aria-label="Pasek boczny" aria-pressed={sidebarOpen} onClick={onSidebar}><PanelLeft size={16} /></button>
    <button className={panelOpen ? "pressed" : ""} title="Pokaż lub ukryj panel szczegółów" aria-label="Panel szczegółów" aria-pressed={panelOpen} onClick={onPanel}><PanelRight size={16} /></button>
    <div className="title-tab-slot">
      {tabOpen && <div className="title-tab"><span className="tab-dot" /><span className="truncate">{title}</span>
        <button aria-label="Zamknij kartę" title="Zamknij kartę" onClick={onCloseTab}><X size={13} /></button></div>}
    </div>
    {!mac && controls}
  </header>;
}

export function IconRail({ mode, unread, initials, onMode, onHelp, onSettings, onProfile, onUpdates, onNew, onSearch, onActivity }: {
  mode: RailMode; unread: number; initials: string;
  onMode: (mode: RailMode) => void; onHelp: () => void; onSettings: () => void; onProfile: () => void; onUpdates: () => void;
  onNew: () => void; onSearch: () => void; onActivity: () => void;
}) {
  const railRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const rail = railRef.current;
    if (!rail || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let pointerX: number | null = null; let frame = 0;
    const items = [...rail.querySelectorAll<HTMLElement>("button")]; const sizes = items.map(() => 44);
    const tick = () => {
      let moving = false;
      items.forEach((item, index) => {
        const bounds = item.getBoundingClientRect();
        const distance = pointerX === null ? 130 : Math.abs(pointerX - bounds.left - bounds.width / 2);
        const target = 44 + 32 * Math.pow(Math.max(0, 1 - distance / 130), 1.6);
        sizes[index] += (target - sizes[index]) * .25;
        item.style.setProperty("--dock-size", `${sizes[index]}px`);
        if (Math.abs(target - sizes[index]) > .3) moving = true;
      });
      frame = moving ? requestAnimationFrame(tick) : 0;
    };
    const move = (event: PointerEvent) => { if (event.pointerType === "touch") return; pointerX = event.clientX; if (!frame) frame = requestAnimationFrame(tick); };
    const leave = () => { pointerX = null; if (!frame) frame = requestAnimationFrame(tick); };
    rail.addEventListener("pointermove", move); rail.addEventListener("pointerleave", leave);
    return () => { rail.removeEventListener("pointermove", move); rail.removeEventListener("pointerleave", leave); if (frame) cancelAnimationFrame(frame); };
  }, []);
  const items = [
    { label: "Rozmowy", icon: <Home size={18} />, action: () => onMode("threads"), active: mode === "threads" },
    { label: "Narzędzia", icon: <Wrench size={18} />, action: () => onMode("tools"), active: mode === "tools" },
    { label: "Nowy agent", icon: <Bot size={18} />, action: onNew, active: false },
    { label: "Szukaj", icon: <Search size={18} />, action: onSearch, active: false },
    { label: "Aktywność", icon: <Activity size={18} />, action: onActivity, active: false },
    { label: "Aktualizacje", icon: <RefreshCw size={17} />, action: onUpdates, active: mode === "logs" },
    { label: "Ustawienia", icon: <Settings size={18} />, action: onSettings, active: false },
  ];
  return <nav ref={railRef} className="icon-rail" aria-label="Nawigacja główna">
    {items.map(item => <button key={item.label} className={item.active ? "active" : ""} title={item.label} aria-label={item.label}
      aria-current={item.active ? "page" : undefined} onClick={item.action}>{item.icon}</button>)}
    <button title="Profil" aria-label="Profil" className={mode === "inbox" ? "active" : ""} onClick={onProfile}><span className="rail-avatar">{initials}</span></button>
    {unread > 0 && <span className="dock-unread" aria-label={`${unread} nieprzeczytanych rozmów`}>{unread}</span>}
    <button className="dock-help" title="Pomoc" aria-label="Pomoc" onClick={onHelp}><CircleHelp size={17} /></button>
  </nav>;
}

const toolViews: { view: ViewKey; label: string; icon: ReactNode }[] = [
  { view: "memory", label: "Pamięć projektu", icon: <Folder size={16} /> },
  { view: "teams", label: "Zespoły agentów", icon: <Users size={16} /> },
  { view: "mcp", label: "Integracje MCP", icon: <Wrench size={16} /> },
];
const logViews: { view: ViewKey; label: string; icon: ReactNode }[] = [
  { view: "review", label: "Przegląd wydania", icon: <ClipboardCheck size={16} /> },
  { view: "ranking", label: "Ranking modeli", icon: <Gauge size={16} /> },
  { view: "updates", label: "Aktualizacje", icon: <RefreshCw size={16} /> },
];
function shortTime(value: string) {
  const date = new Date(value), now = new Date();
  if (Number.isNaN(date.getTime())) return "";
  const hours = Math.floor(Math.max(0, now.getTime() - date.getTime()) / 3_600_000);
  if (hours < 1) return "teraz";
  if (hours < 24) return `${hours} h`;
  const days = Math.floor(hours / 24);
  return `${days} d`;
}
function readMarks(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem("vane-code.thread-read.v1") ?? "{}"); } catch { return {}; }
}
function writeMarks(marks: Record<string, string>) {
  try { localStorage.setItem("vane-code.thread-read.v1", JSON.stringify(marks)); } catch { /* Local storage may be unavailable. */ }
}

export function ThreadList({ chats, spaces, metadata, read, activeId, query, unreadOnly, sort, onOpen, onManage }: {
  chats: ChatSummary[]; spaces: ProjectSpace[]; metadata: ThreadMetadata[]; read: Record<string, string>;
  activeId: string; query: string; unreadOnly: boolean; sort: "recent" | "title";
  onOpen: (chat: ChatSummary) => void; onManage: (chat: ChatSummary) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const byId = new Map(metadata.map(item => [item.id, item]));
  const filtered = chats.filter(chat => {
    const preview = byId.get(chat.id)?.preview ?? "";
    return (chat.title !== "Nowa rozmowa" || !!preview) &&
      (!unreadOnly || (chat.id !== activeId && read[chat.id] !== chat.updatedAt)) &&
      (!query || `${chat.title} ${preview}`.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  }).sort((a, b) => sort === "title" ? a.title.localeCompare(b.title, "pl") : b.updatedAt.localeCompare(a.updatedAt));
  const groups = [{ id: "", name: "Bez folderu" }, ...spaces];
  const known = new Set(spaces.map(s => s.id));
  return <div className="thread-list">
    {groups.map(group => {
      const items = filtered.filter(chat => {
        const space = byId.get(chat.id)?.spaceId;
        return group.id ? space === group.id : !space || !known.has(space);
      });
      if (!items.length && query) return null;
      const closed = collapsed.has(group.id);
      return <section className="thread-group" key={group.id}>
        <button className="group-heading" aria-expanded={!closed} onClick={() => setCollapsed(current => {
          const next = new Set(current); if (next.has(group.id)) next.delete(group.id); else next.add(group.id); return next;
        })}>
          {closed ? <ChevronRight size={13} /> : <ChevronDown size={13} />}
          <span>{group.name}</span><small>{items.length}</small>
        </button>
        {!closed && items.map(chat => {
          const unread = chat.id !== activeId && read[chat.id] !== chat.updatedAt;
          return <div className={`thread-row ${chat.id === activeId ? "selected" : ""}`} key={chat.id}>
            <button className="thread-open" title={chat.title} onClick={() => onOpen(chat)} aria-current={chat.id === activeId ? "true" : undefined}>
              <span className="thread-copy"><span className="thread-line"><b className="truncate">{chat.title}</b><time>{shortTime(chat.updatedAt)}</time></span></span>{unread && <i className="unread-dot" />}
            </button>
            <button className="thread-more" title="Zarządzaj rozmową" aria-label={`Zarządzaj: ${chat.title}`} onClick={() => onManage(chat)}><MoreHorizontal size={15} /></button>
          </div>;
        })}
      </section>;
    })}
    {!filtered.length && <p className="sidebar-empty">{unreadOnly ? "Brak nieprzeczytanych rozmów." : "Brak rozmów."}</p>}
  </div>;
}

export function Sidebar({ mode, chats, activeId, view, busy, refreshKey, onOpen, onManage, onNew, onProject, onSearch, onView, onUnreadCount, onTheme }: {
  mode: RailMode; chats: ChatSummary[]; activeId: string; view: ViewKey; busy: boolean; refreshKey: number;
  onOpen: (chat: ChatSummary) => void; onManage: (chat: ChatSummary) => void; onNew: () => void;
  onProject: () => void; onSearch: () => void;
  onView: (view: ViewKey) => void; onUnreadCount: (count: number) => void; onTheme: () => void;
}) {
  const query = "";
  const [unreadOnly, setUnreadOnly] = useState(mode === "inbox");
  const [sort, setSort] = useState<"recent" | "title">("recent");
  const [menu, setMenu] = useState(false);
  const [read, setRead] = useState(readMarks);
  const [spaces, setSpaces] = useState<ProjectSpace[]>([]);
  const [metadata, setMetadata] = useState<ThreadMetadata[]>([]);
  const [sidebarLoading, setSidebarLoading] = useState(true);
  const [sidebarError, setSidebarError] = useState("");
  const [sidebarRetry, setSidebarRetry] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setUnreadOnly(mode === "inbox"); setMenu(false); }, [mode]);
  useEffect(() => {
    let live = true;
    if (!busy) {
      setSidebarLoading(true); setSidebarError("");
      void Promise.all([listSpaces(), listThreadMetadata()]).then(([s, m]) => {
        if (live) { setSpaces(s); setMetadata(m); }
      }).catch(error => { if (live) setSidebarError(error instanceof Error ? error.message : "Nie udało się wczytać listy rozmów."); })
        .finally(() => { if (live) setSidebarLoading(false); });
    }
    return () => { live = false; };
  }, [chats, busy, sidebarRetry, refreshKey]);
  useEffect(() => {
    const active = chats.find(c => c.id === activeId);
    if (active && read[active.id] !== active.updatedAt) {
      const next = { ...read, [active.id]: active.updatedAt }; setRead(next); writeMarks(next);
    }
  }, [chats, activeId, read]);
  useEffect(() => { onUnreadCount(chats.filter(c => c.id !== activeId && read[c.id] !== c.updatedAt).length); }, [chats, activeId, read, onUnreadCount]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("mousedown", close); return () => document.removeEventListener("mousedown", close);
  }, [menu]);
  if (mode === "tools" || mode === "logs") return <aside className="workspace-sidebar">
    <div className="sidebar-caption">{mode === "tools" ? "Narzędzia" : "Dziennik i wydania"}</div>
    <div className="workspace-menu">{(mode === "tools" ? toolViews : logViews).map(item =>
      <button key={item.view} className={view === item.view ? "selected" : ""} onClick={() => onView(item.view)}>{item.icon}{item.label}</button>)}
      <button onClick={onTheme}><Columns2 size={16} />Zmień motyw</button>
    </div>
  </aside>;
  return <aside className="workspace-sidebar">
    <div className="sidebar-quick-actions">
      <button onClick={onNew}><Plus size={15} />Nowa rozmowa</button>
      <button onClick={onProject}><Folder size={15} />Nowy projekt</button>
      <button onClick={onSearch}><Search size={15} />Szukaj</button>
    </div>
    <div className="sidebar-search-row">
      <div className="filter-menu-wrap" ref={menuRef}><button className="sidebar-filter-button" title="Filtry rozmów" aria-label="Filtry rozmów" aria-expanded={menu} onClick={() => setMenu(!menu)}><ListFilter size={15} />{unreadOnly ? "Nieprzeczytane" : "Wszystkie"}</button>
        {menu && <div className="workspace-popover">
          <button onClick={() => { setUnreadOnly(false); setMenu(false); }}>Wszystkie { !unreadOnly && "✓"}</button>
          <button onClick={() => { setUnreadOnly(true); setMenu(false); }}>Nieprzeczytane { unreadOnly && "✓"}</button>
          <button onClick={() => { setSort("recent"); setMenu(false); }}>Ostatnio zmienione {sort === "recent" && "✓"}</button>
          <button onClick={() => { setSort("title"); setMenu(false); }}>Alfabetycznie {sort === "title" && "✓"}</button>
          <button onClick={() => { const next = Object.fromEntries(chats.map(c => [c.id, c.updatedAt])); setRead(next); writeMarks(next); setMenu(false); }}>Oznacz wszystkie jako przeczytane</button>
        </div>}
      </div>
    </div>
    {sidebarLoading && <p className="sidebar-empty" role="status">Wczytywanie rozmów…</p>}
    {sidebarError && <p className="sidebar-empty" role="alert">{sidebarError}<button onClick={() => setSidebarRetry(value => value + 1)}>Ponów</button></p>}
    <ThreadList chats={chats} spaces={spaces} metadata={metadata} read={read} activeId={activeId} query={query.trim()}
      unreadOnly={unreadOnly} sort={sort} onOpen={onOpen} onManage={onManage} />
  </aside>;
}

export function SidebarResize({ width, onWidth }: { width: number; onWidth: (width: number) => void }) {
  const start = useRef<{ x: number; width: number } | null>(null);
  return <div className="sidebar-resize" role="separator" aria-label="Szerokość paska bocznego" aria-orientation="vertical"
    aria-valuemin={230} aria-valuemax={420} aria-valuenow={width} tabIndex={0}
    onPointerDown={e => { start.current = { x: e.clientX, width }; e.currentTarget.setPointerCapture(e.pointerId); }}
    onPointerMove={e => { if (start.current) onWidth(Math.max(230, Math.min(420, start.current.width + e.clientX - start.current.x))); }}
    onPointerUp={() => { start.current = null; }} onLostPointerCapture={() => { start.current = null; }}
    onKeyDown={e => { if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); onWidth(Math.max(230, Math.min(420, width + (e.key === "ArrowLeft" ? -10 : 10)))); } }} />;
}

export function ChatCanvas({ empty, children, emptyContent }: { empty: boolean; children: ReactNode; emptyContent?: ReactNode }) {
  return <div className="chat-canvas">
    {empty ? emptyContent ?? <div className="canvas-empty"><img src={vaneIcon} alt="" /><h1>W czym mogę pomóc?</h1></div> : children}
  </div>;
}
