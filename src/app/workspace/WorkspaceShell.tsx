import { useEffect, useRef, useState, type ReactNode } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowLeft, ArrowRight, ChevronDown, ChevronRight, CircleHelp, Columns2,
  Folder, FolderOpen, Inbox, Layers3, ListFilter, Minus, MoreHorizontal,
  PanelLeft, PanelRight, Plus, Search, Settings, Square, ScrollText, Wrench, X,
  Activity, Bot, Braces, Palette, Sparkles, Gauge, RefreshCw, Users, ClipboardCheck,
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

const railItems: { mode: RailMode; label: string; icon: ReactNode }[] = [
  { mode: "threads", label: "Obszar roboczy", icon: <Layers3 size={19} /> },
  { mode: "tools", label: "Narzędzia", icon: <Wrench size={19} /> },
  { mode: "logs", label: "Dziennik i wydania", icon: <ScrollText size={19} /> },
  { mode: "inbox", label: "Nieprzeczytane", icon: <Inbox size={19} /> },
];
export function IconRail({ mode, unread, initials, color, connected, onMode, onHelp, onSettings, onProfile, onUpdates }: {
  mode: RailMode; unread: number; initials: string; color?: string; connected: boolean;
  onMode: (mode: RailMode) => void; onHelp: () => void; onSettings: () => void; onProfile: () => void; onUpdates: () => void;
}) {
  return <nav className="icon-rail" aria-label="Nawigacja główna">
    <div className="rail-main">{railItems.map(item => <button key={item.mode} title={item.label} aria-label={item.label}
      aria-current={mode === item.mode ? "page" : undefined} className={mode === item.mode ? "active" : ""}
      onClick={() => onMode(item.mode)}>{item.icon}{item.mode === "inbox" && unread > 0 && <i className="rail-badge" />}</button>)}</div>
    <div className="rail-bottom">
      <button title={connected ? "Dostawcy połączeni" : "Status aktualizacji"} aria-label="Aktualizacje" onClick={onUpdates}>
        <span className={`status-ring ${connected ? "connected" : ""}`} /></button>
      <button title="Pomoc" aria-label="Pomoc" onClick={onHelp}><CircleHelp size={18} /></button>
      <button title="Ustawienia" aria-label="Ustawienia" onClick={onSettings}><Settings size={18} /></button>
      <button title="Profil" aria-label="Profil" onClick={onProfile}><span className="rail-avatar" style={{ backgroundColor: color }}>{initials}</span></button>
    </div>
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
const avatarIcons = [Bot, Braces, Palette, Sparkles, Layers3];
function ThreadAvatar({ id }: { id: string }) {
  const index = [...id].reduce((n, c) => n + c.charCodeAt(0), 0) % avatarIcons.length;
  const Icon = avatarIcons[index];
  return <span className={`thread-avatar avatar-${index}`}><Icon size={16} strokeWidth={1.7} /></span>;
}
function shortTime(value: string) {
  const date = new Date(value), now = new Date();
  if (Number.isNaN(date.getTime())) return "";
  return date.toDateString() === now.toDateString()
    ? date.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })
    : date.toLocaleDateString("pl-PL", { day: "numeric", month: "short" });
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
    return (!unreadOnly || (chat.id !== activeId && read[chat.id] !== chat.updatedAt)) &&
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
          {closed ? <Folder size={14} /> : <FolderOpen size={14} />}<span>{group.name}</span><small>{items.length}</small>
        </button>
        {!closed && items.map(chat => {
          const unread = chat.id !== activeId && read[chat.id] !== chat.updatedAt;
          const preview = byId.get(chat.id)?.preview?.replace(/\s+/g, " ").trim() || "Brak wiadomości";
          return <div className={`thread-row ${chat.id === activeId ? "selected" : ""}`} key={chat.id}>
            <button className="thread-open" onClick={() => onOpen(chat)} aria-current={chat.id === activeId ? "true" : undefined}>
              <ThreadAvatar id={chat.id} /><span className="thread-copy">
                <span className="thread-line"><b className="truncate">{chat.title}</b><time>{shortTime(chat.updatedAt)}</time></span>
                <span className="thread-preview truncate">{preview}</span>
              </span>{unread && <i className="unread-dot" />}
            </button>
            <button className="thread-more" title="Zarządzaj rozmową" aria-label={`Zarządzaj: ${chat.title}`} onClick={() => onManage(chat)}><MoreHorizontal size={15} /></button>
          </div>;
        })}
      </section>;
    })}
    {!filtered.length && groups.length === 0 && <p className="sidebar-empty">{unreadOnly ? "Brak nieprzeczytanych rozmów." : "Brak pasujących rozmów."}</p>}
  </div>;
}

