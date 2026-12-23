import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import packageInfo from "../../package.json";
import { TeamRunner } from "./TeamRunner";
import { ChatSidebar, Dock, Inspector, TopBar, buildWeek, dayKey } from "./workspace/WorkspaceShell";
import { Composer } from "./workspace/Composer";
import { Icon } from "./workspace/icons";
import { reducedMotion, spark } from "./workspace/anim";
import { MemoryView } from "./MemoryView";
import { RankingView } from "./RankingView";
import { McpView } from "./McpView";
import { ReviewView } from "./ReviewView";
import { ProfileView } from "./ProfileView";
import { UpdatesView } from "./UpdatesView";
import { getProfile, getProfileStats, getActivityHeatmap, updateProfile, appIdle, type LocalProfile, type ProfileStats, type UsageDay } from "../lib/localSettings";
import { conversationMarkdown } from "../lib/conversationMarkdown";
import { readUiPreferences, writeUiPreferences } from "../lib/preferences";
import {
  assignChatSpace, clearChat, createSpace, getChatSpace, beginProviderLogin, getOpenCodePath, saveOpenCodePath, getOpenCodeUrl, saveOpenCodeUrl, launchOpenCode, callMcpTool, chooseWinner, compareMessage, createChat, deleteChat, deleteRole, generateImage, generatedImageUrl, getMessages, getOllamaUrl, getProviders, getUsageSummary, isNative, listBudgets, listChats, listMcpServers, listModels, listRoles, removeApiKey, renameChat, searchChats,
  registerLocalModels, stopGeneration, saveApiKey, saveOllamaUrl, saveRole, sendMessage,
  getCodeProject, setCodeProject,
} from "../lib/bridge";
import type { AgentRole, ChatDelta, ChatSummary, ImageAttachment, Message, ModelBudget, ModelOption, ProviderStatus, UsageSummary, ViewKey } from "../lib/types";
import vaneIcon from "../assets/vane-icon.png";

const emptyChat: ChatSummary = { id: "demo-1", title: "Nowa rozmowa", updatedAt: new Date().toISOString() };
const chatStarters = ["Pomóż mi wymyślić mechanikę gry", "Oceń mój pomysł na aplikację", "Wytłumacz mi ten błąd", "Ułóż plan na dziś"];

type Tpl = { title: string; prompt: string; blocks: [string, string][] };
const u = (s: string, c = ""): [string, string] => [s, c];
const TPL: Tpl[] = [
  { title: "Strona WWW", prompt: "Zbuduj prostą stronę dla mojego projektu: nagłówek, opis i przycisk.", blocks: [
    u("left:10px;top:10px;width:34px;height:7px", "w"), u("left:10px;top:23px;right:40px;height:5px"), u("left:10px;top:33px;right:54px;height:5px"), u("left:10px;top:47px;width:30px;height:12px", "m"),
  ] },
  { title: "Narzędzie w terminalu", prompt: "Napisz narzędzie wiersza poleceń, które porządkuje pliki w folderze.", blocks: [
    u("left:9px;top:11px;width:5px;height:5px", "m"), u("left:19px;top:11px;width:44px;height:5px"), u("left:19px;top:23px;width:70px;height:5px"), u("left:19px;top:35px;width:30px;height:5px"), u("left:9px;top:50px;width:5px;height:9px", "w"),
  ] },
  { title: "Aplikacja webowa", prompt: "Zaprojektuj i zbuduj aplikację webową z panelem i listą zadań.", blocks: [
    u("left:8px;top:8px;bottom:8px;width:22px"), u("left:36px;top:8px;right:8px;height:12px"), u("left:36px;top:26px;width:30%;bottom:8px"), u("right:8px;top:26px;width:26%;bottom:8px", "m"),
  ] },
  { title: "Gra w Robloxie", prompt: "Stwórz w Robloxie system zwierzaków z zapisem ekwipunku.", blocks: [
    u("left:14px;bottom:10px;width:18px;height:18px", "e"), u("left:40px;bottom:10px;width:18px;height:30px"), u("left:66px;bottom:10px;width:18px;height:22px"), u("left:18px;top:10px;width:10px;height:10px;border-radius:50%", "w"),
  ] },
  { title: "Serwer MCP", prompt: "Zbuduj serwer MCP, który łączy agenta z moim API.", blocks: [
    u("left:12px;top:28px;width:14px;height:14px", "w"), u("left:30px;right:30px;top:34px;height:2px"), u("right:12px;top:10px;width:14px;height:14px", "m"), u("right:12px;top:28px;width:14px;height:14px"), u("right:12px;top:46px;width:14px;height:14px"),
  ] },
];
const styleFrom = (s: string) => Object.fromEntries(s.split(";").filter(Boolean).map((part) => {
  const i = part.indexOf(":");
  const key = part.slice(0, i).trim().replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
  return [key, part.slice(i + 1).trim()];
})) as CSSProperties;

