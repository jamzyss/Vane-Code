import { AnimatePresence, motion } from "framer-motion";
import { Activity, ArrowRight, Bot, Check, ChevronDown, CircleHelp, Cpu, ExternalLink, FileText, Plus, Search, ImagePlus, MessageSquare, ShieldCheck, Sparkles, X, Flame, RefreshCw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { TeamRunner } from "./TeamRunner";
import { TitleBar, IconRail, Sidebar, SidebarResize, ChatCanvas, type RailMode } from "./workspace/WorkspaceShell";
import { Composer } from "./workspace/Composer";
import { MemoryView } from "./MemoryView";
import { RankingView } from "./RankingView";
import { McpView } from "./McpView";
import { ReviewView } from "./ReviewView";
import { ProfileView } from "./ProfileView";
import { UpdatesView } from "./UpdatesView";
import { getProfile, getProfileStats, getActivityHeatmap, updateProfile, type LocalProfile, type ProfileStats, type UsageDay } from "../lib/localSettings";
import { conversationMarkdown } from "../lib/conversationMarkdown";
import { readUiPreferences, writeUiPreferences } from "../lib/preferences";
import {
  assignChatSpace, createSpace, getChatSpace, beginProviderLogin, getOpenCodePath, saveOpenCodePath, getOpenCodeUrl, saveOpenCodeUrl, launchOpenCode, callMcpTool, chooseWinner, compareMessage, createChat, deleteChat, deleteRole, generateImage, generatedImageUrl, getMessages, getOllamaUrl, getProviders, getUsageSummary, isNative, listChats, listMcpServers, listModels, listRoles, removeApiKey, renameChat, searchChats,
  registerLocalModels, stopGeneration, saveApiKey, saveOllamaUrl, saveRole, sendMessage,
  getCodeProject, setCodeProject,
} from "../lib/bridge";
import type { AgentRole, ChatDelta, ChatSummary, Message, ModelOption, ProviderStatus, UsageSummary, ViewKey } from "../lib/types";
import vaneIcon from "../assets/vane-icon.png";

const emptyChat: ChatSummary = { id: "demo-1", title: "Nowa rozmowa", updatedAt: new Date().toISOString() };
const codeStarters = [
  ["Strona WWW", "Zbuduj prostą stronę dla mojego projektu: nagłówek, opis i przycisk."],
  ["Narzędzie w terminalu", "Napisz narzędzie wiersza poleceń, które porządkuje pliki w folderze."],
  ["Aplikacja webowa", "Zaprojektuj i zbuduj aplikację webową z panelem i listą zadań."],
  ["Gra w Robloxie", "Stwórz w Robloxie system zwierzaków z zapisem ekwipunku."],
  ["Serwer MCP", "Zbuduj serwer MCP, który łączy agenta z moim API."],
];
const chatStarters = ["Pomóż mi wymyślić mechanikę gry", "Oceń mój pomysł na aplikację", "Wytłumacz mi ten błąd", "Ułóż plan na dziś"];

export function App() {
  const [preferences, setPreferences] = useState(readUiPreferences);
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [startupLoading, setStartupLoading] = useState(true);
  const [startupError, setStartupError] = useState("");
  const [activeChat, setActiveChat] = useState<ChatSummary>(emptyChat);
  const [messages, setMessages] = useState<Message[]>([]);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [view, setView] = useState<ViewKey>("chat");
  const [workspaceMode, setWorkspaceMode] = useState<"code" | "chat">("code");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsProvider = "ollama";
  const [projectOpen, setProjectOpen] = useState(false);
  const [selfProjectOpen, setSelfProjectOpen] = useState(false);
  const [selfProjectPath, setSelfProjectPath] = useState("");
  const [spacesVersion, setSpacesVersion] = useState(0);
  const [localProfile, setLocalProfile] = useState<LocalProfile | null>(null);
  const [profileStats, setProfileStats] = useState<ProfileStats | null>(null);
  const [activityDays, setActivityDays] = useState<UsageDay[]>([]);
  const [profileDataError, setProfileDataError] = useState("");
  useEffect(() => {
    let active = true;
    void getProfile().then(async (profile) => {
      if (profile.name === "Profil lokalny" && preferences.displayName.trim()) {
        const name = preferences.displayName.trim().slice(0, 60);
        const initials = name.split(/\s+/).slice(0, 2).map(part => part[0].toLocaleUpperCase()).join("");
        profile = await updateProfile({ ...profile, name, initials });
      }
      if (active) setLocalProfile(profile);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  useEffect(() => { void getCodeProject().then(setSelfProjectPath).catch(() => {}); }, []);
  const [helpOpen, setHelpOpen] = useState(false);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [returnToOnboarding, setReturnToOnboarding] = useState(false);
  const [routeOpen, setRouteOpen] = useState<string | null>(null);
  const darkMode = preferences.theme === "dark";
  const setDarkMode = (dark: boolean) => setPreferences((current) => ({ ...current, theme: dark ? "dark" : "light", followSystem: false }));
  useEffect(() => {
    if (!preferences.followSystem) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setPreferences(current => ({ ...current, theme: media.matches ? "dark" : "light" }));
    sync(); media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [preferences.followSystem]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(292);
  const [panelOpen, setPanelOpen] = useState(true);
  const [railMode, setRailMode] = useState<RailMode>("threads");
  const [unreadCount, setUnreadCount] = useState(0);
  const [tabOpen, setTabOpen] = useState(true);
  const history = useRef<{ view: ViewKey; chat: ChatSummary }[]>([]);
  const historyPosition = useRef(-1);
  const restoringHistory = useRef(false);
  const [historyIndex, setHistoryIndex] = useState(-1);
  useEffect(() => {
    if (view !== "chat") setTabOpen(true);
    if (restoringHistory.current) { restoringHistory.current = false; return; }
    const entries = history.current;
    const current = entries[historyPosition.current];
    if (current?.view === view && current.chat.id === activeChat.id) return;
    entries.splice(historyPosition.current + 1);
    entries.push({ view, chat: activeChat });
    historyPosition.current = entries.length - 1;
    setHistoryIndex(historyPosition.current);
  }, [view, activeChat.id]);
  const moveHistory = (direction: -1 | 1) => {
    const index = historyPosition.current + direction;
    const entry = history.current[index];
    if (!entry) return;
    restoringHistory.current = true;
    historyPosition.current = index; setHistoryIndex(index);
    const chat = chats.find(c => c.id === entry.chat.id) ?? entry.chat;
    activeChatIdRef.current = chat.id;
    setActiveChat(chat); setView(entry.view); setTabOpen(true);
    if (entry.view === "chat") {
      setRailMode("threads");
      void getMessages(chat.id).then(result => { if (activeChatIdRef.current === chat.id) setMessages(result); });
    }
  };
  const [searchOpen, setSearchOpen] = useState(false);
  const [managingChat, setManagingChat] = useState<ChatSummary | null>(null);
  const [compareMode, setCompareMode] = useState(false);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [selectedModel, setSelectedModel] = useState<ModelOption | null>(null);
  const [compareModel, setCompareModel] = useState<ModelOption | null>(null);
  const [modelPicker, setModelPicker] = useState<"primary" | "compare" | null>(null);
  const [mcpPicker, setMcpPicker] = useState(false);
  const [mcpIds, setMcpIds] = useState<string[]>([]);
  const [roles, setRoles] = useState<AgentRole[]>([]);
  const [usage, setUsage] = useState<UsageSummary>({ totalRequests: 0, localRequests: 0, todayRequests: 0 });
  useEffect(() => {
    let active = true;
    void Promise.all([getProfileStats(), getActivityHeatmap()]).then(([stats, days]) => {
      if (active) { setProfileStats(stats); setActivityDays(days); setProfileDataError(""); }
    }).catch(error => { if (active) setProfileDataError(error instanceof Error ? error.message : "Statystyki są niedostępne."); });
    return () => { active = false; };
  }, [usage.totalRequests]);
  const [activeRole, setActiveRole] = useState<AgentRole | null>(null);
  const [busy, setBusy] = useState(false);
  const [canStop, setCanStop] = useState(false);
  const generationChat = useRef<string | null>(null);
  const stopRequested = useRef(false);
  const stop = async () => {
    if (!generationChat.current) return;
    stopRequested.current = true;
    setCanStop(false);
    try { await stopGeneration(generationChat.current); }
    catch { setNotice("Nie udało się zatrzymać odpowiedzi."); setCanStop(true); }
  };
  const [notice, setNotice] = useState("");
  const [draftPrompt, setDraftPrompt] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const activeChatIdRef = useRef(activeChat.id);
  activeChatIdRef.current = activeChat.id;
  const displayName = preferences.displayName.trim();
  const initials = displayName ? displayName.split(/\s+/).slice(0, 2).map((part) => part[0].toLocaleUpperCase()).join("") : "VC";

  useEffect(() => { writeUiPreferences(preferences); }, [preferences]);
  useEffect(() => {
    if (isNative && !preferences.onboardingSeen) setOnboardingOpen(true);
  }, [preferences.onboardingSeen]);
  const closeOnboarding = () => {
    setOnboardingOpen(false);
    setPreferences((current) => ({ ...current, onboardingSeen: true }));
  };

  const refresh = useCallback(async () => {
    setStartupLoading(true); setStartupError("");
    try {
      const [chatItems, providerItems, roleItems, usageSummary] = await Promise.all([listChats(), getProviders(), listRoles(), getUsageSummary()]);
      setChats(chatItems); setProviders(providerItems); setRoles(roleItems); setUsage(usageSummary);
      const first = chatItems[0] ?? emptyChat;
      setActiveChat(first);
      setMessages(chatItems.length ? await getMessages(first.id) : []);
    } catch (error) {
      setStartupError(error instanceof Error ? error.message : "Nie udało się wczytać danych aplikacji.");
    } finally { setStartupLoading(false); }
  }, []);
  const refreshProviders = () => { void getProviders().then(setProviders).catch(() => setNotice("Nie udało się odświeżyć statusów dostawców.")); };

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearchOpen(true); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") { event.preventDefault(); setSearchOpen(true); }
      if (event.altKey && event.code === "KeyN") { event.preventDefault(); void newChat(); }
      if (event.key === "Escape") { setSearchOpen(false); setSettingsOpen(false); setHelpOpen(false); setModelPicker(null); setMcpPicker(false); setManagingChat(null); closeOnboarding(); }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages]);
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 3000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const openChat = async (chat: ChatSummary) => {
    activeChatIdRef.current = chat.id;
    setActiveChat(chat);
    setView("chat"); setTabOpen(true); setRailMode("threads");
    setMessages(await getMessages(chat.id));
  };

  const newChat = async () => {
    const chat: ChatSummary = { id: crypto.randomUUID(), title: "Nowa rozmowa", updatedAt: new Date().toISOString() };
    activeChatIdRef.current = chat.id;
    setActiveChat(chat);
    setMessages([]);
    setView("chat"); setTabOpen(true); setRailMode("threads");
    return chat;
  };

  const renameCurrentChat = async (id: string, title: string) => {
    await renameChat(id, title);
    setChats((current) => current.map((chat) => chat.id === id ? { ...chat, title } : chat));
    setActiveChat((current) => current.id === id ? { ...current, title } : current);
    setManagingChat(null);
  };
  const deleteCurrentChat = async (id: string) => {
    await deleteChat(id);
    const remaining = chats.filter((chat) => chat.id !== id);
    setChats(remaining);
    setManagingChat(null);
    if (activeChat.id === id) {
      if (remaining[0]) await openChat(remaining[0]);
      else await newChat();
    }
  };

  const applyDelta = (delta: ChatDelta) => {
    if (delta.chatId !== activeChatIdRef.current) return;
    setMessages((current) => {
      const index = current.findIndex((message) => message.id === delta.messageId);
      if (index >= 0) {
        const next = [...current];
        next[index] = {
          ...next[index],
          content: next[index].content + delta.delta,
          ...(delta.done ? { modelId: delta.modelId, taskType: delta.taskType, routeReason: delta.reason } : {}),
          done: delta.done,
        };
        return next;
      }
      if (!delta.messageId) return current;
      return [...current, {
        id: delta.messageId, role: "assistant", content: delta.delta,
        createdAt: new Date().toISOString(), taskType: delta.taskType,
        modelId: delta.modelId, routeReason: delta.reason,
        comparisonId: delta.comparisonId, done: delta.done,
      }];
    });
  };

  const submit = async (content: string, image = false, target?: ChatSummary) => {
    let chat = target ?? activeChat;
    if (!content.trim() || busy) return;
    if (compareMode && (!selectedModel || !compareModel)) { await openModelPicker("primary"); return; }
    if (!chats.some(item => item.id === chat.id)) {
      try {
        const space = isNative ? await getChatSpace(activeChatIdRef.current) : null;
        const created = await createChat();
        if (space) await assignChatSpace(created.id, space);
        chat = created;
        activeChatIdRef.current = created.id;
        setActiveChat(created);
        setChats(current => [created, ...current]);
      } catch (error) {
        setNotice(error instanceof Error ? `Nie udało się utworzyć rozmowy: ${error.message}` : "Nie udało się utworzyć rozmowy.");
        return;
      }
    }
    setBusy(true);
    stopRequested.current = false;
    generationChat.current = chat.id;
    setCanStop(!!generationChat.current);
    setDraftPrompt("");
    const userMessage: Message = { id: crypto.randomUUID(), role: "user", content, createdAt: new Date().toISOString() };
    setMessages((current) => [...current, userMessage]);
    const updatedAt = new Date().toISOString();
    setChats(current => current.map(c => c.id === chat.id ? { ...c, updatedAt } : c));
    if (chat.title === "Nowa rozmowa") {
      const title = content.slice(0, 42) + (content.length > 42 ? "…" : "");
      setActiveChat((current) => ({ ...current, title }));
      setChats((current) => current.map((item) => item.id === chat.id ? { ...item, title } : item));
    }
    try {
      if (image) {
        const result = await generateImage(chat.id, content);
        if (result) setMessages((current) => [...current, result]);
        else setNotice("Generowanie obrazu zatrzymane.");
      } else if (compareMode && selectedModel && compareModel) {
        await compareMessage(chat.id, content, [selectedModel, compareModel], applyDelta);
      } else {
        await sendMessage(chat.id, content, applyDelta, selectedModel ?? undefined, activeRole?.id, mcpIds, true, workspaceMode === "code");
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Nie udało się wysłać wiadomości.");
    } finally {
      setBusy(false); setCanStop(false); generationChat.current = null;
      void getUsageSummary().then(setUsage);
    }
  };

  const runTeam = async (task: string, team: AgentRole[]) => {
    if (busy || !task.trim() || !team.length) return;
    setBusy(true);
    try {
      const space = isNative ? await getChatSpace(activeChatIdRef.current) : null;
      const chat = await createChat();
      if (space) await assignChatSpace(chat.id, space);
      generationChat.current = chat.id; stopRequested.current = false; setCanStop(true);
      activeChatIdRef.current = chat.id;
      setChats((current) => [chat, ...current]);
      setActiveChat(chat); setMessages([]); setView("chat"); setCompareMode(false);
      for (const [index, role] of team.entries()) {
        if (stopRequested.current) break;
        const prompt = index === 0 ? task.trim() :
          `Rola ${role.name}, kontynuuj zadanie na podstawie dotychczasowych odpowiedzi. Oceń je i przygotuj swój wkład.\n\nZadanie pierwotne\n${task.trim()}`;
        setActiveRole(role);
        if (activeChatIdRef.current === chat.id) {
          setMessages((current) => [...current, {
            id: crypto.randomUUID(), role: "user", content: prompt, createdAt: new Date().toISOString(),
          }]);
        }
        await sendMessage(chat.id, prompt, applyDelta, undefined, role.id, mcpIds);
      }
      setNotice(stopRequested.current ? "Praca zespołu zatrzymana." : "Zespół zakończył pracę.");
    } catch (error) {
      setNotice(typeof error === "string" ? error : error instanceof Error ? error.message : "Praca zespołu została przerwana.");
    } finally {
      setActiveRole(null); setBusy(false); setCanStop(false); generationChat.current = null;
      void listChats().then(setChats);
      void getUsageSummary().then(setUsage);
    }
  };


  const openModelPicker = async (target: "primary" | "compare") => {
    setModelPicker(target);
    try { setModels(await listModels()); } catch { setNotice("Nie udało się pobrać listy modeli."); }
  };

  const pickWinner = async (comparisonId: string, winnerId: string) => {
    try {
      const winner = await chooseWinner(comparisonId, winnerId);
      setMessages((current) => [...current.filter((message) => message.comparisonId !== comparisonId), winner]);
      setNotice("Zapisano wybraną odpowiedź.");
    } catch { setNotice("Nie udało się zapisać wyboru."); }
  };

  const storeRole = async (role: AgentRole) => {
    await saveRole(role);
    setRoles((current) => [...current.filter((item) => item.id !== role.id), role]);
  };
  const removeRole = async (id: string) => {
    await deleteRole(id);
    setRoles((current) => current.filter((role) => role.id !== id));
    if (activeRole?.id === id) setActiveRole(null);
  };

  const composerPanel = <div className="workspace-composer">
    {activeRole && <div className="composer-context"><Bot size={13} />{activeRole.name}<button onClick={() => setActiveRole(null)}>Usuń rolę <X size={12} /></button></div>}
    <Composer canStop={canStop} onStop={() => void stop()} onMcp={() => setMcpPicker(true)} mcpCount={mcpIds.length}
      initialDraft={draftPrompt} draftKey={tabOpen ? activeChat.id : "home"} onRecall={() => [...messages].reverse().find(message => message.role === "user")?.content ?? null} onSubmit={(text, image) => {
        if (tabOpen) void submit(text, image);
        else void newChat().then(chat => submit(text, image, chat)).catch(() => setNotice("Nie udało się utworzyć rozmowy."));
      }} busy={busy} onCompare={() => { setCompareMode(!compareMode); if (!compareMode) void openModelPicker(selectedModel ? "compare" : "primary"); }}
      compareMode={compareMode} onSettings={() => void openModelPicker("primary")}
      mode={workspaceMode} profileLabel={activeRole?.name ?? "Domyślny profil"}
      projectPath={selfProjectPath} onProject={() => setSelfProjectOpen(true)}
      modelLabel={selectedModel ? `${selectedModel.modelId} · ${selectedModel.providerId}` : "Auto · router"} />
  </div>;

  return (
    <main className={`workspace-shell ${darkMode ? "" : "workspace-light"}`} onContextMenu={e => { if (import.meta.env.PROD) e.preventDefault(); }}>
      <svg className="vc-goo-filter" aria-hidden="true"><filter id="vc-goo" x="-100%" y="-400%" width="300%" height="600%" colorInterpolationFilters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="7" /><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 20 -9" /></filter></svg>
      <TitleBar title={view === "chat" ? activeChat.title : ({ memory: "Pamięć projektu", teams: "Zespoły", mcp: "Integracje MCP", ranking: "Ranking modeli", review: "Przegląd wydania", profile: "Profil", updates: "Aktualizacje" } as Record<string, string>)[view]}
        tabOpen={tabOpen} canBack={historyIndex > 0} canForward={historyIndex < history.current.length - 1}
        sidebarOpen={sidebarOpen} panelOpen={panelOpen} onBack={() => moveHistory(-1)} onForward={() => moveHistory(1)}
        onSidebar={() => setSidebarOpen(v => !v)} onPanel={() => setPanelOpen(v => !v)}
        onMode={setWorkspaceMode} mode={workspaceMode} onCloseTab={() => { setTabOpen(false); setView("chat"); setRailMode("threads"); }} />
      <div className="workspace-body">
        <IconRail mode={railMode} unread={unreadCount} initials={localProfile?.initials || initials}
          onMode={mode => { setRailMode(mode); setSidebarOpen(true); if (mode === "threads" || mode === "inbox") { setView("chat"); } }}
          onHelp={() => setHelpOpen(true)} onSettings={() => setSettingsOpen(true)}
          onProfile={() => { setView("profile"); setTabOpen(true); }} onUpdates={() => { setView("updates"); setRailMode("logs"); setTabOpen(true); }}
          onNew={() => void newChat()} onSearch={() => setSearchOpen(true)} onActivity={() => setPanelOpen(v => !v)} />
        {sidebarOpen && <>
          <div className="sidebar-size" style={{ width: sidebarWidth }}>
            <Sidebar mode={railMode} chats={chats} activeId={tabOpen && view === "chat" ? activeChat.id : ""} view={view} busy={busy} refreshKey={spacesVersion}
              onOpen={chat => void openChat(chat)} onManage={setManagingChat} onNew={() => void newChat()}
              onProject={() => setProjectOpen(true)}
              onSearch={() => setSearchOpen(true)}
              onView={next => { setView(next); setTabOpen(true); }} onUnreadCount={setUnreadCount} onTheme={() => setDarkMode(!darkMode)} />
          </div>
          <SidebarResize width={sidebarWidth} onWidth={setSidebarWidth} />
        </>}
        <section className="workspace-main">
          <div className="workspace-content">
          {startupLoading && <div className="workspace-status" role="status">Wczytywanie danych…</div>}
          {startupError && <div className="workspace-status error" role="alert"><span>{startupError}</span><button onClick={() => void refresh()}>Ponów</button></div>}
          {view === "chat" ? (
            <div className="chat-workspace">
              <ChatCanvas empty={!tabOpen || messages.length === 0} emptyContent={<div className="start-screen">
                <div className="start-heading">
                  <img src={vaneIcon} alt="" />
                  <div className="start-heading-copy"><h1>Co dziś budujemy?</h1><p>{workspaceMode === "code" ? "Opisz zadanie, a agent rozpisze je na kroki." : "Porozmawiaj o pomyśle, zanim powstanie kod."}</p></div>
                  <div className="start-heat" aria-label={profileStats ? `Seria dni: ${profileStats.currentStreak}` : "Seria dni niedostępna"}>
                    <span className="streak-flame"><Flame size={30} fill="currentColor" /><b>{profileStats ? profileStats.currentStreak : "—"}</b></span>
                    <div className="start-week">{Array.from({ length: 7 }, (_, index) => {
                      const date = new Date(); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() - (6 - index));
                      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
                      const entry = activityDays.find(day => day.date === key); const letter = ["P", "W", "Ś", "C", "P", "S", "N"][(date.getDay() + 6) % 7];
                      return <span key={key} className={entry && (entry.messages || entry.tokens) ? "lit" : ""} title={`${key}: ${entry?.messages ?? 0} wiadomości`}>{letter}</span>;
                    })}</div>
                  </div>
                </div>
                {profileDataError && <p className="start-data-error" role="status">Statystyki lokalne niedostępne: {profileDataError}</p>}
                {composerPanel}
                {workspaceMode === "code" ? <section className="start-starters" aria-label="Szablony zadań"><h2>Zacznij od szablonu</h2><div className="starter-grid">{codeStarters.map(([title, prompt], index) => <button key={title} className={`starter-card starter-${index + 1}`} onClick={() => setDraftPrompt(prompt)}
                  onPointerMove={event => { const rect = event.currentTarget.getBoundingClientRect(); event.currentTarget.style.setProperty("--x", `${event.clientX - rect.left}px`); event.currentTarget.style.setProperty("--y", `${event.clientY - rect.top}px`); if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) { event.currentTarget.style.setProperty("--rx", `${(.5 - (event.clientY - rect.top) / rect.height) * 8}deg`); event.currentTarget.style.setProperty("--ry", `${((event.clientX - rect.left) / rect.width - .5) * 8}deg`); } }}
                  onPointerLeave={event => { event.currentTarget.style.setProperty("--rx", "0deg"); event.currentTarget.style.setProperty("--ry", "0deg"); }}>
                  <span className={`starter-preview starter-preview-${index + 1}`} aria-hidden="true"><i /><i /><i /><i /></span><b>{title}</b>
                </button>)}</div></section> : <section className="start-quick" aria-label="Tematy rozmowy">{chatStarters.map(prompt => <button key={prompt} onClick={() => setDraftPrompt(prompt)}>{prompt}<ArrowRight size={14} /></button>)}</section>}
                <div className="recent-chats" aria-label="Ostatnie rozmowy">{chats.filter(chat => chat.title !== "Nowa rozmowa").slice(0, 5).map(chat => <button key={chat.id} title={chat.title} onClick={() => void openChat(chat)}><MessageSquare size={15} /><span>{chat.title}</span><time>{new Date(chat.updatedAt).toLocaleDateString("pl-PL", { day: "numeric", month: "short" })}</time></button>)}</div>
              </div>}>
                <div className={`conversation ${compareMode ? "compare" : ""}`}>
                  <div className="message-list">
                    {messages.map((message, index) => {
                      const id = message.comparisonId;
                      if (!id) return <MessageRow key={message.id} message={message} mcpIds={mcpIds} onToolResult={result => setDraftPrompt(result)} routeOpen={routeOpen === message.id} onToggleRoute={() => setRouteOpen(routeOpen === message.id ? null : message.id)} onChooseModel={() => void openModelPicker("primary")} />;
                      if (messages.slice(0, index).some(item => item.comparisonId === id)) return null;
                      return <div className="comparison-grid" key={id}>{messages.filter(item => item.comparisonId === id).map(item => <div className="comparison-card" key={item.id}><b>{item.modelId}</b><ReactMarkdown remarkPlugins={[remarkGfm]}>{item.content || "Oczekiwanie na odpowiedź…"}</ReactMarkdown><button disabled={busy || !item.done} onClick={() => void pickWinner(id, item.id)}>Wybierz odpowiedź</button></div>)}</div>;
                    })}
                    {busy && <div className="assistant-row pending"><div className="assistant-avatar"><Sparkles size={14} /></div><div><div className="thinking"><i /><i /><i /></div><span>Generowanie odpowiedzi…</span></div></div>}
                    <div ref={endRef} />
                  </div>
                </div>
              </ChatCanvas>
              {tabOpen && messages.length > 0 && composerPanel}
            </div>
          ) : view === "profile" ? <ProfileView onProfileChange={(p) => { setLocalProfile(p); setPreferences(current => ({ ...current, displayName: p.name })); }} /> : view === "updates" ? <UpdatesView busy={busy} onDiagnose={prompt => { setDraftPrompt(prompt); setCompareMode(false); setView("chat"); setTabOpen(true); setRailMode("threads"); }} /> : view === "ranking" ? <RankingView onRunBenchmark={(prompt, model) => {
            if (busy) return;
            void newChat().then(() => { setSelectedModel(model); setCompareMode(false); setActiveRole(null); setMcpIds([]); setDraftPrompt(prompt); })
              .catch(() => setNotice("Nie udało się otworzyć zadania."));
          }} /> : view === "memory" ? <MemoryView chatId={activeChat.id} chatTitle={activeChat.title} busy={busy} /> : view === "teams" ? <TeamsView roles={roles} onImportedRoles={(items) => setRoles((current) => [...current, ...items])} busy={busy} onRun={(task, team) => void runTeam(task, team)} onSave={storeRole} onDelete={removeRole} onUse={(role) => { setActiveRole(role); setView("chat"); }} /> : view === "review" ? <ReviewView onPropose={(prompt) => { setDraftPrompt(prompt); setCompareMode(false); setView("chat"); }} /> : <McpView />}
          </div>
        </section>
        {panelOpen && <aside className="workspace-details">
          <header><b>Aktywność</b><button aria-label="Zamknij panel" onClick={() => setPanelOpen(false)}><X size={16} /></button></header>
          <h3>{tabOpen ? activeChat.title : "Brak otwartej karty"}</h3>
          <p>{busy ? "Agent odpowiada…" : `${messages.length} wiadomości`} · {usage.localRequests} żądań lokalnych</p>
          {!messages.length ? <p className="activity-empty">Po wysłaniu zadania pojawią się tu wiadomości i wybrany model.</p> : <div className="activity-list" aria-label="Ostatnia aktywność">
            {messages.slice(-10).reverse().map(message => <article className="activity-entry" key={message.id}><i /><div>
              <p>{message.content || (message.done ? "Brak treści" : "Generowanie odpowiedzi…")}</p>
              <small>{message.role === "user" ? "Ty" : message.modelId || "Asystent"}{message.routeReason ? ` · ${message.routeReason}` : ""}</small>
            </div></article>)}
          </div>}
        </aside>}
      </div>

      <AnimatePresence>{helpOpen && <motion.div className="dialog-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setHelpOpen(false); }}>
        <section className="settings-dialog model-dialog" role="dialog" aria-modal="true" aria-label="Pomoc">
          <header className="dialog-header"><div><span className="eyebrow">VANE CODE</span><h2>Pomoc</h2></div>
            <button className="icon-button" aria-label="Zamknij" onClick={() => setHelpOpen(false)}><X size={16} /></button></header>
          <div className="memory-editor help-content">
            <p>Podłącz dostawcę, a następnie napisz zadanie w czacie. Router wybierze dostępny model na podstawie rankingu i limitów.</p>
            <p>Rozwiń etykietę pod odpowiedzią, aby sprawdzić wybór modelu. W pamięci projektu zapiszesz wspólny kontekst rozmów.</p>
            <dl><dt>Ctrl + K</dt><dd>Szukaj rozmów</dd><dt>Ctrl + F</dt><dd>Szukaj rozmów</dd><dt>Shift + Enter</dt><dd>Nowa linia</dd><dt>Esc</dt><dd>Zamknij okno</dd></dl>
            <button className="secondary-cta" onClick={() => { setHelpOpen(false); setSettingsOpen(true); }}>Ustawienia dostawców</button>
          </div>
        </section>
      </motion.div>}</AnimatePresence>
      <AnimatePresence>{settingsOpen && <SettingsDialog initialProvider={settingsProvider} onLoginProvider={async providerId => { try { await beginProviderLogin(providerId); setNotice(`Otworzono logowanie do ${providerId === "openai" ? "ChatGPT" : providerId === "anthropic" ? "Claude" : "Gemini"}. Połącz konto w nowym terminalu, wróć tutaj i wybierz „Odśwież wykrywanie”.`); } catch (error) { setNotice(error instanceof Error ? error.message : "Nie udało się otworzyć logowania."); } }} onOpenCodeModels={async () => {
        try {
          const available = (await listModels()).filter(model => model.providerId === "opencode");
          if (!available.length) { setNotice("Brak modeli OpenCode. Sprawdź instalację i konfigurację w OpenCode."); return; }
          setModels(available); setCompareMode(false); setSettingsOpen(false); setModelPicker("primary"); setView("chat");
        } catch { setNotice("Nie udało się odczytać modeli OpenCode."); }
      }} onNavigate={(target) => { setSettingsOpen(false); setView(target); }} providers={providers} onClose={() => { setSettingsOpen(false); if (returnToOnboarding) { setReturnToOnboarding(false); setOnboardingOpen(true); } }} onRefresh={refreshProviders} onNotice={setNotice} />}</AnimatePresence>
      <AnimatePresence>{onboardingOpen && <Onboarding initialStep={onboardingStep} providers={providers} onRefresh={refreshProviders} onClose={closeOnboarding} onConfigure={() => { setOnboardingStep(1); setOnboardingOpen(false); setReturnToOnboarding(true); setSettingsOpen(true); }} onStart={() => { closeOnboarding(); setView("chat"); }} />}</AnimatePresence>
      <AnimatePresence>{managingChat && <ChatManager chat={managingChat} onClose={() => setManagingChat(null)} onRename={renameCurrentChat} onDelete={deleteCurrentChat} />}</AnimatePresence>
      <AnimatePresence>{modelPicker && <ModelPicker models={models} target={modelPicker} current={modelPicker === "primary" ? selectedModel : compareModel} exclude={modelPicker === "compare" ? selectedModel : null} onClose={() => setModelPicker(null)} onSettings={() => { setModelPicker(null); setSettingsOpen(true); }} onPick={(model) => { if (modelPicker === "primary") { setSelectedModel(model); if (compareMode && model) { setModelPicker("compare"); return; } if (!model) setCompareMode(false); } else setCompareModel(model); setModelPicker(null); }} />}</AnimatePresence>
      <AnimatePresence>{mcpPicker && <McpPicker selected={mcpIds} onSave={(ids) => { setMcpIds(ids); setMcpPicker(false); }} onClose={() => setMcpPicker(false)} onManage={() => { setMcpPicker(false); setView("mcp"); }} />}</AnimatePresence>
      <AnimatePresence>{searchOpen && <SearchDialog chats={chats} onClose={() => setSearchOpen(false)} onSelect={(chat) => { setSearchOpen(false); void openChat(chat); }}
        onNew={() => void newChat()} onActivity={() => setPanelOpen(true)} onSettings={() => setSettingsOpen(true)}
        onProfile={() => { setView("profile"); setTabOpen(true); }} onUpdates={() => { setView("updates"); setRailMode("logs"); setTabOpen(true); }} />}</AnimatePresence>
      <AnimatePresence>{projectOpen && <ProjectDialog onClose={() => setProjectOpen(false)} onCreate={async name => {
        await createSpace(name); setSpacesVersion(value => value + 1); setProjectOpen(false); setNotice(`Utworzono projekt „${name}”.`);
      }} />}</AnimatePresence>
      <AnimatePresence>{selfProjectOpen && <SelfProjectDialog initialPath={selfProjectPath} onClose={() => setSelfProjectOpen(false)} onSave={async path => {
        try { const saved = await setCodeProject(path); setSelfProjectPath(saved); setSelfProjectOpen(false); setNotice(saved ? "Repozytorium połączone. Wybrane pliki będą dołączane lokalnie do rozmów w trybie Code." : "Odłączono repozytorium projektu."); }
        catch (error) { setNotice(error instanceof Error ? error.message : "Nie udało się połączyć folderu."); }
      }} />}</AnimatePresence>
      <AnimatePresence>{notice && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="toast"><CircleHelp size={15} />{notice}<button onClick={() => setNotice("")}><X size={14} /></button></motion.div>}</AnimatePresence>
    </main>
  );
}

function SelfProjectDialog({ initialPath, onSave, onClose }: { initialPath: string; onSave: (path: string) => void; onClose: () => void }) {
  const [path, setPath] = useState(initialPath);
  return <motion.div className="dialog-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="settings-dialog model-dialog" role="dialog" aria-modal="true" aria-label="Połącz repozytorium projektu">
      <header className="dialog-header"><div><span className="eyebrow">PRYWATNY TRYB CODE</span><h2>Repozytorium projektu</h2></div><button className="icon-button" aria-label="Zamknij" onClick={onClose}><X size={16} /></button></header>
      <div className="memory-editor">
        <p>Wskaż lokalny folder Vane Code. Do modelu trafi ograniczony zestaw plików źródłowych wyłącznie w kontekście rozmowy. Nic nie jest wysyłane do serwera Vane Code ani zapisywane jako telemetria.</p>
        <label className="settings-field"><span>Ścieżka folderu</span><input autoFocus value={path} onChange={event => setPath(event.target.value)} placeholder="C:\\Users\\Jakub\\Pictures\\gauno" onKeyDown={event => { if (event.key === "Enter") onSave(path); }} /></label>
        <p className="field-help">Model może analizować repozytorium i przygotować poprawki do ręcznego zastosowania. Nie uruchamia poleceń ani nie zapisuje zmian w plikach.</p>
      </div>
      <div className="dialog-footer"><button onClick={() => onSave("")}>Odłącz folder</button><button disabled={!path.trim()} onClick={() => onSave(path)}>Połącz folder</button></div>
    </section>
  </motion.div>;
}

function McpPicker({ selected, onSave, onClose, onManage }: {
  selected: string[]; onSave: (ids: string[]) => void; onClose: () => void; onManage: () => void;
}) {
  const [ids, setIds] = useState(selected);
  const [servers, setServers] = useState<Awaited<ReturnType<typeof listMcpServers>>>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    void listMcpServers().then(setServers).catch(() => setError("Nie udało się odczytać serwerów."));
  }, []);
  return <motion.div className="dialog-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <section className="settings-dialog model-dialog">
      <header className="dialog-header"><div><span className="eyebrow">KONTEKST CZATU</span><h2>Katalogi MCP</h2></div>
        <button className="icon-button" onClick={onClose}><X size={16} /></button></header>
      <div className="model-list"><p className="field-help">Opisy wybranych narzędzi zostaną przekazane modelowi. Wywołania wykonujesz w widoku MCP.</p>
        {servers.map((server) => <label className="model-option" key={server.id}>
          <input type="checkbox" checked={ids.includes(server.id)} onChange={(event) => setIds((current) =>
            event.target.checked ? [...current, server.id] : current.filter((id) => id !== server.id))} />
          <span>{server.name}<small>{server.url}</small></span>
        </label>)}
        {error && <small>{error}</small>}
        {!servers.length && !error && <small>Brak zapisanych serwerów.</small>}
      </div>
      <div className="dialog-footer"><button onClick={onManage}>Zarządzaj MCP</button>
        <button onClick={() => onSave(ids)}>Zastosuj <Check size={14} /></button></div>
    </section>
  </motion.div>;
}

function ChatManager({ chat, onClose, onRename, onDelete }: {
  chat: ChatSummary; onClose: () => void; onRename: (id: string, title: string) => Promise<void>; onDelete: (id: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(chat.title);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState(false);
  const copyTranscript = async () => {
    const messages = await getMessages(chat.id);
    await navigator.clipboard.writeText(conversationMarkdown(chat, messages));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };
  const [error, setError] = useState("");
  const run = async (action: () => Promise<void>) => {
    try { await action(); } catch { setError("Nie udało się wykonać tej czynności."); }
  };
  return <motion.div className="dialog-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="settings-dialog model-dialog"><header className="dialog-header"><div><span className="eyebrow">HISTORIA</span><h2>Zarządzaj rozmową</h2></div><button className="icon-button" onClick={onClose}><X size={16} /></button></header><div className="memory-editor"><label className="field-label">Nazwa rozmowy</label><input className="text-input" value={title} maxLength={100} onChange={(event) => setTitle(event.target.value)} /><button className="secondary-cta" onClick={() => void run(copyTranscript)}>{copied ? "Skopiowano rozmowę" : "Kopiuj rozmowę jako Markdown"}</button><button className="secondary-cta" disabled={!title.trim() || title.trim() === chat.title} onClick={() => void run(() => onRename(chat.id, title.trim()))}>Zapisz nazwę</button>{confirmDelete ? <><small>Usunięcie rozmowy jest trwałe.</small><button className="remove-key" onClick={() => void run(() => onDelete(chat.id))}>Potwierdź usunięcie</button><button className="secondary-cta" onClick={() => setConfirmDelete(false)}>Anuluj</button></> : <button className="remove-key" onClick={() => setConfirmDelete(true)}>Usuń rozmowę</button>}{error && <small>{error}</small>}</div></section></motion.div>;
}

function Onboarding({ initialStep, providers, onRefresh, onClose, onConfigure, onStart }: {
  initialStep: number; providers: ProviderStatus[]; onRefresh: () => void; onClose: () => void; onConfigure: () => void; onStart: () => void;
}) {
  const [step, setStep] = useState(initialStep);
  const [importNotice, setImportNotice] = useState("");
  const importModels = async () => {
    try {
      const count = await registerLocalModels();
      setImportNotice(count ? `Dodano ${count} wpisów do rankingu.` : "Brak nowych modeli.");
    } catch { setImportNotice("Nie udało się dodać modeli."); }
  };
  const connected = providers.filter((provider) => provider.connected);
  const titles = ["Połącz modele", "Sprawdź połączenia", "Zacznij rozmowę"];
  const descriptions = [
    "Dodaj OpenAI lub uruchom Ollama na swoim urządzeniu. Jeden dostawca wystarczy, aby zacząć.",
    "Router wykorzysta dostępne modele i pokaże uzasadnienie przy każdej odpowiedzi.",
    "Napisz pierwsze zadanie. Możesz też wybrać jedną z propozycji na ekranie czatu.",
  ];
  return <motion.div className="dialog-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><motion.section className="settings-dialog model-dialog onboarding-dialog" initial={{ y: 10 }} animate={{ y: 0 }}><header className="dialog-header"><span className="eyebrow">START / {step + 1} Z 3</span><button className="icon-button" onClick={onClose}><X size={16} /></button></header><div className="onboarding-body"><div className="onboarding-progress">{titles.map((title, index) => <i key={title} className={index <= step ? "active" : ""} />)}</div><h2>{titles[step]}</h2><p>{descriptions[step]}</p>{step === 1 && <div className="notes-list">{providers.filter((provider) => provider.detail !== "Wkrótce").map((provider) => <div className="note-card" key={provider.id}><span>{provider.name}</span><small>{provider.connected ? "Połączono" : "Niepołączony"}</small></div>)}<button className="secondary-cta" onClick={onRefresh}>Wykryj ponownie</button></div>}{step === 1 && connected.some((provider) => provider.id === "ollama") && <div className="memory-editor"><small>Dodaj pobrane modele Ollama do rankingu bez oceny benchmarkowej.</small><button className="secondary-cta" onClick={() => void importModels()}>Dodaj modele Ollama</button><small>{importNotice}</small></div>}<div className="onboarding-actions">{step > 0 && <button className="tool-pill" onClick={() => setStep(step - 1)}>Wstecz</button>}{step === 0 && <button className="secondary-cta" onClick={onConfigure}>Konfiguruj dostawców <ArrowRight size={14} /></button>}{step === 1 && connected.length === 0 && <button className="secondary-cta" onClick={onConfigure}>Konfiguruj dostawców</button>}{step < 2 ? <button className="secondary-cta" onClick={() => setStep(step + 1)}>Dalej <ArrowRight size={14} /></button> : <button className="secondary-cta" onClick={onStart}>Otwórz czat <ArrowRight size={14} /></button>}</div></div></motion.section></motion.div>;
}

function MessageRow({ message, routeOpen, onToggleRoute, onChooseModel, mcpIds, onToolResult }: { message: Message; routeOpen: boolean; onToggleRoute: () => void; onChooseModel: () => void; mcpIds: string[]; onToolResult: (result: string) => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(message.content);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  };
  if (message.role === "user") return <div className="user-message-row"><div className="user-message">{message.content}</div></div>;
  const image = generatedImageUrl(message.content);
  if (image) return <div className="assistant-row"><div className="assistant-avatar"><ImagePlus size={14} /></div><div className="assistant-body"><img className="generated-image" src={image} alt="Wygenerowany obraz" /><div className="message-actions"><a className="tool-pill" href={image} download="smartrouter-image">Zapisz obraz</a><button className="route-chip" onClick={onToggleRoute}>{message.modelId}<ChevronDown size={12} /></button></div>{routeOpen && <div className="route-details"><div><b>Dlaczego ten model?</b><p>{message.routeReason}</p></div></div>}</div></div>;
return <div className="assistant-row"><div className="assistant-avatar"><Sparkles size={14} /></div><div className="assistant-body"><div className="assistant-content">{message.content ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown> : <span className="stream-cursor" />}</div>{message.done !== false && <McpProposals content={message.content} selectedIds={mcpIds} onResult={onToolResult} />}<div className="message-actions"><button onClick={() => void copy()}>{copied ? <Check size={13} /> : <FileText size={13} />}{copied ? "Skopiowano" : "Kopiuj"}</button>{message.modelId && <button className="route-chip" onClick={onToggleRoute}><span className="route-chip-pulse" />{message.modelId}<span className="route-dot">·</span>{message.taskType ?? "zadanie"}<ChevronDown size={12} className={routeOpen ? "rotated" : ""} /></button>}</div>{routeOpen && <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} className="route-details"><div className="route-detail-icon"><Activity size={14} /></div><div><b>Dlaczego ten model?</b><p>{message.routeReason ?? "Model dobrany na podstawie typu zadania, dostępności i rankingu."}</p><small>Ranking lokalny</small></div><button title="Zmień model dla kolejnej wiadomości" onClick={onChooseModel}><ArrowRight size={14} /></button></motion.div>}</div></div>;
}

function McpProposals({ content, selectedIds, onResult }: { content: string; selectedIds: string[]; onResult: (result: string) => void }) {
  const proposals = [...content.matchAll(/```mcp-call\s*\n([\s\S]*?)```/g)].flatMap((match) => {
    try {
      const value = JSON.parse(match[1]) as { serverId?: string; name?: string; arguments?: Record<string, unknown> };
      if (typeof value.serverId !== "string" || !selectedIds.includes(value.serverId) || typeof value.name !== "string" || !value.name ||
        !value.arguments || typeof value.arguments !== "object" || Array.isArray(value.arguments)) return [];
      return [{ serverId: value.serverId, name: value.name, arguments: value.arguments }];
    } catch { return []; }
  });
  return <>{proposals.map((proposal, index) => <McpProposal key={index} proposal={proposal} onResult={onResult} />)}</>;
}

function McpProposal({ proposal, onResult }: {
  proposal: { serverId: string; name: string; arguments: Record<string, unknown> }; onResult: (result: string) => void;
}) {
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const execute = async () => {
    setBusy(true); setError("");
    try { setResult(JSON.stringify(await callMcpTool(proposal.serverId, proposal.name, proposal.arguments), null, 2)); }
    catch (cause) { setError(typeof cause === "string" ? cause : cause instanceof Error ? cause.message : "Wywołanie nie powiodło się."); }
    finally { setBusy(false); }
  };
  return <div className="memory-editor"><b>Propozycja MCP · {proposal.name}</b>
    <small>Serwer {proposal.serverId}</small>
    <pre className="mcp-json">{JSON.stringify(proposal.arguments, null, 2)}</pre>
    <button className="secondary-cta" disabled={busy || !!result} onClick={() => void execute()}>Wywołaj narzędzie</button>
    {error && <small>{error}</small>}
    {result && <><pre className="mcp-json">{result}</pre><button className="secondary-cta" onClick={() =>
      onResult(`Wynik narzędzia ${proposal.name}\n${result}`)}>Wstaw wynik do wiadomości</button></>}
  </div>;
}

function TeamsView({ roles, onSave, onDelete, onUse, onRun, busy, onImportedRoles }: { onImportedRoles: (roles: AgentRole[]) => void; roles: AgentRole[]; onSave: (role: AgentRole) => Promise<void>; onDelete: (id: string) => Promise<void>; onUse: (role: AgentRole) => void; onRun: (task: string, team: AgentRole[]) => void; busy: boolean }) {
  const [name, setName] = useState("");
  const [instruction, setInstruction] = useState("");
  const [model, setModel] = useState("");
  const [models, setModels] = useState<ModelOption[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { void listModels().then(setModels).catch(() => setModels([])); }, []);
  const save = async () => {
    const selected = models.find((item) => `${item.providerId}:${item.modelId}` === model);
    try {
      await onSave({ id: crypto.randomUUID(), name: name.trim(), instruction: instruction.trim(), providerId: selected?.providerId, modelId: selected?.modelId });
      setName(""); setInstruction(""); setModel(""); setError("");
    } catch { setError("Nie udało się zapisać roli."); }
  };
  return <div className="secondary-view memory-view"><div className="secondary-heading"><span className="secondary-icon"><Bot size={18} /></span><div><span className="eyebrow">ROLE I MODELE</span><h2>Zespoły agentów</h2><p>Twórz role z własnymi instrukcjami i uruchamiaj je w kolejności.</p></div></div><TeamRunner roles={roles} busy={busy} onRun={onRun} onImportedRoles={onImportedRoles} /><div className="memory-editor"><input className="text-input" value={name} onChange={(event) => setName(event.target.value)} placeholder="Nazwa roli, np. Projektant" /><textarea value={instruction} onChange={(event) => setInstruction(event.target.value)} placeholder="Instrukcja dla roli…" /><select className="text-input" value={model} onChange={(event) => setModel(event.target.value)}><option value="">Model dobierany automatycznie</option>{models.map((item) => <option key={`${item.providerId}:${item.modelId}`} value={`${item.providerId}:${item.modelId}`}>{item.modelId} · {item.providerId}</option>)}</select><button className="secondary-cta" disabled={!name.trim() || !instruction.trim()} onClick={() => void save()}><Plus size={14} />Zapisz rolę</button>{error && <small>{error}</small>}</div><div className="notes-list">{roles.map((role) => <article className="note-card role-card" key={role.id}><div><b>{role.name}</b><p>{role.instruction}</p><small>{role.modelId ?? "Auto"}</small></div><button className="secondary-cta" onClick={() => onUse(role)}>Użyj</button><button className="icon-button" title="Usuń rolę" onClick={() => void onDelete(role.id)}><X size={14} /></button></article>)}</div></div>;
}

function ModelPicker({ models, target, current, exclude, onPick, onClose, onSettings }: {
  models: ModelOption[]; target: "primary" | "compare"; current: ModelOption | null; exclude: ModelOption | null;
  onPick: (model: ModelOption | null) => void; onClose: () => void; onSettings: () => void;
}) {
  return <motion.div className="dialog-backdrop model-picker-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><motion.section className="model-picker-popover" initial={{ opacity: 0, scale: .88, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0, transition: { duration: .52, ease: [.3, 1.35, .5, 1] } }} exit={{ opacity: 0, scale: .94, y: 8, transition: { duration: .26, ease: [.4, 0, .2, 1] } }}><header className="dialog-header"><div><span className="eyebrow">ROUTING</span><h2>{target === "primary" ? "Wybierz model" : "Wybierz drugi model"}</h2></div><button className="icon-button" onClick={onClose}><X size={16} /></button></header><div className="model-list">{target === "primary" && <button className="model-option" onClick={() => onPick(null)}><Sparkles size={16} /><span>Auto<small>Router wybiera model dla zadania</small></span>{!current && <Check size={14} />}</button>}{models.filter((model) => !exclude || model.modelId !== exclude.modelId || model.providerId !== exclude.providerId).map((model) => <button key={`${model.providerId}:${model.modelId}`} className="model-option" onClick={() => onPick(model)}><Cpu size={16} /><span>{model.modelId}<small>{model.providerId}</small></span>{current?.modelId === model.modelId && current.providerId === model.providerId && <Check size={14} />}</button>)}{models.length === 0 && <p className="empty-notes">Brak dostępnych modeli z rankingu.</p>}</div><div className="dialog-footer"><span>Modele dostępne lokalnie lub przez API</span><button onClick={onSettings}>Konfiguruj <ExternalLink size={12} /></button></div></motion.section></motion.div>;
}

function SettingsDialog({ initialProvider, onOpenCodeModels, onLoginProvider, onNavigate, providers, onClose, onRefresh, onNotice }: { initialProvider: string; onOpenCodeModels: () => void; onLoginProvider: (providerId: "openai" | "anthropic" | "google") => void; onNavigate: (target: "profile" | "updates") => void; providers: ProviderStatus[]; onClose: () => void; onRefresh: () => void; onNotice: (text: string) => void }) {
  const [selected, setSelected] = useState(initialProvider);
  const [apiKey, setApiKey] = useState("");
  const [ollamaUrl, setOllamaUrl] = useState("http://localhost:11434");
  const [opencodePath, setOpencodePath] = useState("");
  const [opencodeUrl, setOpencodeUrl] = useState("http://127.0.0.1:4096");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    void getOllamaUrl().then((url) => { if (active) setOllamaUrl(url); }).catch(() => {
      if (active) onNotice("Nie udało się odczytać adresu Ollama.");
    });
    void getOpenCodePath().then((path) => { if (active) setOpencodePath(path); }).catch(() => {});
    void getOpenCodeUrl().then((url) => { if (active) setOpencodeUrl(url); }).catch(() => {});
    return () => { active = false; };
  }, [onNotice]);
  const selectedProvider = providers.find((provider) => provider.id === selected);
  const providerName = selectedProvider?.name ?? selected;
  const save = async () => {
    setSaving(true);
    try {
      if (selected === "ollama") await saveOllamaUrl(ollamaUrl);
      else if (apiKey.trim()) await saveApiKey(selected, apiKey.trim());
      setApiKey("");
      onNotice(isNative ? `${providerName} zapisany bezpiecznie.` : "Tryb podglądu — połącz konto w aplikacji desktopowej.");
      onRefresh();
      if (isNative) onClose();
    } catch (error) {
      onNotice(error instanceof Error ? error.message : "Nie udało się zapisać ustawień.");
    } finally { setSaving(false); }
  };
  return <motion.div className="dialog-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><motion.section className="settings-dialog" initial={{ opacity: 0, y: 12, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: .98 }}>
    <header className="dialog-header"><div><span className="eyebrow">PREFERENCJE</span><h2>Modele i dostawcy</h2></div><button className="icon-button" onClick={onClose}><X size={16} /></button></header>
    <div className="settings-shortcuts"><button onClick={() => onNavigate("profile")}>Profil</button><button onClick={() => onNavigate("updates")}>Aktualizacje</button></div><div className="settings-layout"><nav className="provider-list">{providers.map((provider) => <button key={provider.id} className={`provider-select ${selected === provider.id ? "active" : ""}`} onClick={() => setSelected(provider.id)}><span className={`provider-symbol ${provider.id}`}>{provider.kind === "local" ? <Cpu size={15} /> : <Sparkles size={14} />}</span><span><b>{provider.name}</b><small>{provider.connected ? "Połączono" : provider.detail}</small></span>{provider.connected && <span className="connected-mark"><Check size={11} /></span>}</button>)}</nav>
      <div className="provider-form"><div className="provider-form-title"><span className={`provider-symbol large ${selected}`}>{selectedProvider?.kind === "local" ? <Cpu size={18} /> : <Sparkles size={17} />}</span><div><h3>{providerName}</h3><span>{selected === "opencode" ? "Aplikacja lokalna" : selectedProvider?.kind === "local" ? "Model lokalny" : "Dostawca API"}</span></div></div>
        {selected === "opencode" ? <><p className="field-help">Zaloguj się do swojego konta dostawcy. Vane Code otworzy osobne okno terminala OpenCode, które przeprowadzi logowanie. Hasło wpisujesz wyłącznie na stronie dostawcy.</p>
          <label className="field-label">Adres lokalnego serwera</label><input className="text-input" value={opencodeUrl} onChange={(event) => setOpencodeUrl(event.target.value)} placeholder="http://127.0.0.1:4096" /><button className="remove-key" onClick={async () => { try { await saveOpenCodeUrl(opencodeUrl); onRefresh(); onNotice("Zapisano adres i ponownie wykryto OpenCode."); } catch (error) { onNotice(error instanceof Error ? error.message : "Nie udało się zapisać adresu."); } }}>Zapisz adres serwera</button>
          <label className="field-label">Ścieżka OpenCode (pusta = wykryj automatycznie)</label><input className="text-input" value={opencodePath} onChange={(event) => setOpencodePath(event.target.value)} placeholder="opencode" /><div className="provider-auth-list"><button onClick={async () => { try { await saveOpenCodePath(opencodePath); onRefresh(); } catch { onNotice("Nie udało się zapisać ścieżki OpenCode."); } }}>Zapisz ścieżkę</button><button onClick={async () => { try { await launchOpenCode(); await new Promise(resolve => window.setTimeout(resolve, 900)); onRefresh(); } catch (error) { onNotice(error instanceof Error ? error.message : "Nie udało się uruchomić OpenCode."); } }}>Uruchom usługę w tle</button><button onClick={() => setSelected("openai")}>Klucz API OpenAI</button><button onClick={() => onLoginProvider("openai")}>Zaloguj konto ChatGPT</button><button onClick={() => onLoginProvider("anthropic")}>Zaloguj konto Claude</button><button onClick={() => onLoginProvider("google")}>Zaloguj Google AI Ultra</button></div>
          <p className="field-help">Połączone konta i tokeny przechowuje OpenCode na tym komputerze. Logowanie ChatGPT wymaga obsługiwanego planu. Logowanie Gemini AI Ultra działa pilotażowo i podlega warunkom Google AI Ultra. Konto Claude wymaga zainstalowanego Claude Code.</p>
          <div className="local-actions"><button className="save-provider" disabled={!selectedProvider?.connected} onClick={onOpenCodeModels}>Wybierz model OpenCode <ArrowRight size={14} /></button></div>
          <button className="remove-key" onClick={onRefresh}>Odśwież wykrywanie</button></> : selected === "ollama" ? <><label className="field-label">Adres lokalny</label><input className="text-input" value={ollamaUrl} onChange={(event) => setOllamaUrl(event.target.value)} placeholder="http://localhost:11434" /><p className="field-help">Upewnij się, że Ollama działa na tym urządzeniu. Vane Code nie wysyła żądań do zewnętrznego serwera.</p></> : selectedProvider?.detail === "Wkrótce" ? <div className="coming-soon"><span><Activity size={15} /></span><b>Wsparcie w przygotowaniu</b><small>Na początek dostępne są Ollama i OpenAI. Adaptery pozostałych dostawców dołączymy wkrótce.</small></div> : <><label className="field-label">Klucz API</label><input className="text-input" type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={selectedProvider?.connected ? "Wpisz nowy klucz, aby go zmienić" : "sk-••••••••••••••••••••"} autoComplete="off" /><p className="field-help">Klucz jest zapisany w Windows Credential Manager. Nie trafia do bazy czatów ani na serwer Vane Code.</p>{selectedProvider?.connected && <button className="remove-key" onClick={async () => { await removeApiKey(selected); onRefresh(); onNotice("Klucz został usunięty z magazynu systemowego."); }}>Usuń zapisany klucz</button>}</>}
        {selected !== "opencode" && <div className="provider-form-bottom"><div className="secure-note"><ShieldCheck size={14} /><span>Szyfrowanie i przechowywanie systemowe</span></div><button className="save-provider" onClick={() => void save()} disabled={saving || (selected !== "ollama" && !apiKey.trim() && !selectedProvider?.connected) || selectedProvider?.detail === "Wkrótce"}>{saving ? "Zapisywanie…" : "Zapisz dostawcę"}<ArrowRight size={14} /></button></div>}
      </div></div>
    <div className="dialog-footer"><span><span className="router-health-dot" />Routing lokalny aktywny</span><button onClick={() => onNotice("Ranking modeli: plik ranking.v1.json")}>Ranking modeli <ExternalLink size={12} /></button></div>
  </motion.section></motion.div>;
}

function ProjectDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (name: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  return <motion.div className="dialog-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={event => { if (event.target === event.currentTarget) onClose(); }}>
    <motion.section className="settings-dialog model-dialog" role="dialog" aria-modal="true" aria-label="Nowy projekt" initial={{ y: 8 }} animate={{ y: 0 }}>
      <header className="dialog-header"><div><span className="eyebrow">PRZESTRZEŃ ROBOCZA</span><h2>Nowy projekt</h2></div><button className="icon-button" aria-label="Anuluj" onClick={onClose}><X size={16} /></button></header>
      <form className="memory-editor" onSubmit={async event => { event.preventDefault(); if (!name.trim() || saving) return; setSaving(true); setError(""); try { await onCreate(name.trim()); } catch (reason) { setError(reason instanceof Error ? reason.message : "Nie udało się utworzyć projektu."); } finally { setSaving(false); } }}>
        <label className="field-label" htmlFor="project-name">Nazwa projektu</label><input id="project-name" className="text-input" autoFocus maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="Nazwa projektu" />
        {error && <p role="alert">{error}</p>}<button className="save-provider" disabled={!name.trim() || saving} type="submit">{saving ? "Tworzenie…" : "Utwórz projekt"}<ArrowRight size={14} /></button>
      </form>
    </motion.section>
  </motion.div>;
}

function SearchDialog({ chats, onClose, onSelect, onNew, onActivity, onSettings, onProfile, onUpdates }: {
  chats: ChatSummary[]; onClose: () => void; onSelect: (chat: ChatSummary) => void;
  onNew: () => void; onActivity: () => void; onSettings: () => void; onProfile: () => void; onUpdates: () => void;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; results: Awaited<ReturnType<typeof searchChats>> }>({ query: "", results: [] });
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    const term = query.trim();
    if (!term) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void searchChats(term).then((results) => {
        if (active) { setFound({ query: term, results }); setError(""); }
      }).catch(() => { if (active) setError("Nie udało się przeszukać wiadomości."); });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query]);
  const term = query.trim();
  const contentMatches = found.query === term ? found.results : [];
  const titleMatches = term ? chats.filter((chat) => chat.title.toLocaleLowerCase().includes(term.toLocaleLowerCase())) : chats.slice(0, 5);
  const matches = [
    ...titleMatches.map((chat) => ({ chat, excerpt: contentMatches.find((item) => item.chat.id === chat.id)?.excerpt ?? "" })),
    ...contentMatches.filter((item) => !titleMatches.some((chat) => chat.id === item.chat.id)),
  ];
  const commands = [
    { title: "Nowy czat", detail: "Utwórz pustą rozmowę", icon: <Plus size={15} />, run: onNew },
    { title: "Panel aktywności", detail: "Pokaż ostatnie wiadomości i routing", icon: <Activity size={15} />, run: onActivity },
    { title: "Modele i dostawcy", detail: "Ustawienia połączeń", icon: <Cpu size={15} />, run: onSettings },
    { title: "Profil", detail: "Lokalne statystyki", icon: <Bot size={15} />, run: onProfile },
    { title: "Aktualizacje", detail: "Wersja i preferencje", icon: <RefreshCw size={15} />, run: onUpdates },
  ].filter(item => !term || item.title.toLocaleLowerCase().includes(term.toLocaleLowerCase()));
  const entries = [...commands.map(command => ({ kind: "command" as const, key: command.title, title: command.title, subtitle: command.detail, icon: command.icon, run: command.run })),
    ...matches.map(({ chat, excerpt }) => ({ kind: "chat" as const, key: chat.id, title: chat.title, subtitle: excerpt, icon: <MessageSquare size={15} />, run: () => onSelect(chat) }))];
  return <motion.div className="dialog-backdrop search-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <motion.div className="search-dialog" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
      <div className="search-input-row"><Search size={17} /><input autoFocus aria-label="Szukaj w rozmowach" value={query} placeholder="Szukaj w rozmowach…"
        onChange={(event) => { setQuery(event.target.value); setSelected(0); setError(""); }}
        onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
              setSelected((index) => Math.max(0, Math.min(entries.length - 1, index + (event.key === "ArrowDown" ? 1 : -1))));
            } else if (event.key === "Enter" && entries[selected]) { event.preventDefault(); onClose(); entries[selected].run(); }
        }} /><kbd>ESC</kbd></div>
      <div className="search-results"><span className="eyebrow">POLECENIA I ROZMOWY</span>
        {entries.map((entry, index) => <button key={entry.key} className={index === selected ? "search-selected" : ""}
          onMouseEnter={() => setSelected(index)} onClick={() => { onClose(); entry.run(); }}>
          {entry.icon}<span><b>{entry.title}</b>{entry.subtitle && <small>{entry.subtitle}</small>}</span><ArrowRight size={13} />
        </button>)}
        {error && <div className="no-results">{error}</div>}
        {entries.length === 0 && !error && <div className="no-results">Brak wyników dla „{query}”</div>}
      </div>
      <div className="search-footer"><span>↑↓ nawiguj</span><span>↵ otwórz</span><span>ESC zamknij</span></div>
    </motion.div>
  </motion.div>;
}
