import vaneIcon from "../assets/vane-icon.png";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity, ArrowRight, ArrowUp, Bot, Check, ChevronDown, ChevronRight, ClipboardCheck,
  CircleHelp, Command, Cpu, ExternalLink, FileText, Gauge, GitCompareArrows,
  ImagePlus, Layers3, RefreshCw, Menu, MessageSquare, Moon, MoreHorizontal, Plus, Search, Settings2,
  ShieldCheck, Sparkles, Sun, WandSparkles, X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { TeamRunner } from "./TeamRunner";
import { MemoryView } from "./MemoryView";
import { RankingView } from "./RankingView";
import { McpView } from "./McpView";
import { ReviewView } from "./ReviewView";
import { ProfileView } from "./ProfileView";
import { UpdatesView } from "./UpdatesView";
import { getProfile, updateProfile, type LocalProfile } from "../lib/localSettings";
import { conversationMarkdown } from "../lib/conversationMarkdown";
import { readUiPreferences, writeUiPreferences } from "../lib/preferences";
import {
  assignChatSpace, getChatSpace, callMcpTool, chooseWinner, compareMessage, createChat, deleteChat, deleteRole, generateImage, generatedImageUrl, getMessages, getOllamaUrl, getProviders, getUsageSummary, isNative, listChats, listMcpServers, listModels, listRoles, removeApiKey, renameChat, searchChats,
  registerLocalModels, stopGeneration, saveApiKey, saveOllamaUrl, saveRole, sendMessage,
} from "../lib/bridge";
import type { AgentRole, ChatDelta, ChatSummary, Message, ModelOption, ProviderStatus, UsageSummary, ViewKey } from "../lib/types";

const emptyChat: ChatSummary = { id: "demo-1", title: "Nowa rozmowa", updatedAt: new Date().toISOString() };