const viewTitles: Record<ViewKey, string> = {
  chat: "", memory: "Pamięć projektu", teams: "Zespoły agentów", mcp: "Integracje MCP",
  ranking: "Ranking modeli", review: "Przegląd wydania", profile: "Profil", updates: "Aktualizacje",
};
function readPinned(): string[] {
  try { const value = JSON.parse(localStorage.getItem("vane-code.pinned.v1") ?? "[]"); return Array.isArray(value) ? value.filter((item) => typeof item === "string") : []; } catch { return []; }
}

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
  const [settingsProvider, setSettingsProvider] = useState("ollama");
  const [projectOpen, setProjectOpen] = useState(false);
  const [selfProjectOpen, setSelfProjectOpen] = useState(false);
  const [selfProjectPath, setSelfProjectPath] = useState("");
  const [spacesVersion, setSpacesVersion] = useState(0);
  const [localProfile, setLocalProfile] = useState<LocalProfile | null>(null);
  const [profileStats, setProfileStats] = useState<ProfileStats | null>(null);
  const [activityDays, setActivityDays] = useState<UsageDay[]>([]);
  const [profileDataError, setProfileDataError] = useState("");
  const [litToday, setLitToday] = useState(false);
  const [dayAnim, setDayAnim] = useState(false);
  useEffect(() => {
    let active = true;
    void getProfile().then(async (profile) => {
      if (profile.name === "Profil lokalny" && preferences.displayName.trim()) {
        const name = preferences.displayName.trim().slice(0, 60);
        const initials = name.split(/\s+/).slice(0, 2).map((part) => part[0].toLocaleUpperCase()).join("");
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
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [panelOpen, setPanelOpen] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [chatMenu, setChatMenu] = useState<{ chat: ChatSummary; x: number; y: number } | null>(null);
  const [pinned, setPinned] = useState<string[]>(readPinned);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [sort, setSort] = useState<"recent" | "title">("recent");
  const [sk, setSk] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [selectedModel, setSelectedModel] = useState<ModelOption | null>(null);
  const [compareModel, setCompareModel] = useState<ModelOption | null>(null);
  const [modelPicker, setModelPicker] = useState<"primary" | "compare" | null>(null);
  const [mcpPicker, setMcpPicker] = useState(false);
  const [mcpIds, setMcpIds] = useState<string[]>([]);
  const [roles, setRoles] = useState<AgentRole[]>([]);
  const [usage, setUsage] = useState<UsageSummary>({ totalRequests: 0, localRequests: 0, todayRequests: 0 });
  const [budgets, setBudgets] = useState<ModelBudget[]>([]);
  const [seenVersion, setSeenVersion] = useState(() => { try { return localStorage.getItem("vane-code.updates.seen") ?? ""; } catch { return ""; } });
  const appVersion = packageInfo.version;

  const history = useRef<{ view: ViewKey; chat: ChatSummary }[]>([]);
  const historyPosition = useRef(-1);
  const restoringHistory = useRef(false);
  const [historyIndex, setHistoryIndex] = useState(-1);
  useEffect(() => {
    if (restoringHistory.current) { restoringHistory.current = false; return; }
    const entries = history.current;
    const current = entries[historyPosition.current];
    if (current?.view === view && current.chat.id === activeChat.id) return;
    entries.splice(historyPosition.current + 1);
    entries.push({ view, chat: activeChat });
    historyPosition.current = entries.length - 1;
    setHistoryIndex(historyPosition.current);
  }, [view, activeChat.id]);

  useEffect(() => {
    if (view === "updates" && seenVersion !== appVersion) {
      try { localStorage.setItem("vane-code.updates.seen", appVersion); } catch { /* ignore */ }
      setSeenVersion(appVersion);
    }
  }, [view, seenVersion, appVersion]);
  useEffect(() => {
    if (view === "chat") { setSk(false); return; }
    setSk(true);
    const timer = window.setTimeout(() => setSk(false), 700);
    return () => window.clearTimeout(timer);
  }, [view]);

  useEffect(() => {
    let active = true;
    void Promise.all([getProfileStats(), getActivityHeatmap()]).then(([stats, days]) => {
      if (active) { setProfileStats(stats); setActivityDays(days); setProfileDataError(""); }
    }).catch((error) => { if (active) setProfileDataError(error instanceof Error ? error.message : "Statystyki są niedostępne."); });
    return () => { active = false; };
  }, [usage.totalRequests]);

  // 6.7 Karty: przechył i plama światła
  useEffect(() => {
    if (reducedMotion()) return;
    const move = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.(".card,.stat") as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, s = el.style;
      s.setProperty("--x", x + "px"); s.setProperty("--y", y + "px");
      s.setProperty("--rx", ((0.5 - y / r.height) * 8) + "deg");
      s.setProperty("--ry", ((x / r.width - 0.5) * 8) + "deg");
    };
    window.addEventListener("pointermove", move, { passive: true });
    return () => window.removeEventListener("pointermove", move);
  }, []);
  useEffect(() => {
    const focus = () => { document.title = "Vane Code"; };
    window.addEventListener("focus", focus);
    return () => window.removeEventListener("focus", focus);
  }, []);

  const [activeRole, setActiveRole] = useState<AgentRole | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (!busy) void appIdle().catch(() => {}); }, [busy]);
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [canStop, setCanStop] = useState(false);
  const generationChat = useRef<string | null>(null);
  const stopRequested = useRef(false);
  const stop = async () => {
    if (!generationChat.current) return;
    stopRequested.current = true;
    setCanStop(false);
    try { await stopGeneration(generationChat.current); }
    catch { notify("Nie udało się zatrzymać odpowiedzi.", undefined, true); setCanStop(true); }
  };
  const [notice, setNotice] = useState("");
  const [undo, setUndo] = useState<{ label: string; fn: () => void } | null>(null);
  const noticeTimer = useRef<number | undefined>(undefined);
  const notify = useCallback((text: string, undoAction?: () => void, sticky = false) => {
    window.clearTimeout(noticeTimer.current);
    setNotice(text);
    setUndo(undoAction ? { label: "Cofnij", fn: undoAction } : null);
    if (!sticky) noticeTimer.current = window.setTimeout(() => { setNotice(""); setUndo(null); }, undoAction ? 6000 : 3000);
  }, []);
  const [draftPrompt, setDraftPrompt] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const flameRef = useRef<HTMLSpanElement>(null);
  const composerHostRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<DOMRect | null>(null);
  const captureComposer = () => { flipRef.current = composerHostRef.current?.getBoundingClientRect() ?? null; };
  const activeChatIdRef = useRef(activeChat.id);
  activeChatIdRef.current = activeChat.id;
  const draftSpaceRef = useRef<string | null>(null);
  const currentChatSpace = async (): Promise<string | null> => {
    if (!isNative) return null;
    const currentId = activeChatIdRef.current;
    if (chats.some((item) => item.id === currentId)) return getChatSpace(currentId);
    return draftSpaceRef.current;
  };
  const displayName = preferences.displayName.trim();
  const errorMessage = (error: unknown, fallback: string) => {
    if (typeof error === "string" && error.trim()) return error;
    if (error instanceof Error && error.message.trim()) return error.message;
    return fallback;
  };
  const initials = displayName ? displayName.split(/\s+/).slice(0, 2).map((part) => part[0].toLocaleUpperCase()).join("") : (localProfile?.initials || "VC");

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
      const [chatItems, providerItems, roleItems, usageSummary, modelItems, budgetItems] = await Promise.all([
        listChats(), getProviders(), listRoles(), getUsageSummary(), listModels().catch(() => [] as ModelOption[]), listBudgets().catch(() => [] as ModelBudget[]),
      ]);
      setChats(chatItems); setProviders(providerItems); setRoles(roleItems); setUsage(usageSummary); setModels(modelItems); setBudgets(budgetItems);
      const first = chatItems[0] ?? emptyChat;
      draftSpaceRef.current = null;
      setActiveChat(first);
      setMessages(chatItems.length ? await getMessages(first.id) : []);
    } catch (error) {
      setStartupError(error instanceof Error ? error.message : "Nie udało się wczytać danych aplikacji.");
    } finally { setStartupLoading(false); }
  }, []);
  const refreshProviders = () => { void getProviders().then(setProviders).catch(() => notify("Nie udało się odświeżyć statusów dostawców.")); };

  useEffect(() => { void refresh(); }, [refresh]);
  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearchOpen(true); }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "f") { event.preventDefault(); setSearchOpen(true); }
      if (event.altKey && event.code === "KeyN") { event.preventDefault(); void newChat(); }
      if (event.key === "Escape") { setSearchOpen(false); setSettingsOpen(false); setHelpOpen(false); setModelPicker(null); setMcpPicker(false); setChatMenu(null); closeOnboarding(); }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "end" }); }, [messages]);

  const moveHistory = (direction: -1 | 1) => {
    const index = historyPosition.current + direction;
    const entry = history.current[index];
    if (!entry) return;
    restoringHistory.current = true;
    historyPosition.current = index; setHistoryIndex(index);
    const chat = chats.find((c) => c.id === entry.chat.id) ?? entry.chat;
    activeChatIdRef.current = chat.id;
    draftSpaceRef.current = null;
    setActiveChat(chat); setView(entry.view);
    if (entry.view === "chat") {
      void getMessages(chat.id).then((result) => { if (activeChatIdRef.current === chat.id) setMessages(result); });
    }
  };
  const openChat = async (chat: ChatSummary) => {
    captureComposer();
    activeChatIdRef.current = chat.id;
    draftSpaceRef.current = null;
    setActiveChat(chat);
    setView("chat");
    setMessages(await getMessages(chat.id));
  };
  const newChat = async () => {
    captureComposer();
    let inheritedSpace: string | null = null;
    try { inheritedSpace = await currentChatSpace(); } catch { inheritedSpace = null; }
    draftSpaceRef.current = inheritedSpace;
    const chat: ChatSummary = { id: crypto.randomUUID(), title: "Nowa rozmowa", updatedAt: new Date().toISOString() };
    activeChatIdRef.current = chat.id;
    setActiveChat(chat);
    setMessages([]);
    setView("chat");
    return chat;
  };

  const renameCurrentChat = async (id: string, title: string) => {
    try {
      await renameChat(id, title);
      setChats((current) => current.map((chat) => chat.id === id ? { ...chat, title } : chat));
      setActiveChat((current) => current.id === id ? { ...current, title } : current);
    } catch { notify("Nie udało się zmienić nazwy."); }
  };
  const deleteChatWithUndo = (chat: ChatSummary) => {
    setChats((current) => current.filter((item) => item.id !== chat.id));
    const remaining = chats.filter((item) => item.id !== chat.id);
    if (activeChat.id === chat.id) {
      if (remaining[0]) void openChat(remaining[0]);
      else void newChat();
    }
    const timer = window.setTimeout(() => { void deleteChat(chat.id).catch(() => {}); }, 6000);
    notify("Usunięto czat", () => {
      window.clearTimeout(timer);
      setChats((current) => current.some((item) => item.id === chat.id) ? current : [chat, ...current]);
      void openChat(chat);
    });
  };
  const togglePin = (id: string) => {
    setPinned((current) => {
      const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
      try { localStorage.setItem("vane-code.pinned.v1", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };
  const downloadChat = async (chat: ChatSummary) => {
    try {
      const items = await getMessages(chat.id);
      const blob = new Blob([conversationMarkdown(chat, items)], { type: "text/markdown;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${chat.title.replace(/[\\/:*?"<>|]+/g, " ").trim() || "rozmowa"}.md`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("Pobrano plik .md");
    } catch { notify("Nie udało się pobrać czatu."); }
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
          ...(delta.activity ? { activities: [...(next[index].activities ?? []), delta.activity] } : {}),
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
        activities: delta.activity ? [delta.activity] : [],
      }];
    });
  };

  const firstMessageOfDay = () => {
    const today = dayKey(new Date());
    try {
      if (localStorage.getItem("vane-code.day.v1") === today) return null;
      localStorage.setItem("vane-code.day.v1", today);
    } catch { /* ignore */ }
    setLitToday(true);
    setDayAnim(true);
    window.setTimeout(() => setDayAnim(false), 1000);
    const streak = profileStats ? (profileStats.currentStart === today ? profileStats.currentStreak : profileStats.currentStreak + 1) : 1;
    notify(`Seria: ${streak} dni`);
    const r = flameRef.current?.getBoundingClientRect();
    if (r) {
      for (let i = 0; i < 16; i++) {
        const angle = (Math.PI * 2 * i) / 16;
        spark(r.left + r.width / 2 + Math.cos(angle) * 18, r.top + r.height / 2 + Math.sin(angle) * 14, 1.4);
      }
    }
    void getProfileStats().then(setProfileStats).catch(() => {});
    void getActivityHeatmap().then((days) => { if (days.length) setActivityDays(days); }).catch(() => {});
    return today;
  };

  const submit = async (content: string, image = false, target?: ChatSummary, attachments: ImageAttachment[] = []) => {
    let chat = target ?? activeChat;
    if ((!content.trim() && !attachments.length) || busy) return;
    // Komendy: /nowy /wyczysc /pauza /aktywnosc /panel /goal
    const command = content.trim().split(/\s+/)[0].toLowerCase();
    let codeMode = workspaceMode === "code";
    let activeCompareMode = compareMode;
    if (command === "/goal") {
      if (attachments.length) { notify("/goal nie obsługuje obrazów. Wyślij obraz w trybie Chat."); return; }
      const goal = content.trim().slice(command.length).trim();
      setWorkspaceMode("code");
      setCompareMode(false);
      codeMode = true;
      activeCompareMode = false;
      if (!goal) { notify("Użycie: /goal <zadanie>. Agent najpierw planuje, potem wdraża i sprawdza zmiany w projekcie."); return; }
      content = goal;
    }
    if (command === "/nowy") { void newChat(); notify("Nowy czat"); return; }
    if (command === "/wyczysc") {
      try {
        if (chats.some((item) => item.id === chat.id)) await clearChat(chat.id);
        setMessages([]); notify("Wyczyszczono czat");
      } catch (error) { notify(error instanceof Error ? error.message : "Nie udało się wyczyścić czatu."); }
      return;
    }
    if (command === "/pauza") { if (generationChat.current) await stop(); notify("Zatrzymano agenta"); return; }
    if (command === "/aktywnosc") { setPanelOpen((v) => !v); return; }
    if (command === "/panel") { setSidebarOpen((v) => !v); return; }
    if (attachments.length && codeMode) {
      codeMode = false; activeCompareMode = false;
      setWorkspaceMode("chat"); setCompareMode(false);
      notify("Załączniki obrazów wysyłam w trybie Chat do modelu multimodalnego.");
    }
    if (attachments.length && selectedModel?.providerId === "opencode") setSelectedModel(null);
    if (activeCompareMode && (!selectedModel || !compareModel)) { await openModelPicker("primary"); return; }
    let requestModel = attachments.length && selectedModel?.providerId === "opencode" ? null : selectedModel;
    if (codeMode && !image && !activeCompareMode) {
      if (!selfProjectPath) {
        setSelfProjectOpen(true);
        setDraftPrompt(content);
        notify("Wskaż folder projektu, aby agent mógł wykonać zadanie w trybie Build.");
        return;
      }
      if (requestModel?.providerId !== "opencode") {
        requestModel = models.find((model) => model.providerId === "opencode") ?? null;
        if (!requestModel) {
          setSettingsProvider("opencode");
          setSettingsOpen(true);
          setDraftPrompt(content);
          notify("Tryb Code wymaga połączonego modelu OpenCode. Połącz konto lub klucz i odśwież wykrywanie.");
          return;
        }
        setSelectedModel(requestModel);
      }
    }
    if (!chats.some((item) => item.id === chat.id)) {
      try {
        const space = await currentChatSpace();
        const created = await createChat();
        if (space) await assignChatSpace(created.id, space);
        draftSpaceRef.current = null;
        chat = created;
        activeChatIdRef.current = created.id;
        setActiveChat(created);
        setChats((current) => current.some((item) => item.id === created.id) ? current : [created, ...current]);
      } catch (error) {
        notify(error instanceof Error ? `Nie udało się utworzyć rozmowy: ${error.message}` : "Nie udało się utworzyć rozmowy.");
        return;
      }
    }
    firstMessageOfDay();
    const chatId = chat.id;
    setBusy(true);
    setWorkingId(chatId);
    stopRequested.current = false;
    generationChat.current = chatId;
    setCanStop(!!generationChat.current);
    setDraftPrompt("");
    const userMessage: Message = { id: crypto.randomUUID(), role: "user", content, createdAt: new Date().toISOString(), attachments };
    setMessages((current) => [...current, userMessage]);
    const updatedAt = new Date().toISOString();
    setChats((current) => current.map((c) => c.id === chatId ? { ...c, updatedAt } : c));
    if (chat.title === "Nowa rozmowa") {
      const title = content.slice(0, 42) + (content.length > 42 ? "…" : "");
      setActiveChat((current) => current.id === chatId ? { ...current, title } : current);
      setChats((current) => current.map((item) => item.id === chatId ? { ...item, title } : item));
    }
    try {
      if (image && attachments.length === 0) {
        const result = await generateImage(chatId, content);
        if (result) setMessages((current) => [...current, result]);
        else notify("Generowanie obrazu zatrzymane.");
      } else if (activeCompareMode && selectedModel && compareModel && attachments.length === 0) {
        await compareMessage(chatId, content, [selectedModel, compareModel], applyDelta);
      } else {
        await sendMessage(chatId, content, applyDelta, requestModel ?? undefined, activeRole?.id, mcpIds, true, codeMode, attachments);
      }
    } catch (error) {
      const message = errorMessage(error, "Nie udało się wysłać wiadomości.");
      if (activeChatIdRef.current === chatId) {
        setMessages((current) => current.map((item) => item.role === "assistant" && item.done === false
          ? { ...item, content: item.content || `Nie udało się uzyskać odpowiedzi.\n\n${message}`, done: true }
          : item));
      }
      notify(message);
    } finally {
      setBusy(false); setCanStop(false); setWorkingId(null); generationChat.current = null;
      void getUsageSummary().then(setUsage);
      void listBudgets().then(setBudgets).catch(() => {});
      if (!stopRequested.current && (document.hidden || activeChatIdRef.current !== chatId)) {
        document.title = "● Vane Code";
        notify("Agent zakończył odpowiedź w tle");
      }
    }
  };

  const runTeam = async (task: string, team: AgentRole[]) => {
    if (busy || !task.trim() || !team.length) return;
    setBusy(true);
    try {
      const space = await currentChatSpace();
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
      notify(stopRequested.current ? "Praca zespołu zatrzymana." : "Zespół zakończył pracę.");
    } catch (error) {
      const message = errorMessage(error, "Praca zespołu została przerwana.");
      if (activeChatIdRef.current === generationChat.current) {
        setMessages((current) => current.map((item) => item.role === "assistant" && item.done === false
          ? { ...item, content: item.content || `Nie udało się uzyskać odpowiedzi.\n\n${message}`, done: true }
          : item));
      }
      notify(message);
    } finally {
      setActiveRole(null); setBusy(false); setCanStop(false); generationChat.current = null;
      void listChats().then(setChats);
      void getUsageSummary().then(setUsage);
    }
  };

  const openModelPicker = async (target: "primary" | "compare") => {
    setModelPicker(target);
    try { setModels(await listModels()); } catch { notify("Nie udało się pobrać listy modeli."); }
  };
  const pickWinner = async (comparisonId: string, winnerId: string) => {
    try {
      const winner = await chooseWinner(comparisonId, winnerId);
      setMessages((current) => [...current.filter((message) => message.comparisonId !== comparisonId), winner]);
      notify("Zapisano wybraną odpowiedź.");
    } catch { notify("Nie udało się zapisać wyboru."); }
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

  const home = view === "chat" && messages.length === 0;
  const week = buildWeek(activityDays, litToday);
  const todayKey = dayKey(new Date());
  const todayEntry = activityDays.find((day) => day.date === todayKey);
  const todayActivity = Math.max(todayEntry?.messages ?? 0, usage.todayRequests, litToday ? 1 : 0);
  const totalLimit = budgets.reduce((sum, b) => sum + (b.dailyRequests ?? 0), 0);
  const totalUsed = budgets.reduce((sum, b) => sum + (b.dailyRequests ? b.usedToday : 0), 0);
  const goal = totalLimit > 0 ? { value: totalUsed, max: totalLimit } : { value: todayActivity, max: 0 };
  const limits = {
    today: usage.todayRequests,
    outer: totalLimit > 0 ? totalUsed / totalLimit : (usage.totalRequests ? usage.todayRequests / usage.totalRequests : 0),
    inner: usage.totalRequests ? usage.localRequests / usage.totalRequests : 0,
  };
  const updatesDot = seenVersion !== appVersion;

  const composerPanel = <>
    {activeRole && <div className="composer-context"><Icon n="bot" />{activeRole.name}<button onClick={() => setActiveRole(null)}>Usuń rolę <Icon n="x" /></button></div>}
    <Composer canStop={canStop} onStop={() => void stop()} onMcp={() => setMcpPicker(true)} mcpCount={mcpIds.length}
      initialDraft={draftPrompt} draftKey={activeChat.id} onRecall={() => [...messages].reverse().find((message) => message.role === "user")?.content ?? null}
      onSubmit={(text, image, attachments) => { captureComposer(); void submit(text, image, undefined, attachments); }}
      busy={busy} compareMode={compareMode} onCompare={() => { setCompareMode(!compareMode); if (!compareMode) void openModelPicker(selectedModel ? "compare" : "primary"); }}
      onSettings={() => void openModelPicker("primary")}
      mode={workspaceMode} profileLabel={activeRole?.name ?? "Domyślny profil"} projectPath={selfProjectPath} onProject={() => setSelfProjectOpen(true)}
      modelLabel={selectedModel ? `${selectedModel.modelId} · ${selectedModel.providerId}` : "Auto · router"}
      models={models} selectedModel={selectedModel} onPickModel={(model) => { setSelectedModel(model); if (!model) setCompareMode(false); }}
      onActivity={() => setPanelOpen((v) => !v)} flipFrom={flipRef.current} onFlipped={() => { flipRef.current = null; }} />
  </>;

  const title = view === "chat" ? activeChat.title : viewTitles[view];
  const weekTiles = (anim: boolean) => <div className="week">{week.map((day) => <span key={day.key} title={day.key}
    className={`${day.on ? "on" : ""} ${day.today ? "today" : ""} ${anim && dayAnim && day.today ? "lit-anim" : ""}`}>{day.letter}</span>)}</div>;
  const hasLive = busy && messages.length > 0 && messages[messages.length - 1].role === "assistant" && messages[messages.length - 1].done !== true;

  return (
    <main className={`app ${sidebarOpen ? "" : "no-side"} ${panelOpen ? "insp" : ""}`} onContextMenu={(e) => { if (import.meta.env.PROD) e.preventDefault(); }}>
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true"><filter id="goo" x="-100%" y="-400%" width="300%" height="600%" colorInterpolationFilters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="7" /><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 20 -9" /></filter></svg>
      <TopBar title={title} titleKey={view === "chat" ? `${activeChat.id}:${activeChat.title}` : view} view={view}
        canBack={historyIndex > 0} canForward={historyIndex < history.current.length - 1}
        sideOpen={sidebarOpen} inspOpen={panelOpen} mode={workspaceMode} onMode={setWorkspaceMode}
        onBack={() => moveHistory(-1)} onForward={() => moveHistory(1)}
        onSide={() => setSidebarOpen((v) => !v)} onInsp={() => setPanelOpen((v) => !v)}
        onMenu={(x, y) => setChatMenu({ chat: activeChat, x, y })} />
      <div className="body">
        <aside className="side">
          <ChatSidebar chats={chats} spacesVersion={spacesVersion} activeId={view === "chat" ? activeChat.id : ""} workingId={workingId} pinned={pinned}
            unreadOnly={unreadOnly} onUnreadOnly={setUnreadOnly} sort={sort} onSort={setSort}
            goal={goal} week={week} showWeek={!home} litAnim={dayAnim} loading={startupLoading} error="" onRetry={() => void refresh()}
            onOpen={(chat) => void openChat(chat)} onMenu={(chat, x, y) => setChatMenu({ chat, x, y })} onNew={() => void newChat()} />
        </aside>
        <section className={`main ${home ? "home" : ""}`}>
          {view === "chat" ? (
            home ? (
              <div className="start-wrap">
                <div className="start">
                  <div className="hero">
                    <div className="hero-main">
                      <img className="hero-logo" src={vaneIcon} alt="" />
                      <h1>Co dziś budujemy?</h1>
                      <p>{workspaceMode === "code" ? "Agent najpierw planuje, potem wdraża i sprawdza zmiany w projekcie." : "Rozmawiaj o pomyśle, zanim powstanie kod."}</p>
                    </div>
                    <div className="hero-side">
                      <span className="flame" ref={flameRef} aria-label={profileStats ? `Seria dni: ${profileStats.currentStreak}` : "Seria dni niedostępna"}>
                        <svg viewBox="0 0 26 30" aria-hidden="true"><path d="M13 0c1 6 12 10 12 19a12 11 0 01-24 0c0-5 3-8 5-9 0 3 1 4 3 5-1-6 1-11 4-15z" /></svg>
                        <b>{profileStats ? profileStats.currentStreak : "—"}</b>
                      </span>
                      {weekTiles(true)}
                    </div>
                  </div>
                  {startupError && <div className="workspace-status error" role="alert"><span>{startupError}</span><button onClick={() => void refresh()}>Ponów</button></div>}
                  {profileDataError && <p className="start-error" role="status">Statystyki lokalne niedostępne: {profileDataError}</p>}
                  <div className="composer-holder" ref={composerHostRef}>{composerPanel}</div>
                  {workspaceMode === "code" ? (
                    <section className="tpls" aria-label="Szablony zadań">
                      <h2>Zacznij od szablonu</h2>
                      <div className="tpl-grid">
                        {TPL.map((tpl) => <button key={tpl.title} className="card" onClick={() => setDraftPrompt(tpl.prompt)}>
                          <span className="tpl-thumb" aria-hidden="true">{tpl.blocks.map(([s, c], i) => <u key={i} className={c} style={styleFrom(s)} />)}</span>
                          <b>{tpl.title}</b>
                        </button>)}
                      </div>
                    </section>
                  ) : (
                    <section className="start-quick" aria-label="Tematy rozmowy">
                      {chatStarters.map((prompt) => <button key={prompt} className="card quick-card" onClick={() => setDraftPrompt(prompt)}>{prompt}<Icon n="right" /></button>)}
                    </section>
                  )}
                </div>
              </div>
            ) : (
              <>
                <div className="conversation">
                  <div className="msgs">
                    {messages.map((message, index) => {
                      const cid = message.comparisonId;
                      if (!cid) return <MessageRow key={message.id} message={message} streaming={busy && index === messages.length - 1} mcpIds={mcpIds} onToolResult={setDraftPrompt}
                        onRetry={() => {
                          const previous = [...messages.slice(0, index)].reverse().find((item) => item.role === "user");
                          if (!previous) return;
                          setMessages((current) => current.filter((item) => item.id !== message.id));
                          void submit(previous.content);
                        }} />;
                      if (messages.slice(0, index).some((item) => item.comparisonId === cid)) return null;
                      return <div className="comparison-grid" key={cid}>
                        {messages.filter((item) => item.comparisonId === cid).map((item) => <div className="comparison-card" key={item.id}>
                          <b>{item.modelId}</b><ReactMarkdown remarkPlugins={[remarkGfm]}>{item.content || "Oczekiwanie na odpowiedź…"}</ReactMarkdown>
                          <button disabled={busy || !item.done} onClick={() => void pickWinner(cid, item.id)}>Wybierz odpowiedź</button>
                        </div>)}
                      </div>;
                    })}
                    {busy && !hasLive && <div className="msg bot pending">
                      <span className="bot-av"><Icon n="spark" /></span>
                      <div className="bot-body">
                        <div className="step"><span className="spin" /><span>Agent pracuje…</span></div>
                        <div className="say" />
                      </div>
                    </div>}
                    <div ref={endRef} />
                  </div>
                </div>
                <div className="composer-holder chat-composer" ref={composerHostRef}>{composerPanel}</div>
              </>
            )
          ) : (
            <div className={`page-col ${sk ? "sk" : ""}`}>
              {view === "profile" ? <ProfileView onProfileChange={(p) => { setLocalProfile(p); setPreferences((current) => ({ ...current, displayName: p.name })); }} />
                : view === "updates" ? <UpdatesView busy={busy} onDiagnose={(prompt) => { setDraftPrompt(prompt); setCompareMode(false); setView("chat"); }} />
                : view === "ranking" ? <RankingView onRunBenchmark={(prompt, model) => {
                  if (busy) return;
                  void newChat().then(() => { setSelectedModel(model); setCompareMode(false); setActiveRole(null); setMcpIds([]); setDraftPrompt(prompt); })
                    .catch(() => notify("Nie udało się otworzyć zadania."));
                }} />
                : view === "memory" ? <MemoryView chatId={activeChat.id} chatTitle={activeChat.title} busy={busy}
                  draftSpace={chats.some((item) => item.id === activeChat.id) ? undefined : draftSpaceRef.current}
                  onDraftSpaceChange={(spaceId) => { draftSpaceRef.current = spaceId; setSpacesVersion((value) => value + 1); }}
                  onSpacesChanged={() => setSpacesVersion((value) => value + 1)} />
                : view === "teams" ? <TeamsView roles={roles} onImportedRoles={(items) => setRoles((current) => [...current, ...items])} busy={busy} onRun={(task, team) => void runTeam(task, team)} onSave={storeRole} onDelete={removeRole} onUse={(role) => { setActiveRole(role); setView("chat"); }} />
                : view === "review" ? <ReviewView onPropose={(prompt) => { setDraftPrompt(prompt); setCompareMode(false); setView("chat"); }} />
                : <McpView />}
            </div>
          )}
        </section>
        <aside className="inspector">
          <Inspector title={activeChat.title} messages={messages} busy={busy} usage={usage} onClose={() => setPanelOpen(false)} />
        </aside>
      </div>

      <Dock view={view} home={home} onHome={() => void newChat()} onNew={() => void newChat()} onSearch={() => setSearchOpen(true)}
        onUpdates={() => setView("updates")} onProfile={() => setView("profile")} onLimits={() => setView("ranking")}
        updatesDot={updatesDot} initials={initials} limits={limits} />

      {chatMenu && <ChatMenu chat={chatMenu.chat} x={chatMenu.x} y={chatMenu.y} pinned={pinned.includes(chatMenu.chat.id)}
        onPin={togglePin} onRename={(id, value) => void renameCurrentChat(id, value)} onDownload={(chat) => void downloadChat(chat)}
        onDelete={deleteChatWithUndo} onClose={() => setChatMenu(null)} />}

      {searchOpen && <Palette chats={chats} onClose={() => setSearchOpen(false)}
        onSelect={(chat) => { setSearchOpen(false); void openChat(chat); }}
        onNew={() => { setSearchOpen(false); void newChat(); }}
        onProject={() => { setSearchOpen(false); setProjectOpen(true); }}
        onActivity={() => { setSearchOpen(false); setPanelOpen(true); }}
        onSettings={() => { setSearchOpen(false); setSettingsOpen(true); }}
        onView={(next) => { setSearchOpen(false); setView(next); }} />}

      {helpOpen && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setHelpOpen(false); }}>
        <section className="settings-dialog model-dialog" role="dialog" aria-modal="true" aria-label="Pomoc">
          <header className="dialog-header"><div><span className="eyebrow">VANE CODE</span><h2>Pomoc</h2></div>
            <button className="icon-button" aria-label="Zamknij" onClick={() => setHelpOpen(false)}><Icon n="x" /></button></header>
          <div className="memory-editor help-content">
            <p>Podłącz dostawcę, a następnie napisz zadanie w czacie. Router wybierze dostępny model na podstawie rankingu i limitów.</p>
            <p>Rozwiń krok pod odpowiedzią, aby sprawdzić wybór modelu. W pamięci projektu zapiszesz wspólny kontekst rozmów.</p>
            <dl><dt>Ctrl + K</dt><dd>Szukaj czatów i wiadomości</dd><dt>Alt + N</dt><dd>Nowy czat</dd><dt>Shift + Enter</dt><dd>Nowa linia</dd><dt>Esc</dt><dd>Zamknij okno</dd></dl>
            <button className="secondary-cta" onClick={() => { setHelpOpen(false); setSettingsOpen(true); }}>Ustawienia dostawców</button>
          </div>
        </section>
      </div>}

      {settingsOpen && <SettingsDialog initialProvider={settingsProvider} onLoginProvider={async (providerId) => {
        const providerName = providers.find((provider) => provider.id === providerId)?.name ?? providerId;
        try { await beginProviderLogin(providerId); notify(`Otworzono logowanie do ${providerName}. Połącz konto w nowym terminalu, wróć tutaj i wybierz „Odśwież wykrywanie”.`); }
        catch (error) { notify(error instanceof Error ? error.message : "Nie udało się otworzyć logowania."); }
      }} onOpenCodeModels={async () => {
        try {
          const available = (await listModels()).filter((model) => model.providerId === "opencode");
          if (!available.length) { notify("Brak modeli OpenCode. Sprawdź instalację i konfigurację w OpenCode."); return; }
          setModels(available); setCompareMode(false); setSettingsOpen(false); setModelPicker("primary"); setView("chat");
        } catch { notify("Nie udało się odczytać modeli OpenCode."); }
      }} onNavigate={(target) => { setSettingsOpen(false); setView(target); }} providers={providers}
        onClose={() => { setSettingsOpen(false); if (returnToOnboarding) { setReturnToOnboarding(false); setOnboardingOpen(true); } }}
        onRefresh={refreshProviders} onNotice={notify} />}
      {onboardingOpen && <Onboarding initialStep={onboardingStep} providers={providers} onRefresh={refreshProviders} onClose={closeOnboarding}
        onConfigure={() => { setOnboardingStep(1); setOnboardingOpen(false); setReturnToOnboarding(true); setSettingsOpen(true); }}
        onStart={() => { closeOnboarding(); setView("chat"); }} />}
      {modelPicker && <ModelPicker models={models} target={modelPicker} current={modelPicker === "primary" ? selectedModel : compareModel}
        exclude={modelPicker === "compare" ? selectedModel : null} onClose={() => setModelPicker(null)}
        onSettings={() => { setModelPicker(null); setSettingsOpen(true); }}
        onPick={(model) => {
          if (modelPicker === "primary") { setSelectedModel(model); if (compareMode && model) { setModelPicker("compare"); return; } if (!model) setCompareMode(false); }
          else setCompareModel(model);
          setModelPicker(null);
        }} />}
      {mcpPicker && <McpPicker selected={mcpIds} onSave={(ids) => { setMcpIds(ids); setMcpPicker(false); }} onClose={() => setMcpPicker(false)}
        onManage={() => { setMcpPicker(false); setView("mcp"); }} />}
      {projectOpen && <ProjectDialog onClose={() => setProjectOpen(false)} onCreate={async (name) => {
        await createSpace(name); setSpacesVersion((value) => value + 1); setProjectOpen(false); notify(`Utworzono projekt „${name}”.`);
      }} />}
      {selfProjectOpen && <SelfProjectDialog initialPath={selfProjectPath} onClose={() => setSelfProjectOpen(false)} onSave={async (path) => {
        try {
          const saved = await setCodeProject(path); setSelfProjectPath(saved); setSelfProjectOpen(false);
          notify(saved ? "Repozytorium połączone. Wybrane pliki będą dołączane lokalnie do rozmów w trybie Kod." : "Odłączono repozytorium projektu.");
        } catch (error) { notify(error instanceof Error ? error.message : "Nie udało się połączyć folderu."); }
      }} />}

      {notice && <div className="toast" role="status"><Icon n="check" /><span>{notice}</span>
        {undo && <button onClick={() => { const fn = undo.fn; window.clearTimeout(noticeTimer.current); setNotice(""); setUndo(null); fn(); }}>{undo.label}</button>}
      </div>}
    </main>
  );
}

/* Menu czatu (prawy klik) */
function ChatMenu({ chat, x, y, pinned, onPin, onRename, onDownload, onDelete, onClose }: {
  chat: ChatSummary; x: number; y: number; pinned: boolean;
  onPin: (id: string) => void; onRename: (id: string, title: string) => void; onDownload: (chat: ChatSummary) => void;
  onDelete: (chat: ChatSummary) => void; onClose: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [title, setTitle] = useState(chat.title);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [onClose]);
  const left = Math.max(8, Math.min(x, window.innerWidth - 212));
  const top = Math.max(8, Math.min(y, window.innerHeight - (renaming ? 200 : 190)));
  return <div className="cmenu" ref={ref} style={{ left, top }} role="menu" aria-label="Menu czatu" onContextMenu={(e) => e.preventDefault()}>
    <button role="menuitem" onClick={() => { onPin(chat.id); onClose(); }}><Icon n="check" />{pinned ? "Odepnij" : "Przypnij"}</button>
    {renaming ? <input autoFocus value={title} maxLength={100} aria-label="Nazwa czatu" onChange={(e) => setTitle(e.target.value)}
      onKeyDown={(e) => { if (e.key === "Enter" && title.trim()) { onRename(chat.id, title.trim()); onClose(); } }} />
      : <button role="menuitem" onClick={() => setRenaming(true)}><Icon n="edit" />Zmień nazwę</button>}
    <button role="menuitem" onClick={() => { onDownload(chat); onClose(); }}><Icon n="share" />Pobierz .md</button>
    <hr />
    <button role="menuitem" className="danger" onClick={() => { onDelete(chat); onClose(); }}><Icon n="x" />Usuń</button>
  </div>;
}

/* Paleta Ctrl K */
function Palette({ chats, onClose, onSelect, onNew, onProject, onActivity, onSettings, onView }: {
  chats: ChatSummary[]; onClose: () => void; onSelect: (chat: ChatSummary) => void; onNew: () => void;
  onProject: () => void; onActivity: () => void; onSettings: () => void; onView: (view: ViewKey) => void;
}) {
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; results: Awaited<ReturnType<typeof searchChats>> }>({ query: "", results: [] });
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState("");
  useEffect(() => {
    const term = query.trim();
    if (!term) { setFound({ query: "", results: [] }); return; }
    let active = true;
    const timer = window.setTimeout(() => {
      void searchChats(term).then((results) => { if (active) { setFound({ query: term, results }); setError(""); } })
        .catch(() => { if (active) setError("Nie udało się przeszukać wiadomości."); });
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query]);
  const term = query.trim();
  const lower = term.toLocaleLowerCase();
  const contentMatches = found.query === term ? found.results : [];
  const titleMatches = term ? chats.filter((chat) => chat.title.toLocaleLowerCase().includes(lower)) : chats.filter((chat) => chat.title !== "Nowa rozmowa").slice(0, 5);
  const matches = [
    ...titleMatches.map((chat) => ({ chat, excerpt: contentMatches.find((item) => item.chat.id === chat.id)?.excerpt ?? "" })),
    ...contentMatches.filter((item) => !titleMatches.some((chat) => chat.id === item.chat.id)),
  ];
  const commands: { title: string; detail: string; icon: string; run: () => void }[] = [
    { title: "Nowy czat", detail: "Utwórz pusty czat", icon: "plus", run: onNew },
    { title: "Nowy projekt", detail: "Projekt z własnymi notatkami", icon: "folder", run: onProject },
    { title: "Panel aktywności", detail: "Pokaż wiadomości i godziny", icon: "panel", run: onActivity },
    { title: "Pamięć projektu", detail: "Notatki i przypisanie czatu", icon: "folder", run: () => onView("memory") },
    { title: "Zespoły agentów", detail: "Role, kolejność i szablony", icon: "bot", run: () => onView("teams") },
    { title: "Integracje MCP", detail: "Serwery i narzędzia", icon: "cmd", run: () => onView("mcp") },
    { title: "Ranking modeli i limity", detail: "Oceny, testy i dzienne limity", icon: "gear", run: () => onView("ranking") },
    { title: "Przegląd wydania", detail: "Testy routera i testerzy", icon: "check", run: () => onView("review") },
    { title: "Modele i dostawcy", detail: "Ustawienia połączeń", icon: "gear", run: onSettings },
    { title: "Profil", detail: "Lokalne statystyki", icon: "user", run: () => onView("profile") },
    { title: "Aktualizacje", detail: "Wersja i preferencje", icon: "redo", run: () => onView("updates") },
  ].filter((item) => !term || `${item.title} ${item.detail}`.toLocaleLowerCase().includes(lower));
  const entries = [
    ...commands.map((command) => ({ kind: "command" as const, key: `c:${command.title}`, title: command.title, subtitle: command.detail, icon: command.icon, run: command.run })),
    ...matches.map(({ chat, excerpt }) => ({ kind: "chat" as const, key: `h:${chat.id}`, title: chat.title, subtitle: excerpt, icon: "bot", run: () => onSelect(chat) })),
  ];
  useEffect(() => { setSelected(0); }, [query]);
  return <div className="pal-back" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="pal" role="dialog" aria-modal="true" aria-label="Szukaj i polecenia">
      <div className="pal-input">
        <Icon n="search" />
        <input autoFocus aria-label="Szukaj w czatach i wiadomościach" value={query} placeholder="Szukaj czatów, wiadomości i poleceń…"
          onChange={(e) => { setQuery(e.target.value); setError(""); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setSelected((index) => Math.max(0, Math.min(entries.length - 1, index + (e.key === "ArrowDown" ? 1 : -1))));
            } else if (e.key === "Enter" && entries[selected]) { e.preventDefault(); onClose(); entries[selected].run(); }
            else if (e.key === "Escape") onClose();
          }} />
        <kbd>ESC</kbd>
      </div>
      <div className="pal-list">
        {entries.map((entry, index) => <button key={entry.key} className="pal-row" style={{ "--i": index } as CSSProperties}
          aria-selected={index === selected} onMouseEnter={() => setSelected(index)} onClick={() => { onClose(); entry.run(); }}>
          <span className="pi"><Icon n={entry.icon} /></span>
          <span><b>{entry.title}</b>{entry.subtitle && <small>{entry.subtitle}</small>}</span>
          <span className="k">{entry.kind === "command" ? "polecenie" : "czat"}</span>
        </button>)}
        {error && <div className="pal-empty">{error}</div>}
        {!entries.length && !error && <div className="pal-empty">Brak wyników dla „{query}”</div>}
      </div>
      <div className="pal-foot"><span><kbd>↑↓</kbd>nawiguj</span><span><kbd>↵</kbd>otwórz</span><span><kbd>Esc</kbd>zamknij</span></div>
    </div>
  </div>;
}

function SelfProjectDialog({ initialPath, onSave, onClose }: { initialPath: string; onSave: (path: string) => void; onClose: () => void }) {
  const [path, setPath] = useState(initialPath);
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="settings-dialog model-dialog" role="dialog" aria-modal="true" aria-label="Połącz repozytorium projektu">
      <header className="dialog-header"><div><span className="eyebrow">PRYWATNY TRYB KOD</span><h2>Repozytorium projektu</h2></div><button className="icon-button" aria-label="Zamknij" onClick={onClose}><Icon n="x" /></button></header>
      <div className="memory-editor">
        <p>Wskaż lokalny folder Vane Code. Do modelu trafi ograniczony zestaw plików źródłowych wyłącznie w kontekście rozmowy. Nic nie jest wysyłane do serwera Vane Code ani zapisywane jako telemetria.</p>
        <label className="settings-field"><span>Ścieżka folderu</span><input autoFocus value={path} onChange={(event) => setPath(event.target.value)} placeholder="C:\Users\Jakub\Pictures\gauno" onKeyDown={(event) => { if (event.key === "Enter") onSave(path); }} /></label>
        <p className="field-help">Model może analizować repozytorium i przygotować poprawki do ręcznego zastosowania. Nie uruchamia poleceń ani nie zapisuje zmian w plikach.</p>
      </div>
      <div className="dialog-footer"><button onClick={() => onSave("")}>Odłącz folder</button><button disabled={!path.trim()} onClick={() => onSave(path)}>Połącz folder</button></div>
    </section>
  </div>;
}

function McpPicker({ selected, onSave, onClose, onManage }: {
  selected: string[]; onSave: (ids: string[]) => void; onClose: () => void; onManage: () => void;
}) {
  const [ids, setIds] = useState(selected);
  const [servers, setServers] = useState<Awaited<ReturnType<typeof listMcpServers>>>([]);
  const [error, setError] = useState("");
  useEffect(() => { void listMcpServers().then(setServers).catch(() => setError("Nie udało się odczytać serwerów.")); }, []);
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="settings-dialog model-dialog" role="dialog" aria-modal="true" aria-label="Katalogi MCP">
      <header className="dialog-header"><div><span className="eyebrow">KONTEKST CZATU</span><h2>Katalogi MCP</h2></div>
        <button className="icon-button" aria-label="Zamknij" onClick={onClose}><Icon n="x" /></button></header>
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
        <button onClick={() => onSave(ids)}>Zastosuj <Icon n="check" /></button></div>
    </section>
  </div>;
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
  return <div className="dialog-backdrop">
    <section className="settings-dialog model-dialog onboarding-dialog" role="dialog" aria-modal="true" aria-label="Pierwsze uruchomienie">
      <header className="dialog-header"><span className="eyebrow">START / {step + 1} Z 3</span><button className="icon-button" aria-label="Zamknij" onClick={onClose}><Icon n="x" /></button></header>
      <div className="onboarding-body">
        <div className="onboarding-progress">{titles.map((title, index) => <i key={title} className={index <= step ? "active" : ""} />)}</div>
        <h2>{titles[step]}</h2><p>{descriptions[step]}</p>
        {step === 1 && <div className="notes-list">{providers.filter((provider) => provider.detail !== "Wkrótce").map((provider) => <div className="note-card" key={provider.id}><span>{provider.name}</span><small>{provider.connected ? "Połączono" : "Niepołączony"}</small></div>)}<button className="secondary-cta" onClick={onRefresh}>Wykryj ponownie</button></div>}
        {step === 1 && connected.some((provider) => provider.id === "ollama") && <div className="memory-editor"><small>Dodaj pobrane modele Ollama do rankingu bez oceny benchmarkowej.</small><button className="secondary-cta" onClick={() => void importModels()}>Dodaj modele Ollama</button><small>{importNotice}</small></div>}
        <div className="onboarding-actions">
          {step > 0 && <button className="tool-pill" onClick={() => setStep(step - 1)}>Wstecz</button>}
          {step === 0 && <button className="secondary-cta" onClick={onConfigure}>Konfiguruj dostawców <Icon n="right" /></button>}
          {step === 1 && connected.length === 0 && <button className="secondary-cta" onClick={onConfigure}>Konfiguruj dostawców</button>}
          {step < 2 ? <button className="secondary-cta" onClick={() => setStep(step + 1)}>Dalej <Icon n="right" /></button> : <button className="secondary-cta" onClick={onStart}>Otwórz czat <Icon n="right" /></button>}
        </div>
      </div>
    </section>
  </div>;
}

/* Odpowiedź agenta: słowa pojawiają się z fade i blur(3px). */
function StreamWords({ text }: { text: string }) {
  const tokens = text.split(/(\s+)/);
  return <>{tokens.map((token, i) => /^\s+$/.test(token) ? token : <span className="w" key={i}>{token}</span>)}</>;
}

function MessageRow({ message, streaming, onRetry, mcpIds, onToolResult }: {
  message: Message; streaming: boolean; onRetry: () => void; mcpIds: string[]; onToolResult: (result: string) => void;
}) {
  const [copied, setCopied] = useState(false);
  const [activityOpen, setActivityOpen] = useState(streaming);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1200);
    } catch { /* ignore */ }
  };
  if (message.role === "user") return <div className="msg user"><div className="bubble">{message.attachments?.map((attachment, index) => <img className="message-image" key={`${attachment.name}-${index}`} src={`data:${attachment.mimeType};base64,${attachment.data}`} alt={attachment.name} />)}{message.content}</div></div>;
  const image = generatedImageUrl(message.content);
  const done = !streaming && message.done !== false;
  const stepText = streaming
    ? "Agent pracuje…"
    : (message.modelId ? `${message.modelId}${message.routeReason ? ` · ${message.routeReason}` : ""}` : "Odpowiedź gotowa");
  return <div className="msg bot">
    <span className="bot-av"><Icon n="spark" /></span>
    <div className="bot-body">
      <div className={`step ${done ? "done" : ""}`}>
        <span className="spin">{done ? <Icon n="check" /> : null}</span>
        <span>{stepText}</span>
      </div>
      {!!message.activities?.length && <details className="activity-trace" open={activityOpen} onToggle={(event) => setActivityOpen(event.currentTarget.open)}>
        <summary>Działania modelu <span>{message.activities.length}</span></summary>
        <div className="activity-items">{message.activities.map((activity, index) => <article className="activity-item" key={`${activity.id}-${index}`}>
          <div className="activity-heading"><span className="activity-check">✓</span><strong>{activity.title}</strong><code>{activity.tool}</code></div>
          {activity.detail && <pre>{activity.detail}</pre>}
          {activity.output && <pre className="activity-output">{activity.output}</pre>}
        </article>)}</div>
      </details>}
      {image ? <img className="generated-image" src={image} alt="Wygenerowany obraz" />
        : <div className="say">{streaming ? (message.content ? <StreamWords text={message.content} /> : null) : (message.content ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown> : null)}</div>}
      {done && <McpProposals content={message.content} selectedIds={mcpIds} onResult={onToolResult} />}
      {done && message.content && !image && <div className="msg-actions">
        <button title={copied ? "Skopiowano" : "Kopiuj"} aria-label="Kopiuj odpowiedź" onClick={() => void copy()}><Icon n={copied ? "check" : "copy"} /></button>
        <button title="Ponów" aria-label="Ponów odpowiedź" onClick={onRetry}><Icon n="redo" /></button>
      </div>}
      {image && <div className="msg-actions"><a className="btn sm" href={image} download="vane-code-image">Zapisz obraz</a></div>}
    </div>
  </div>;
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

function TeamsView({ roles, onSave, onDelete, onUse, onRun, busy, onImportedRoles }: {
  onImportedRoles: (roles: AgentRole[]) => void; roles: AgentRole[]; onSave: (role: AgentRole) => Promise<void>;
  onDelete: (id: string) => Promise<void>; onUse: (role: AgentRole) => void; onRun: (task: string, team: AgentRole[]) => void; busy: boolean;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [instruction, setInstruction] = useState("");
  const [model, setModel] = useState("");
  const [models, setModels] = useState<ModelOption[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { void listModels().then(setModels).catch(() => setModels([])); }, []);
  const resetForm = () => { setEditingId(null); setName(""); setInstruction(""); setModel(""); setError(""); };
  const edit = (role: AgentRole) => {
    setEditingId(role.id); setName(role.name); setInstruction(role.instruction);
    setModel(role.providerId && role.modelId ? `${role.providerId}:${role.modelId}` : "");
    setError("");
  };
  const save = async () => {
    const selected = models.find((item) => `${item.providerId}:${item.modelId}` === model);
    try {
      await onSave({ id: editingId ?? crypto.randomUUID(), name: name.trim(), instruction: instruction.trim(), providerId: selected?.providerId, modelId: selected?.modelId });
      resetForm();
    } catch { setError("Nie udało się zapisać roli."); }
  };
  const remove = async (id: string) => {
    await onDelete(id);
    if (editingId === id) resetForm();
  };
  return <div className="secondary-view memory-view">
    <div className="secondary-heading"><span className="secondary-icon"><Icon n="bot" /></span><div><span className="eyebrow">ROLE I MODELE</span><h2>Zespoły agentów</h2><p>Twórz role z własnymi instrukcjami i uruchamiaj je w kolejności.</p></div></div>
    <TeamRunner roles={roles} busy={busy} onRun={onRun} onImportedRoles={onImportedRoles} />
    <div className="memory-editor">
      {editingId && <small>Edytujesz istniejącą rolę. Zapisz zmiany albo anuluj.</small>}
      <input className="text-input" value={name} onChange={(event) => setName(event.target.value)} placeholder="Nazwa roli, np. Projektant" />
      <textarea value={instruction} onChange={(event) => setInstruction(event.target.value)} placeholder="Instrukcja dla roli…" />
      <select className="text-input" value={model} onChange={(event) => setModel(event.target.value)}><option value="">Model dobierany automatycznie</option>{models.map((item) => <option key={`${item.providerId}:${item.modelId}`} value={`${item.providerId}:${item.modelId}`}>{item.modelId} · {item.providerId}</option>)}</select>
      <button className="secondary-cta" disabled={!name.trim() || !instruction.trim()} onClick={() => void save()}><Icon n={editingId ? "edit" : "plus"} />Zapisz rolę</button>
      {editingId && <button className="tool-pill" onClick={resetForm}>Anuluj</button>}
      {error && <small>{error}</small>}
    </div>
    <div className="notes-list">{roles.map((role) => <article className="note-card role-card" key={role.id}>
      <div><b>{role.name}</b><p>{role.instruction}</p><small>{role.modelId ?? "Auto"}</small></div>
      <button className="secondary-cta" onClick={() => onUse(role)}>Użyj</button>
      <button className="icon-button" title="Edytuj rolę" aria-label="Edytuj rolę" onClick={() => edit(role)}><Icon n="edit" /></button>
      <button className="icon-button" title="Usuń rolę" aria-label="Usuń rolę" onClick={() => void remove(role.id)}><Icon n="x" /></button>
    </article>)}</div>
  </div>;
}

function ModelPicker({ models, target, current, exclude, onPick, onClose, onSettings }: {
  models: ModelOption[]; target: "primary" | "compare"; current: ModelOption | null; exclude: ModelOption | null;
  onPick: (model: ModelOption | null) => void; onClose: () => void; onSettings: () => void;
}) {
  return <div className="dialog-backdrop model-picker-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="model-picker-popover" role="dialog" aria-modal="true" aria-label={target === "primary" ? "Wybierz model" : "Wybierz drugi model"}>
      <header className="dialog-header"><div><span className="eyebrow">ROUTING</span><h2>{target === "primary" ? "Wybierz model" : "Wybierz drugi model"}</h2></div>
        <button className="icon-button" aria-label="Zamknij" onClick={onClose}><Icon n="x" /></button></header>
      <div className="model-list">
        {target === "primary" && <button className="model-option" onClick={() => onPick(null)}><Icon n="spark" /><span>Auto<small>Router wybiera model dla zadania</small></span>{!current && <Icon n="check" />}</button>}
        {models.filter((model) => !exclude || model.modelId !== exclude.modelId || model.providerId !== exclude.providerId).map((model) =>
          <button key={`${model.providerId}:${model.modelId}`} className="model-option" onClick={() => onPick(model)}><Icon n="bot" /><span>{model.modelId}<small>{model.providerId}</small></span>{current?.modelId === model.modelId && current.providerId === model.providerId && <Icon n="check" />}</button>)}
        {models.length === 0 && <p className="empty-notes">Brak dostępnych modeli z rankingu.</p>}
      </div>
      <div className="dialog-footer"><span>Modele dostępne lokalnie lub przez API</span><button onClick={onSettings}>Konfiguruj <Icon n="right" /></button></div>
    </section>
  </div>;
}

function SettingsDialog({ initialProvider, onOpenCodeModels, onLoginProvider, onNavigate, providers, onClose, onRefresh, onNotice }: {
  initialProvider: string; onOpenCodeModels: () => void; onLoginProvider: (providerId: string) => void;
  onNavigate: (target: "profile" | "updates") => void; providers: ProviderStatus[]; onClose: () => void; onRefresh: () => void; onNotice: (text: string) => void;
}) {
  const [selected, setSelected] = useState(initialProvider);
  const [apiKey, setApiKey] = useState("");
  const [ollamaUrl, setOllamaUrl] = useState("http://localhost:11434");
  const [opencodePath, setOpencodePath] = useState("");
  const [opencodeUrl, setOpencodeUrl] = useState("http://127.0.0.1:4096");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    void getOllamaUrl().then((url) => { if (active) setOllamaUrl(url); }).catch(() => { if (active) onNotice("Nie udało się odczytać adresu Ollama."); });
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
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="settings-dialog" role="dialog" aria-modal="true" aria-label="Modele i dostawcy">
      <header className="dialog-header"><div><span className="eyebrow">PREFERENCJE</span><h2>Modele i dostawcy</h2></div><button className="icon-button" aria-label="Zamknij" onClick={onClose}><Icon n="x" /></button></header>
      <div className="settings-shortcuts"><button onClick={() => onNavigate("profile")}>Profil</button><button onClick={() => onNavigate("updates")}>Aktualizacje</button></div>
      <div className="settings-layout">
        <nav className="provider-list">{providers.map((provider) => <button key={provider.id} className={`provider-select ${selected === provider.id ? "active" : ""}`} onClick={() => setSelected(provider.id)}>
          <span className={`provider-symbol ${provider.id}`}><Icon n={provider.kind === "local" ? "bot" : "spark"} /></span>
          <span><b>{provider.name}</b><small>{provider.connected ? "Połączono" : provider.detail}</small></span>
          {provider.connected && <span className="connected-mark"><Icon n="check" /></span>}
        </button>)}</nav>
        <div className="provider-form">
          <div className="provider-form-title"><span className={`provider-symbol large ${selected}`}><Icon n={selectedProvider?.kind === "local" ? "bot" : "spark"} /></span>
            <div><h3>{providerName}</h3><span>{selected === "opencode" ? "Aplikacja lokalna" : selectedProvider?.kind === "local" ? "Model lokalny" : "Dostawca API"}</span></div></div>
          {selected === "opencode" ? <>
            <p className="field-help">Zaloguj się do swojego konta dostawcy. Vane Code otworzy osobne okno terminala OpenCode, które przeprowadzi logowanie. Hasło wpisujesz wyłącznie na stronie dostawcy.</p>
            <label className="field-label">Adres lokalnego serwera</label><input className="text-input" value={opencodeUrl} onChange={(event) => setOpencodeUrl(event.target.value)} placeholder="http://127.0.0.1:4096" />
            <button className="remove-key" onClick={async () => { try { await saveOpenCodeUrl(opencodeUrl); onRefresh(); onNotice("Zapisano adres i ponownie wykryto OpenCode."); } catch (error) { onNotice(error instanceof Error ? error.message : "Nie udało się zapisać adresu."); } }}>Zapisz adres serwera</button>
            <label className="field-label">Ścieżka OpenCode (pusta = wykryj automatycznie)</label><input className="text-input" value={opencodePath} onChange={(event) => setOpencodePath(event.target.value)} placeholder="opencode" />
            <div className="provider-auth-list">
              <button onClick={async () => { try { await saveOpenCodePath(opencodePath); onRefresh(); } catch { onNotice("Nie udało się zapisać ścieżki OpenCode."); } }}>Zapisz ścieżkę</button>
              <button onClick={async () => { try { await launchOpenCode(); await new Promise((resolve) => window.setTimeout(resolve, 900)); onRefresh(); } catch (error) { onNotice(error instanceof Error ? error.message : "Nie udało się uruchomić OpenCode."); } }}>Uruchom usługę w tle</button>
              <button onClick={() => setSelected("openai")}>Klucz API OpenAI</button>
              <button onClick={() => onLoginProvider("openai")}>Zaloguj konto ChatGPT</button>
              <button onClick={() => onLoginProvider("anthropic")}>Zaloguj konto Claude</button>
              <button onClick={() => onLoginProvider("google")}>Zaloguj Google AI Ultra</button>
              <button onClick={() => onLoginProvider("xai")}>Zaloguj konto Grok / SuperGrok</button>
            </div>
            <p className="field-help">Logowanie odbywa się w OpenCode i tokeny pozostają lokalnie. Możesz użyć konta ChatGPT, Claude Code, Google AI Ultra lub Grok/SuperGrok. Dostęp zależy od planu konta i tego, czy dana opcja jest aktywna w Twojej wersji OpenCode. Klucze API są osobną metodą połączenia.</p>
            <div className="local-actions"><button className="save-provider" disabled={!selectedProvider?.connected} onClick={onOpenCodeModels}>Wybierz model OpenCode <Icon n="right" /></button></div>
            <button className="remove-key" onClick={onRefresh}>Odśwież wykrywanie</button>
          </> : selected === "ollama" ? <>
            <label className="field-label">Adres lokalny</label><input className="text-input" value={ollamaUrl} onChange={(event) => setOllamaUrl(event.target.value)} placeholder="http://localhost:11434" />
            <p className="field-help">Upewnij się, że Ollama działa na tym urządzeniu. Vane Code nie wysyła żądań do zewnętrznego serwera.</p>
          </> : selectedProvider?.kind === "opencode-account" ? <>
            <p className="field-help">To konto łączy się przez oficjalne logowanie OpenCode. Vane Code pobierze modele po zakończeniu logowania; dostęp może zależeć od planu dostawcy.</p>
            <button className="save-provider" onClick={() => onLoginProvider(selected)}>Zaloguj {providerName} przez OpenCode <Icon n="right" /></button>
            <button className="remove-key" onClick={onRefresh}>Odśwież wykrywanie modeli</button>
          </> : selectedProvider?.kind === "app" ? <div className="coming-soon"><span><Icon n="act" /></span><b>{selectedProvider.name === "Własny dostawca" ? "Dodaj własny endpoint w OpenCode" : "Integracja aplikacji niedostępna"}</b><small>{selectedProvider.name === "Własny dostawca" ? "Skonfiguruj dostawcę OpenAI-compatible w pliku konfiguracyjnym OpenCode. Po zapisaniu kliknij odśwież wykrywanie, a jego modele pojawią się w selektorze." : `${providerName} nie udostępnia jeszcze bezpiecznego adaptera w Vane Code. Nie pobieram ani nie kopiuję prywatnych sesji tej aplikacji.`}</small><button className="remove-key" onClick={() => setSelected("opencode")}>Sprawdź dostawców OpenCode</button></div>
          : selectedProvider?.detail === "Wkrótce" ? <div className="coming-soon"><span><Icon n="act" /></span><b>Wsparcie w przygotowaniu</b><small>Na początek dostępne są Ollama i OpenAI. Adaptery pozostałych dostawców dołączymy wkrótce.</small></div>
            : <>
              <label className="field-label">Klucz API</label><input className="text-input" type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={selectedProvider?.connected ? "Wpisz nowy klucz, aby go zmienić" : "sk-••••••••••••••••••••"} autoComplete="off" />
              <p className="field-help">Klucz jest zapisany w Windows Credential Manager. Nie trafia do bazy czatów ani na serwer Vane Code.</p>
              {selectedProvider?.connected && <button className="remove-key" onClick={async () => { await removeApiKey(selected); onRefresh(); onNotice("Klucz został usunięty z magazynu systemowego."); }}>Usuń zapisany klucz</button>}
            </>}
          {selected !== "opencode" && selectedProvider?.kind !== "opencode-account" && selectedProvider?.kind !== "app" && <div className="provider-form-bottom">
            <div className="secure-note"><Icon n="check" /><span>Szyfrowanie i przechowywanie systemowe</span></div>
            <button className="save-provider" onClick={() => void save()} disabled={saving || (selected !== "ollama" && !apiKey.trim() && !selectedProvider?.connected) || selectedProvider?.detail === "Wkrótce"}>{saving ? "Zapisywanie…" : "Zapisz dostawcę"}<Icon n="right" /></button>
          </div>}
        </div>
      </div>
      <div className="dialog-footer"><span><span className="router-health-dot" />Routing lokalny aktywny</span><button onClick={() => onNotice("Ranking modeli: plik ranking.v1.json")}>Ranking modeli <Icon n="right" /></button></div>
    </section>
  </div>;
}

function ProjectDialog({ onClose, onCreate }: { onClose: () => void; onCreate: (name: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="settings-dialog model-dialog" role="dialog" aria-modal="true" aria-label="Nowy projekt">
      <header className="dialog-header"><div><span className="eyebrow">PRZESTRZEŃ ROBOCZA</span><h2>Nowy projekt</h2></div><button className="icon-button" aria-label="Anuluj" onClick={onClose}><Icon n="x" /></button></header>
      <form className="memory-editor" onSubmit={async (event) => {
        event.preventDefault(); if (!name.trim() || saving) return;
        setSaving(true); setError("");
        try { await onCreate(name.trim()); } catch (reason) { setError(reason instanceof Error ? reason.message : "Nie udało się utworzyć projektu."); } finally { setSaving(false); }
      }}>
        <label className="field-label" htmlFor="project-name">Nazwa projektu</label>
        <input id="project-name" className="text-input" autoFocus maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="Nazwa projektu" />
        {error && <p role="alert">{error}</p>}
        <button className="save-provider" disabled={!name.trim() || saving} type="submit">{saving ? "Tworzenie…" : "Utwórz projekt"}<Icon n="right" /></button>
      </form>
    </section>
  </div>;
}