export function Sidebar({ mode, chats, activeId, view, busy, onOpen, onManage, onNew, onProject, onSearch, onProfile, onSettings, onView, onUnreadCount, onTheme }: {
  mode: RailMode; chats: ChatSummary[]; activeId: string; view: ViewKey; busy: boolean;
  onOpen: (chat: ChatSummary) => void; onManage: (chat: ChatSummary) => void; onNew: () => void;
  onProject: () => void; onSearch: () => void; onProfile: () => void; onSettings: () => void;
  onView: (view: ViewKey) => void; onUnreadCount: (count: number) => void; onTheme: () => void;
}) {
  const [query, setQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(mode === "inbox");
  const [sort, setSort] = useState<"recent" | "title">("recent");
  const [menu, setMenu] = useState(false);
  const [read, setRead] = useState(readMarks);
  const [spaces, setSpaces] = useState<ProjectSpace[]>([]);
  const [metadata, setMetadata] = useState<ThreadMetadata[]>([]);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setUnreadOnly(mode === "inbox"); setMenu(false); }, [mode]);
  useEffect(() => {
    let live = true;
    if (!busy) void Promise.all([listSpaces(), listThreadMetadata()]).then(([s, m]) => {
      if (live) { setSpaces(s); setMetadata(m); }
    }).catch(() => {});
    return () => { live = false; };
  }, [chats, busy]);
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
      <button className="quick-primary" onClick={onNew}><Plus size={15} />Nowa rozmowa</button>
      <button onClick={onProject}><Folder size={15} />Nowy projekt</button>
      <button onClick={onSearch}><Search size={15} />Szukaj</button>
    </div>
    <div className="sidebar-usage"><span className="usage-spark"><Activity size={13} /></span><span><b>Aktywność lokalna</b><small>Dzisiejsze żądania · {chats.length} rozmów</small></span><span className="usage-meter"><i /></span></div>
    <div className="sidebar-search-row">
      <label className="sidebar-search"><Search size={16} /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Szukaj rozmów…" aria-label="Szukaj rozmów" /></label>
      <button className="sidebar-square" title="Nowa rozmowa" aria-label="Nowa rozmowa" onClick={onNew}><Plus size={18} /></button>
    </div>
    <div className="sidebar-filters">
      <div className="filter-tabs"><button className={!unreadOnly ? "active" : ""} onClick={() => setUnreadOnly(false)}>Wszystkie</button>
        <button className={unreadOnly ? "active" : ""} onClick={() => setUnreadOnly(true)}>Nieprzeczytane</button></div>
      <div className="filter-menu-wrap" ref={menuRef}><button className="sidebar-square" title="Sortowanie i filtry" aria-label="Sortowanie i filtry" aria-expanded={menu} onClick={() => setMenu(!menu)}><ListFilter size={16} /></button>
        {menu && <div className="workspace-popover">
          <button onClick={() => { setSort("recent"); setMenu(false); }}>Ostatnio zmienione {sort === "recent" && "✓"}</button>
          <button onClick={() => { setSort("title"); setMenu(false); }}>Alfabetycznie {sort === "title" && "✓"}</button>
          <button onClick={() => { const next = Object.fromEntries(chats.map(c => [c.id, c.updatedAt])); setRead(next); writeMarks(next); setMenu(false); }}>Oznacz wszystkie jako przeczytane</button>
        </div>}
      </div>
    </div>
    <ThreadList chats={chats} spaces={spaces} metadata={metadata} read={read} activeId={activeId} query={query.trim()}
      unreadOnly={unreadOnly} sort={sort} onOpen={onOpen} onManage={onManage} />
    <div className="sidebar-footer">
      <div className="sidebar-week" aria-label="Aktywność w ostatnim tygodniu">{"Pn Wt Śr Cz Pt So Nd".split(" ").map((day, i) => <span key={day} className={i < Math.min(chats.length, 7) ? "on" : ""} title={day}>{day.slice(0, 1)}</span>)}</div>
      <button className="sidebar-profile" onClick={onProfile}><span className="rail-avatar">VC</span><span><b>Profil</b><small>Dane na tym urządzeniu</small></span><ChevronRight size={14} /></button>
      <button className="sidebar-action" onClick={onSettings}><Settings size={15} />Ustawienia i dostawcy<ArrowRight size={14} /></button>
    </div>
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