export function App() {
  const [preferences, setPreferences] = useState(readUiPreferences);
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [activeChat, setActiveChat] = useState<ChatSummary>(emptyChat);
  const [messages, setMessages] = useState<Message[]>([]);
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [view, setView] = useState<ViewKey>("chat");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [localProfile, setLocalProfile] = useState<LocalProfile | null>(null);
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
  const shortcutModifier = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";
  const [sidebarOpen, setSidebarOpen] = useState(true);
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
    const [chatItems, providerItems] = await Promise.all([listChats(), getProviders()]);
    setChats(chatItems);
    setProviders(providerItems);
    setRoles(await listRoles());
    setUsage(await getUsageSummary());
    const first = chatItems[0] ?? (isNative ? null : emptyChat);
    if (first) {
      setActiveChat(first);
      setMessages(await getMessages(first.id));
    } else {
      const chat = await createChat();
      setChats([chat]);
      setActiveChat(chat);
      setMessages([]);
    }
  }, []);
  const refreshProviders = () => { void getProviders().then(setProviders); };

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); void newChat(); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") { event.preventDefault(); setSearchOpen(true); }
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

  const connectedCount = providers.filter((provider) => provider.connected).length;
  const greetingName = useMemo(() => new Intl.DateTimeFormat("pl-PL", { hour: "numeric" }).format(new Date()), []);

  const openChat = async (chat: ChatSummary) => {
    activeChatIdRef.current = chat.id;
    setActiveChat(chat);
    setView("chat");
    setMessages(await getMessages(chat.id));
  };

  const newChat = async () => {
    const space = isNative ? await getChatSpace(activeChatIdRef.current) : null;
    const chat = await createChat();
    if (space) await assignChatSpace(chat.id, space);
    activeChatIdRef.current = chat.id;
    setChats((current) => [chat, ...current]);
    setActiveChat(chat);
    setMessages([]);
    setView("chat");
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

  const submit = async (content: string, image = false) => {
    if (!content.trim() || busy) return;
    if (compareMode && (!selectedModel || !compareModel)) { await openModelPicker("primary"); return; }
    setBusy(true);
    stopRequested.current = false;
    generationChat.current = activeChat.id;
    setCanStop(!!generationChat.current);
    setDraftPrompt("");
    const userMessage: Message = { id: crypto.randomUUID(), role: "user", content, createdAt: new Date().toISOString() };
    setMessages((current) => [...current, userMessage]);
    if (activeChat.title === "Nowa rozmowa") {
      const title = content.slice(0, 42) + (content.length > 42 ? "…" : "");
      setActiveChat((current) => ({ ...current, title }));
      setChats((current) => current.map((chat) => chat.id === activeChat.id ? { ...chat, title } : chat));
    }
    try {
      if (image) {
        const result = await generateImage(activeChat.id, content);
        if (result) setMessages((current) => [...current, result]);
        else setNotice("Generowanie obrazu zatrzymane.");
      } else if (compareMode && selectedModel && compareModel) {
        await compareMessage(activeChat.id, content, [selectedModel, compareModel], applyDelta);
      } else {
        await sendMessage(activeChat.id, content, applyDelta, selectedModel ?? undefined, activeRole?.id, mcpIds);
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

  const navigate = (next: ViewKey) => setView(next);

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

  return (
    <main className={darkMode ? "shell" : "shell light"}>
      <aside className={`sidebar ${sidebarOpen ? "" : "collapsed"}`}>
        <div className="brand-row">
          <div className="brand-mark vane-brand"><img src={vaneIcon} alt="" /></div>
          {sidebarOpen && <span className="brand-name">Vane <span>Code</span></span>}
          <button className="icon-button sidebar-collapse" title="Zwiń pasek" onClick={() => setSidebarOpen(!sidebarOpen)}><Menu size={16} /></button>
        </div>

        <div className="workspace-chip"><div className="workspace-avatar">{initials[0]}</div>{sidebarOpen && <><div className="workspace-copy"><b>Workspace</b><small>Personal space</small></div><ChevronDown size={14} /></>}</div>

        <div className="sidebar-actions">
          <button className="new-chat-button" onClick={newChat}><Plus size={16} />{sidebarOpen && <span>Nowy czat</span>}<kbd>{sidebarOpen ? shortcutModifier + " K" : ""}</kbd></button>
          {sidebarOpen && <button className="search-button" onClick={() => setSearchOpen(true)}><Search size={15} /><span>Szukaj</span><kbd>{shortcutModifier} F</kbd></button>}
        </div>

        <div className="side-section">
          {sidebarOpen && <span className="section-label">PRZESTRZEŃ</span>}
          <NavButton active={view === "chat"} icon={<MessageSquare size={16} />} label="Czaty" onClick={() => navigate("chat")} collapsed={!sidebarOpen} />
          <NavButton active={view === "memory"} icon={<Layers3 size={16} />} label="Pamięć projektu" onClick={() => navigate("memory")} collapsed={!sidebarOpen} />
          <NavButton active={view === "teams"} icon={<Bot size={16} />} label="Zespoły" onClick={() => navigate("teams")} collapsed={!sidebarOpen} />
          <NavButton active={view === "ranking"} icon={<Gauge size={16} />} label="Ranking modeli" onClick={() => navigate("ranking")} collapsed={!sidebarOpen} />
          <NavButton active={view === "mcp"} icon={<Command size={16} />} label="Integracje MCP" onClick={() => navigate("mcp")} collapsed={!sidebarOpen} />
          <NavButton active={view === "updates"} icon={<RefreshCw size={16} />} label="Aktualizacje" onClick={() => navigate("updates")} collapsed={!sidebarOpen} />
          <NavButton active={view === "review"} icon={<ClipboardCheck size={16} />} label="Przegląd wydania" onClick={() => navigate("review")} collapsed={!sidebarOpen} />
        </div>

        <div className="side-section chat-section">
          {sidebarOpen && <div className="section-heading"><span className="section-label">OSTATNIE</span><button className="tiny-icon" title="Zarządzaj bieżącą rozmową" onClick={() => setManagingChat(activeChat)}><MoreHorizontal size={15} /></button></div>}
          {sidebarOpen && chats.slice(0, 7).map((chat) => <button key={chat.id} className={`chat-link ${chat.id === activeChat.id ? "selected" : ""}`} onClick={() => void openChat(chat)} onContextMenu={(event) => { event.preventDefault(); setManagingChat(chat); }}><span className="chat-link-dot" />{chat.title}</button>)}
        </div>

        <div className="sidebar-bottom">
          {sidebarOpen && usage.totalRequests > 0 && <button className="usage-summary" onClick={() => setView("ranking")}><Gauge size={14} /><span><b>{usage.localRequests} żądań lokalnych</b><small>{usage.totalRequests} łącznie · {usage.todayRequests} dzisiaj</small>{usage.estimatedSavingsPln != null && <small>Szacowana oszczędność {usage.estimatedSavingsPln.toLocaleString("pl-PL", { style: "currency", currency: "PLN" })}</small>}</span></button>}
          <div className={`provider-status ${sidebarOpen ? "" : "centered"}`}>
            <div className="provider-stack"><span className="provider-orb ollama"><Cpu size={12} /></span><span className="provider-orb openai"><Sparkles size={11} /></span></div>
            {sidebarOpen && <div className="provider-summary"><b>{connectedCount} podłączone</b><small>{connectedCount ? "Router gotowy" : "Skonfiguruj dostawcę"}</small></div>}
            {sidebarOpen && <button className="tiny-icon" title="Ustawienia dostawców" onClick={() => setSettingsOpen(true)}><ChevronRight size={15} /></button>}
          </div>
          <button className={`profile-button ${sidebarOpen ? "" : "centered"}`} onClick={() => setView("profile")}><div className="profile-avatar" style={{ backgroundColor: localProfile?.color }}>{localProfile?.initials || initials}</div>{sidebarOpen && <><span className="profile-name">{localProfile?.name || displayName || "Profil lokalny"}</span><Settings2 size={15} /></>}</button>
        </div>
      </aside>

      <section className="main-panel">
        <header className="topbar">
          <div className="breadcrumbs"><span>{view === "profile" ? "Profil" : view === "updates" ? "Aktualizacje" : view === "chat" ? "Czaty" : view === "memory" ? "Pamięć projektu" : view === "teams" ? "Zespoły agentów" : view === "ranking" ? "Ranking modeli" : view === "review" ? "Przegląd wydania" : "Integracje MCP"}</span><ChevronRight size={13} /><b>{view === "chat" ? activeChat.title : "Workspace"}</b></div>
          <div className="topbar-right"><div className="privacy-label"><ShieldCheck size={14} /><span>Lokalnie i prywatnie</span></div><button className="icon-button theme-toggle" title="Zmień motyw" onClick={() => setDarkMode(!darkMode)}>{darkMode ? <Sun size={16} /> : <Moon size={16} />}</button><button className="icon-button" title="Pomoc" aria-label="Pomoc" onClick={() => setHelpOpen(true)}><CircleHelp size={16} /></button></div>
        </header>

        <div className="content-wrap">
          {view === "chat" ? (
            <>
              {messages.length === 0 ? <Welcome name={displayName} time={greetingName} onSuggestion={submit} onSettings={() => { if (connectedCount) setSettingsOpen(true); else { setOnboardingStep(0); setOnboardingOpen(true); } }} /> : <div className={`conversation ${compareMode ? "compare" : ""}`}>
                <div className="message-list">
                  {messages.map((message, index) => {
                    const id = message.comparisonId;
                    if (!id) return <MessageRow key={message.id} message={message} mcpIds={mcpIds} onToolResult={(result) => setDraftPrompt(result)} routeOpen={routeOpen === message.id} onToggleRoute={() => setRouteOpen(routeOpen === message.id ? null : message.id)} onChooseModel={() => void openModelPicker("primary")} />;
                    if (messages.slice(0, index).some((item) => item.comparisonId === id)) return null;
                    return <div className="comparison-grid" key={id}>{messages.filter((item) => item.comparisonId === id).map((item) => <div className="comparison-card" key={item.id}><b>{item.modelId}</b><ReactMarkdown remarkPlugins={[remarkGfm]}>{item.content || "Oczekiwanie na odpowiedź…"}</ReactMarkdown><button disabled={busy || !item.done} onClick={() => void pickWinner(id, item.id)}>{messages.filter((item) => item.comparisonId === id).length > 1 ? "Wybierz odpowiedź" : "Dodaj do rozmowy"}</button></div>)}</div>;
                  })}
                  {busy && <div className="assistant-row pending"><div className="assistant-avatar"><Sparkles size={14} /></div><div><div className="thinking"><i /><i /><i /></div><span>Router dobiera model…</span></div></div>}
                  <div ref={endRef} />
                </div>
              </div>}
              <div className="composer-wrap">
                {activeRole && <div className="composer-context"><Bot size={13} />{activeRole.name}<button onClick={() => setActiveRole(null)}>Usuń rolę <X size={12} /></button></div>}
                {messages.length > 0 && <div className="composer-context"><span className="context-pulse" />Router aktywny <span className="context-sep">·</span> {connectedCount ? `${connectedCount} dostawców gotowych` : "brak podłączonych modeli"}<button onClick={() => setSettingsOpen(true)}>Konfiguruj <ArrowRight size={12} /></button></div>}
                <Composer canStop={canStop} onStop={() => void stop()} onMcp={() => setMcpPicker(true)} mcpCount={mcpIds.length} initialDraft={draftPrompt} onSubmit={submit} busy={busy} onCompare={() => { setCompareMode(!compareMode); if (!compareMode) void openModelPicker(selectedModel ? "compare" : "primary"); }} compareMode={compareMode} onSettings={() => void openModelPicker("primary")} modelLabel={selectedModel?.modelId} />
                <div className="composer-foot"><span><ShieldCheck size={12} />Twoje rozmowy zostają na tym urządzeniu</span><span><kbd>↵</kbd> wyślij <kbd>⇧ ↵</kbd> nowa linia</span></div>
              </div>
            </>
          ) : view === "profile" ? <ProfileView onProfileChange={(p) => { setLocalProfile(p); setPreferences(current => ({ ...current, displayName: p.name })); }} /> : view === "updates" ? <UpdatesView busy={busy} /> : view === "ranking" ? <RankingView onRunBenchmark={(prompt, model) => {
            if (busy) return;
            void newChat().then(() => { setSelectedModel(model); setCompareMode(false); setActiveRole(null); setMcpIds([]); setDraftPrompt(prompt); })
              .catch(() => setNotice("Nie udało się otworzyć zadania."));
          }} /> : view === "memory" ? <MemoryView chatId={activeChat.id} chatTitle={activeChat.title} busy={busy} /> : view === "teams" ? <TeamsView roles={roles} onImportedRoles={(items) => setRoles((current) => [...current, ...items])} busy={busy} onRun={(task, team) => void runTeam(task, team)} onSave={storeRole} onDelete={removeRole} onUse={(role) => { setActiveRole(role); setView("chat"); }} /> : view === "review" ? <ReviewView onPropose={(prompt) => { setDraftPrompt(prompt); setCompareMode(false); setView("chat"); }} /> : <McpView />}
        </div>
      </section>

      <AnimatePresence>{helpOpen && <motion.div className="dialog-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) setHelpOpen(false); }}>
        <section className="settings-dialog model-dialog" role="dialog" aria-modal="true" aria-label="Pomoc">
          <header className="dialog-header"><div><span className="eyebrow">VANE CODE</span><h2>Pomoc</h2></div>
            <button className="icon-button" aria-label="Zamknij" onClick={() => setHelpOpen(false)}><X size={16} /></button></header>
          <div className="memory-editor help-content">
            <p>Podłącz dostawcę, a następnie napisz zadanie w czacie. Router wybierze dostępny model na podstawie rankingu i limitów.</p>
            <p>Rozwiń etykietę pod odpowiedzią, aby sprawdzić wybór modelu. W pamięci projektu zapiszesz wspólny kontekst rozmów.</p>
            <dl><dt>Ctrl + K</dt><dd>Nowa rozmowa</dd><dt>Ctrl + F</dt><dd>Szukaj rozmów</dd><dt>Shift + Enter</dt><dd>Nowa linia</dd><dt>Esc</dt><dd>Zamknij okno</dd></dl>
            <button className="secondary-cta" onClick={() => { setHelpOpen(false); setSettingsOpen(true); }}>Ustawienia dostawców</button>
          </div>
        </section>
      </motion.div>}</AnimatePresence>
      <AnimatePresence>{settingsOpen && <SettingsDialog onOpenCodeModels={async () => {
        try {
          const available = (await listModels()).filter(model => model.providerId === "opencode");
          if (!available.length) { setNotice("Brak modeli OpenCode. Sprawdź instalację i konfigurację w OpenCode."); return; }
          setModels(available); setCompareMode(false); setSettingsOpen(false); setModelPicker("primary"); setView("chat");
        } catch { setNotice("Nie udało się odczytać modeli OpenCode."); }
      }} onNavigate={(target) => { setSettingsOpen(false); setView(target); }} providers={providers} onClose={() => { setSettingsOpen(false); if (returnToOnboarding) { setReturnToOnboarding(false); setOnboardingOpen(true); } }} onRefresh={refreshProviders} onNotice={setNotice} />}</AnimatePresence>
      <AnimatePresence>{onboardingOpen && <Onboarding initialStep={onboardingStep} providers={providers} onClose={closeOnboarding} onConfigure={() => { setOnboardingStep(1); setOnboardingOpen(false); setReturnToOnboarding(true); setSettingsOpen(true); }} onStart={() => { closeOnboarding(); setView("chat"); }} />}</AnimatePresence>
      <AnimatePresence>{managingChat && <ChatManager chat={managingChat} onClose={() => setManagingChat(null)} onRename={renameCurrentChat} onDelete={deleteCurrentChat} />}</AnimatePresence>
      <AnimatePresence>{modelPicker && <ModelPicker models={models} target={modelPicker} current={modelPicker === "primary" ? selectedModel : compareModel} exclude={modelPicker === "compare" ? selectedModel : null} onClose={() => setModelPicker(null)} onSettings={() => { setModelPicker(null); setSettingsOpen(true); }} onPick={(model) => { if (modelPicker === "primary") { setSelectedModel(model); if (compareMode && model) { setModelPicker("compare"); return; } if (!model) setCompareMode(false); } else setCompareModel(model); setModelPicker(null); }} />}</AnimatePresence>
      <AnimatePresence>{mcpPicker && <McpPicker selected={mcpIds} onSave={(ids) => { setMcpIds(ids); setMcpPicker(false); }} onClose={() => setMcpPicker(false)} onManage={() => { setMcpPicker(false); setView("mcp"); }} />}</AnimatePresence>
      <AnimatePresence>{searchOpen && <SearchDialog chats={chats} onClose={() => setSearchOpen(false)} onSelect={(chat) => { setSearchOpen(false); void openChat(chat); }} />}</AnimatePresence>
      <AnimatePresence>{notice && <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="toast"><CircleHelp size={15} />{notice}<button onClick={() => setNotice("")}><X size={14} /></button></motion.div>}</AnimatePresence>
    </main>
  );
}

function NavButton({ active, icon, label, onClick, collapsed, badge }: { active: boolean; icon: React.ReactNode; label: string; onClick: () => void; collapsed: boolean; badge?: string }) {
  return <button className={`nav-button ${active ? "active" : ""}`} title={collapsed ? label : undefined} onClick={onClick}>{icon}{!collapsed && <><span>{label}</span>{badge && <small className="nav-badge">{badge}</small>}</>}</button>;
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

function Onboarding({ initialStep, providers, onClose, onConfigure, onStart }: {
  initialStep: number; providers: ProviderStatus[]; onClose: () => void; onConfigure: () => void; onStart: () => void;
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
  return <motion.div className="dialog-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><motion.section className="settings-dialog model-dialog onboarding-dialog" initial={{ y: 10 }} animate={{ y: 0 }}><header className="dialog-header"><span className="eyebrow">START / {step + 1} Z 3</span><button className="icon-button" onClick={onClose}><X size={16} /></button></header><div className="onboarding-body"><div className="onboarding-progress">{titles.map((title, index) => <i key={title} className={index <= step ? "active" : ""} />)}</div><h2>{titles[step]}</h2><p>{descriptions[step]}</p>{step === 1 && <div className="notes-list">{providers.filter((provider) => provider.detail !== "Wkrótce").map((provider) => <div className="note-card" key={provider.id}><span>{provider.name}</span><small>{provider.connected ? "Połączono" : "Niepołączony"}</small></div>)}</div>}{step === 1 && connected.some((provider) => provider.id === "ollama") && <div className="memory-editor"><small>Dodaj pobrane modele Ollama do rankingu bez oceny benchmarkowej.</small><button className="secondary-cta" onClick={() => void importModels()}>Dodaj modele Ollama</button><small>{importNotice}</small></div>}<div className="onboarding-actions">{step > 0 && <button className="tool-pill" onClick={() => setStep(step - 1)}>Wstecz</button>}{step === 0 && <button className="secondary-cta" onClick={onConfigure}>Konfiguruj dostawców <ArrowRight size={14} /></button>}{step === 1 && connected.length === 0 && <button className="secondary-cta" onClick={onConfigure}>Konfiguruj dostawców</button>}{step < 2 ? <button className="secondary-cta" onClick={() => setStep(step + 1)}>Dalej <ArrowRight size={14} /></button> : <button className="secondary-cta" onClick={onStart}>Otwórz czat <ArrowRight size={14} /></button>}</div></div></motion.section></motion.div>;
}

function Welcome({ name, time: _time, onSuggestion, onSettings }: { name: string; time: string; onSuggestion: (prompt: string) => void; onSettings: () => void }) {
  return <div className="welcome-screen">
    <div className="welcome-kicker"><span className="kicker-star"><img src={vaneIcon} alt="" width={18} height={18} /></span>Vane Code · Inteligentny routing</div>
    <h1>{name ? `Hej, ${name}` : "Hej"}<span className="greeting-period">.</span><br /><em>Co dziś tworzymy?</em></h1>
    <p className="welcome-copy">Jedno miejsce dla Twoich modeli. Vane Code dobierze właściwy model do zadania — i pokaże Ci dlaczego.</p>
    <div className="quick-grid">
      <Suggestion icon={<FileText size={17} />} title="Napisz coś" text="Post, mail lub dokument" onClick={() => onSuggestion("Napisz krótki, konkretny tekst o tym, jak AI może pomóc małym zespołom.")} />
      <Suggestion icon={<Command size={17} />} title="Zbuduj coś" text="Kod, architektura, debug" onClick={() => onSuggestion("Zaproponuj strukturę React komponentu do zarządzania listą zadań.")} />
      <Suggestion icon={<WandSparkles size={17} />} title="Wymyśl coś" text="Pomysły i kreatywne kierunki" onClick={() => onSuggestion("Wymyśl trzy wyraziste kierunki wizualne dla produktu AI dla twórców.")} />
      <Suggestion icon={<Search size={17} />} title="Zbadaj temat" text="Porównanie i research" onClick={() => onSuggestion("Porównaj podejścia do lokalnego przechowywania kluczy API w aplikacji desktopowej.")} />
    </div>
    <div className="welcome-bottom"><div className="welcome-note"><span className="welcome-note-icon"><Gauge size={14} /></span><div><b>Router uczy się Twoich preferencji</b><small>Każdy wybór modelu pozostaje jawny i zmienialny.</small></div></div><button className="connect-cta" onClick={onSettings}>Podłącz pierwszy model <ArrowRight size={14} /></button></div>
  </div>;
}

function Suggestion({ icon, title, text, onClick }: { icon: React.ReactNode; title: string; text: string; onClick: () => void }) {
  return <button className="suggestion-card" onClick={onClick}><span className="suggestion-icon">{icon}</span><span className="suggestion-copy"><b>{title}</b><small>{text}</small></span><ArrowUp size={14} className="suggestion-arrow" /></button>;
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

function Composer({ initialDraft, onSubmit, busy, canStop, onStop, onCompare, compareMode, onSettings, modelLabel, onMcp, mcpCount }: { canStop: boolean; onStop: () => void; initialDraft: string; onSubmit: (text: string, image?: boolean) => void; busy: boolean; onCompare: () => void; compareMode: boolean; onSettings: () => void; modelLabel?: string; onMcp: () => void; mcpCount: number }) {
  const [value, setValue] = useState(initialDraft);
  const lastDraft = useRef(initialDraft);
  useEffect(() => {
    if (initialDraft && initialDraft !== lastDraft.current) {
      setValue((current) => current ? `${current}\n\n${initialDraft}` : initialDraft);
    }
    lastDraft.current = initialDraft;
  }, [initialDraft]);
  const [imageMode, setImageMode] = useState(false);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const submit = () => { if (!value.trim() || busy) return; onSubmit(value.trim(), imageMode && !compareMode); setValue(""); if (textarea.current) textarea.current.style.height = "auto"; };
  return <div className="composer-box"><textarea ref={textarea} value={value} onChange={(event) => { setValue(event.target.value); event.target.style.height = "auto"; event.target.style.height = `${Math.min(event.target.scrollHeight, 180)}px`; }} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); submit(); } }} placeholder={imageMode && !compareMode ? "Opisz obraz do wygenerowania…" : "Napisz wiadomość…"} rows={1} /><div className="composer-toolbar"><div className="composer-tools"><button className="tool-pill" onClick={onSettings}><span className="auto-mode-dot" />{modelLabel ?? "Auto"} <ChevronDown size={12} /></button><button className={`tool-pill ${mcpCount ? "selected" : ""}`} disabled={compareMode || imageMode} onClick={onMcp}><Command size={13} />MCP{mcpCount ? ` · ${mcpCount}` : ""}</button><button className={`tool-pill ${imageMode && !compareMode ? "selected" : ""}`} disabled={compareMode} onClick={() => setImageMode(!imageMode)}><ImagePlus size={13} />Obraz</button><button className={`tool-pill compare-pill ${compareMode ? "selected" : ""}`} onClick={() => { setImageMode(false); onCompare(); }}><GitCompareArrows size={13} />Porównaj</button></div><button className={`send-button ${value.trim() || canStop ? "ready" : ""}`} aria-label={canStop ? "Zatrzymaj generowanie" : "Wyślij wiadomość"} title={canStop ? "Zatrzymaj generowanie" : "Wyślij wiadomość"} disabled={canStop ? false : !value.trim() || busy} onClick={canStop ? onStop : submit}>{canStop ? <span className="stop-square" /> : busy ? <span className="send-spinner" /> : <ArrowUp size={16} />}</button></div></div>;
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
  return <motion.div className="dialog-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><motion.section className="settings-dialog model-dialog" initial={{ y: 8 }} animate={{ y: 0 }}><header className="dialog-header"><div><span className="eyebrow">ROUTING</span><h2>{target === "primary" ? "Wybierz model" : "Wybierz drugi model"}</h2></div><button className="icon-button" onClick={onClose}><X size={16} /></button></header><div className="model-list">{target === "primary" && <button className="model-option" onClick={() => onPick(null)}><Sparkles size={16} /><span>Auto<small>Router wybiera model dla zadania</small></span>{!current && <Check size={14} />}</button>}{models.filter((model) => !exclude || model.modelId !== exclude.modelId || model.providerId !== exclude.providerId).map((model) => <button key={`${model.providerId}:${model.modelId}`} className="model-option" onClick={() => onPick(model)}><Cpu size={16} /><span>{model.modelId}<small>{model.providerId}</small></span>{current?.modelId === model.modelId && current.providerId === model.providerId && <Check size={14} />}</button>)}{models.length === 0 && <p className="empty-notes">Brak dostępnych modeli z rankingu.</p>}</div><div className="dialog-footer"><span>Modele dostępne lokalnie lub przez API</span><button onClick={onSettings}>Konfiguruj <ExternalLink size={12} /></button></div></motion.section></motion.div>;
}

function SettingsDialog({ onOpenCodeModels, onNavigate, providers, onClose, onRefresh, onNotice }: { onOpenCodeModels: () => void; onNavigate: (target: "profile" | "updates") => void; providers: ProviderStatus[]; onClose: () => void; onRefresh: () => void; onNotice: (text: string) => void }) {
  const [selected, setSelected] = useState("ollama");
  const [apiKey, setApiKey] = useState("");
  const [ollamaUrl, setOllamaUrl] = useState("http://localhost:11434");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    void getOllamaUrl().then((url) => { if (active) setOllamaUrl(url); }).catch(() => {
      if (active) onNotice("Nie udało się odczytać adresu Ollama.");
    });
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
        {selected === "opencode" ? <><p className="field-help">Vane Code korzysta z zainstalowanego OpenCode i modeli dostępnych w tej aplikacji. Konto i API konfigurujesz w OpenCode. Generowanie działa w trybie planowania.</p>
          <div className="local-actions"><button className="save-provider" disabled={!selectedProvider?.connected} onClick={onOpenCodeModels}>Wybierz model OpenCode <ArrowRight size={14} /></button></div>
          <button className="remove-key" onClick={onRefresh}>Odśwież wykrywanie</button></> : selected === "ollama" ? <><label className="field-label">Adres lokalny</label><input className="text-input" value={ollamaUrl} onChange={(event) => setOllamaUrl(event.target.value)} placeholder="http://localhost:11434" /><p className="field-help">Upewnij się, że Ollama działa na tym urządzeniu. Vane Code nie wysyła żądań do zewnętrznego serwera.</p></> : selectedProvider?.detail === "Wkrótce" ? <div className="coming-soon"><span><Activity size={15} /></span><b>Wsparcie w przygotowaniu</b><small>Na początek dostępne są Ollama i OpenAI. Adaptery pozostałych dostawców dołączymy wkrótce.</small></div> : <><label className="field-label">Klucz API</label><input className="text-input" type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={selectedProvider?.connected ? "Wpisz nowy klucz, aby go zmienić" : "sk-••••••••••••••••••••"} autoComplete="off" /><p className="field-help">Klucz jest zapisany w Windows Credential Manager. Nie trafia do bazy czatów ani na serwer Vane Code.</p>{selectedProvider?.connected && <button className="remove-key" onClick={async () => { await removeApiKey(selected); onRefresh(); onNotice("Klucz został usunięty z magazynu systemowego."); }}>Usuń zapisany klucz</button>}</>}
        {selected !== "opencode" && <div className="provider-form-bottom"><div className="secure-note"><ShieldCheck size={14} /><span>Szyfrowanie i przechowywanie systemowe</span></div><button className="save-provider" onClick={() => void save()} disabled={saving || (selected !== "ollama" && !apiKey.trim() && !selectedProvider?.connected) || selectedProvider?.detail === "Wkrótce"}>{saving ? "Zapisywanie…" : "Zapisz dostawcę"}<ArrowRight size={14} /></button></div>}
      </div></div>
    <div className="dialog-footer"><span><span className="router-health-dot" />Routing lokalny aktywny</span><button onClick={() => onNotice("Ranking modeli: plik ranking.v1.json")}>Ranking modeli <ExternalLink size={12} /></button></div>
  </motion.section></motion.div>;
}

function SearchDialog({ chats, onClose, onSelect }: { chats: ChatSummary[]; onClose: () => void; onSelect: (chat: ChatSummary) => void }) {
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
  const titleMatches = chats.filter((chat) => chat.title.toLocaleLowerCase().includes(term.toLocaleLowerCase()));
  const matches = [
    ...titleMatches.map((chat) => ({ chat, excerpt: contentMatches.find((item) => item.chat.id === chat.id)?.excerpt ?? "" })),
    ...contentMatches.filter((item) => !titleMatches.some((chat) => chat.id === item.chat.id)),
  ];
  return <motion.div className="dialog-backdrop search-backdrop" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
    onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <motion.div className="search-dialog" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}>
      <div className="search-input-row"><Search size={17} /><input autoFocus value={query} placeholder="Szukaj w rozmowach…"
        onChange={(event) => { setQuery(event.target.value); setSelected(0); setError(""); }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setSelected((index) => Math.max(0, Math.min(matches.length - 1, index + (event.key === "ArrowDown" ? 1 : -1))));
          } else if (event.key === "Enter" && matches[selected]) { event.preventDefault(); onSelect(matches[selected].chat); }
        }} /><kbd>ESC</kbd></div>
      <div className="search-results"><span className="eyebrow">ROZMOWY</span>
        {matches.map(({ chat, excerpt }, index) => <button key={chat.id} className={index === selected ? "search-selected" : ""}
          onMouseEnter={() => setSelected(index)} onClick={() => onSelect(chat)}>
          <MessageSquare size={15} /><span><b>{chat.title}</b>{term && excerpt && <small>{excerpt}</small>}</span><ArrowRight size={13} />
        </button>)}
        {error && <div className="no-results">{error}</div>}
        {matches.length === 0 && !error && <div className="no-results">Brak wyników dla „{query}”</div>}
      </div>
      <div className="search-footer"><span>↑↓ nawiguj</span><span>↵ otwórz</span><span>ESC zamknij</span></div>
    </motion.div>
  </motion.div>;
}
