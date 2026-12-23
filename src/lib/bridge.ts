import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { AgentRole, ChatDelta, ChatSearchResult, ChatSummary, ImageAttachment, McpServer, McpTool, Message, ModelBudget, ModelOption, ProjectNote, ProviderStatus, RankingDocument, RegressionResult, ReleaseReview, TaskType, UsageSummary } from "./types";
import initialRanking from "../../src-tauri/resources/ranking.v1.json";
import { recordLocalUsage } from "./localSettings";

export const isNative = isTauri();

export async function getCodeProject(): Promise<string> {
  return isNative ? (await invoke<string | null>("get_code_project") ?? "") : "";
}
export async function setCodeProject(path: string): Promise<string> {
  if (!isNative) throw new Error("Połączenie folderu repozytorium wymaga aplikacji desktopowej.");
  return await invoke<string | null>("set_code_project", { path: path.trim() }) ?? "";
}

export async function runRouterReview(): Promise<RegressionResult[]> {
  if (!isNative) throw new Error("Testy wymagają aplikacji desktopowej.");
  return invoke("run_router_review");
}

let previewReview: ReleaseReview | null = null;
export async function getReleaseReview(): Promise<ReleaseReview | null> {
  return isNative ? invoke("get_release_review") : previewReview;
}
export async function saveReleaseReview(review: ReleaseReview): Promise<void> {
  if (isNative) return invoke("save_release_review", { review });
  previewReview = structuredClone(review);
}

export async function getOpenCodePath(): Promise<string> { return isNative ? (await invoke<string | null>("get_opencode_path") ?? "") : ""; }
export async function saveOpenCodePath(path: string): Promise<void> { if (isNative) await invoke("save_opencode_path", { path }); }
export async function launchOpenCode(): Promise<void> { if (isNative) await invoke("launch_opencode"); }
export async function scanOpenCode(): Promise<ProviderStatus> { return isNative ? invoke("scan_opencode") : { id: "opencode", name: "OpenCode", kind: "local", connected: false, connectionState: "disconnected", detail: "Tryb podglądu", remaining: undefined }; }
export async function getOpenCodeUrl(): Promise<string> { return isNative ? invoke("get_opencode_url") : "http://127.0.0.1:4096"; }
export async function saveOpenCodeUrl(url: string): Promise<void> { if (isNative) await invoke("save_opencode_url", { url }); }

export async function beginProviderLogin(providerId: string): Promise<void> {
  if (!isNative) throw new Error("Logowanie do kont dostawców wymaga aplikacji desktopowej.");
  await invoke("begin_provider_login", { providerId });
}

export async function generateImage(chatId: string, content: string): Promise<Message | null> {
  if (!isNative) throw new Error("Generowanie obrazu wymaga aplikacji desktopowej.");
  return invoke("generate_image", { chatId, content });
}

export function generatedImageUrl(content: string): string | null {
  const prefix = "SMARTROUTER_IMAGE_V1\n";
  if (!content.startsWith(prefix)) return null;
  try {
    const image = JSON.parse(content.slice(prefix.length)) as { mimeType?: string; data?: string };
    if (!image.mimeType || !["image/png", "image/jpeg", "image/webp"].includes(image.mimeType) || !image.data) return null;
    return `data:${image.mimeType};base64,${image.data}`;
  } catch { return null; }
}

const demoTime = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const demoChats: ChatSummary[] = [
  { id: "demo-new", title: "Nowa rozmowa", updatedAt: demoTime(0) },
  { id: "demo-1", title: "Refaktor logiki routingu", updatedAt: demoTime(12) },
  { id: "demo-2", title: "Kierunek wizualny landing page", updatedAt: demoTime(45) },
  { id: "demo-3", title: "Komponent listy zadań", updatedAt: demoTime(130) },
  { id: "demo-4", title: "Plan wdrożenia aplikacji", updatedAt: demoTime(1500) },
  { id: "demo-5", title: "Notatki do sprintu", updatedAt: demoTime(2800) },
  { id: "demo-6", title: "Pomysły na dokumentację", updatedAt: demoTime(4400) },
];

export async function listChats(): Promise<ChatSummary[]> {
  if (isNative) return invoke("list_chats");
  return demoChats;
}

export async function searchChats(query: string): Promise<ChatSearchResult[]> {
  if (!query.trim()) return [];
  if (isNative) return invoke("search_chats", { query });
  const needle = query.toLocaleLowerCase();
  const results: ChatSearchResult[] = [];
  for (const chat of demoChats) {
    const messages = await getMessages(chat.id);
    const match = messages.find((message) => message.content.toLocaleLowerCase().includes(needle));
    if (match) results.push({ chat, excerpt: match.content.slice(0, 160) });
  }
  return results;
}

export async function createChat(): Promise<ChatSummary> {
  if (isNative) return invoke("create_chat");
  const chat = { id: crypto.randomUUID(), title: "Nowa rozmowa", updatedAt: new Date().toISOString() };
  demoChats.unshift(chat);
  return chat;
}

export async function renameChat(id: string, title: string): Promise<void> {
  if (isNative) return invoke("rename_chat", { id, title });
  const chat = demoChats.find((item) => item.id === id);
  if (chat) chat.title = title;
}

export async function deleteChat(id: string): Promise<void> {
  if (isNative) return invoke("delete_chat", { id });
  const index = demoChats.findIndex((item) => item.id === id);
  if (index >= 0) demoChats.splice(index, 1);
}

const previewCleared = new Set<string>();
export async function clearChat(chatId: string): Promise<void> {
  if (isNative) return invoke("clear_chat_messages", { chatId });
  previewCleared.add(chatId);
}

export async function getMessages(chatId: string): Promise<Message[]> {
  if (isNative) return invoke("get_messages", { chatId });
  if (chatId === "demo-new" || previewCleared.has(chatId)) return [];
  const samples: Record<string, { prompt: string; answer: string }> = {
    "demo-1": { prompt: "Pomóż mi zaprojektować prosty routing modeli dla zadań programistycznych.", answer: "Zacznij od klasyfikacji intencji i tabeli rankingu jako danych. Dla zadań programistycznych sprawdź dostępność modeli, a potem wybierz najwyżej oceniony model spośród tych, które użytkownik podłączył. Jeśli jego limit jest niski, przejdź do kolejnej pozycji i pokaż krótkie uzasadnienie wyboru." },
    "demo-2": { prompt: "Zaproponuj spójny kierunek dla strony produktu.", answer: "Postaw na czytelną typografię, krótką hierarchię treści i niewiele kolorów akcentowych." },
    "demo-3": { prompt: "Przygotuj komponent React do zarządzania zadaniami.", answer: "Rozdziel stan filtrowania od widoku elementów i dodaj dostępne etykiety dla ikon." },
    "demo-4": { prompt: "Omów kolejne etapy wdrożenia na Windows.", answer: "Najpierw sprawdź zależności środowiska, potem zbuduj aplikację i przetestuj instalator na czystym profilu." },
    "demo-5": { prompt: "Zbierz najważniejsze ustalenia z tego sprintu.", answer: "Podsumuj ukończone zadania, decyzje projektowe i ryzyka następnego etapu." },
    "demo-6": { prompt: "Jak uporządkować dokumentację projektu?", answer: "Zacznij od strony głównej z uruchomieniem, funkcjami i odsyłaczami do utrzymania." },
  };
  const sample = samples[chatId];
  return sample ? [
    { id: `${chatId}-user`, role: "user", createdAt: demoTime(30), content: sample.prompt },
    { id: `${chatId}-assistant`, role: "assistant", createdAt: demoTime(29), content: sample.answer, modelId: "qwen2.5-coder:7b", taskType: "coding", routeReason: "Model lokalny · odpowiedź demonstracyjna" },
  ] : [];
}

export async function getProviders(): Promise<ProviderStatus[]> {
  if (isNative) return invoke("get_provider_statuses");
  return [
    { id: "ollama", name: "Ollama", kind: "local", connected: false, connectionState: "disconnected", detail: "localhost:11434" },
    { id: "opencode", name: "OpenCode", kind: "local", connected: false, connectionState: "disconnected", detail: "Nie znaleziono OpenCode." },
    { id: "openai", name: "OpenAI", kind: "cloud", connected: false, connectionState: "disconnected", detail: "Klucz API niepodłączony" },
    { id: "anthropic", name: "Claude", kind: "cloud", connected: false, connectionState: "disconnected", detail: "Klucz API niepodłączony" },
    { id: "google", name: "Gemini", kind: "cloud", connected: false, connectionState: "disconnected", detail: "Klucz API niepodłączony" },
    { id: "xai", name: "Grok", kind: "cloud", connected: false, connectionState: "disconnected", detail: "Klucz API niepodłączony" },
  ];
}

export async function saveApiKey(providerId: string, apiKey: string): Promise<void> {
  if (!isNative) throw new Error("Połącz konto dostawcy w aplikacji desktopowej.");
  await invoke("save_api_key", { providerId, apiKey });
}

export async function removeApiKey(providerId: string): Promise<void> {
  if (!isNative) return;
  await invoke("remove_api_key", { providerId });
}

export async function saveOllamaUrl(baseUrl: string): Promise<void> {
  if (isNative) await invoke("save_ollama_url", { baseUrl });
}

export async function getOllamaUrl(): Promise<string> {
  return isNative ? invoke("get_ollama_url") : "http://localhost:11434";
}

export async function sendMessage(
  chatId: string,
  content: string,
  onDelta: (delta: ChatDelta) => void,
  model?: ModelOption,
  roleId?: string,
  mcpServerIds: string[] = [],
  includeProjectContext = true,
  includeCodeProject = false,
  attachments: ImageAttachment[] = [],
): Promise<void> {
  if (isNative) {
    const unlisten = await listen<ChatDelta>("chat:delta", (event) => { if (event.payload.chatId === chatId) onDelta(event.payload); });
    try {
      await invoke("send_message", { chatId, content, model: model ?? null, roleId: roleId ?? null, mcpServerIds, includeProjectContext, includeCodeProject, attachments });
    } finally {
      unlisten();
    }
    return;
  }

  const taskType = /\b(code|kod|rust|typescript|react|bug|api|funkcj|błąd)\b/i.test(content) ? "coding" : "other";
  const messageId = crypto.randomUUID();
  const answer = "To jest podgląd interfejsu. Po uruchomieniu Vane Code jako aplikacji Tauri odpowiedź będzie generowana lokalnie przez wybrany model albo bezpośrednio przez API dostawcy. Klucze API zostaną zapisane w magazynie poświadczeń systemu Windows.";
  onDelta({ chatId, messageId, delta: "", taskType, modelId: "Tryb podglądu", reason: "Uruchom aplikację desktopową, aby połączyć modele" });
  previewStopped.delete(chatId);
  let streamed = "";
  for (const word of answer.split(" ")) {
    await new Promise((resolve) => window.setTimeout(resolve, 14));
    if (previewStopped.delete(chatId)) break;
    streamed += `${word} `;
    onDelta({ chatId, messageId, delta: `${word} ` });
  }
  const usage = readPreviewUsage();
  const today = previewDayKey();
  try { localStorage.setItem("sr.requests", JSON.stringify({ total: usage.total + 1, today: (usage.day === today ? usage.today : 0) + 1, day: today })); } catch { /* ignore */ }
  recordLocalUsage(estimateTokens(content) + estimateTokens(streamed), 1);
  onDelta({ chatId, messageId, delta: "", done: true, modelId: "Tryb podglądu", taskType });
}

const previewRoles: AgentRole[] = [];
export async function listRoles(): Promise<AgentRole[]> {
  if (isNative) return invoke("list_roles");
  return [...previewRoles];
}
export async function saveRole(role: AgentRole): Promise<void> {
  if (isNative) return invoke("save_role", { role });
  const index = previewRoles.findIndex((item) => item.id === role.id);
  if (index >= 0) previewRoles[index] = role; else previewRoles.push(role);
}
export async function deleteRole(id: string): Promise<void> {
  if (isNative) return invoke("delete_role", { id });
  const index = previewRoles.findIndex((item) => item.id === id);
  if (index >= 0) previewRoles.splice(index, 1);
}

export async function listModels(): Promise<ModelOption[]> {
  if (isNative) return invoke("list_available_models");
  return [];
}

const previewBudgets: ModelBudget[] = [];
export async function listBudgets(): Promise<ModelBudget[]> {
  return isNative ? invoke("list_model_budgets") : [...previewBudgets];
}
interface PreviewRequests { total: number; today: number; day: string }
const previewDayKey = () => { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`; };
const readPreviewUsage = (): PreviewRequests => { try { return JSON.parse(localStorage.getItem("sr.requests") ?? "null") ?? { total: 0, today: 0, day: "" }; } catch { return { total: 0, today: 0, day: "" }; } };
/** Szacunek tokenów: około czterech znaków na token, jak w licznikach modeli. */
const estimateTokens = (text: string) => text.length === 0 ? 0 : Math.ceil(Array.from(text).length / 4);
export async function getUsageSummary(): Promise<UsageSummary> {
  if (isNative) return invoke("get_usage_summary");
  const usage = readPreviewUsage();
  return { totalRequests: usage.total, localRequests: usage.total, todayRequests: usage.day === previewDayKey() ? usage.today : 0 };
}
export async function saveBudget(budget: ModelBudget): Promise<void> {
  if (isNative) return invoke("save_model_budget", { budget });
  const index = previewBudgets.findIndex((item) => item.providerId === budget.providerId && item.modelId === budget.modelId);
  if (index >= 0) previewBudgets[index] = budget; else previewBudgets.push(budget);
}

const previewServers: McpServer[] = [];
export async function listMcpServers(): Promise<McpServer[]> {
  return isNative ? invoke("list_mcp_servers") : [...previewServers];
}
export async function saveMcpServer(server: McpServer): Promise<void> {
  if (isNative) return invoke("save_mcp_server", { server });
  const index = previewServers.findIndex((item) => item.id === server.id);
  if (index >= 0) previewServers[index] = server; else previewServers.push(server);
}
export async function deleteMcpServer(id: string): Promise<void> {
  if (isNative) return invoke("delete_mcp_server", { id });
  const index = previewServers.findIndex((item) => item.id === id);
  if (index >= 0) previewServers.splice(index, 1);
}
export async function getMcpTools(serverId: string): Promise<McpTool[]> {
  if (!isNative) throw new Error("Uruchom aplikację desktopową, aby połączyć serwer.");
  return invoke("mcp_tools", { serverId });
}
export async function callMcpTool(serverId: string, name: string, arguments_: Record<string, unknown>): Promise<unknown> {
  if (!isNative) throw new Error("Uruchom aplikację desktopową, aby wywołać narzędzie.");
  return invoke("mcp_call", { serverId, name, arguments: arguments_ });
}

let previewRanking = initialRanking as RankingDocument;
export async function getRanking(): Promise<RankingDocument> {
  return isNative ? invoke("get_ranking") : structuredClone(previewRanking);
}
export async function exportPublicRanking(): Promise<RankingDocument> {
  return isNative ? invoke("export_public_ranking") : structuredClone(previewRanking);
}
export async function saveRanking(ranking: RankingDocument): Promise<void> {
  if (isNative) return invoke("save_ranking", { ranking });
  previewRanking = structuredClone(ranking);
}

/** Add installed local models without assigning them a benchmark score. */
export async function registerLocalModels(): Promise<number> {
  return registerProviderModels("ollama");
}

export async function registerProviderModels(providerId: string): Promise<number> {
  const [ranking, models] = await Promise.all([getRanking(), listModels()]);
  const tasks = ["coding", "design", "reasoning", "research", "writing", "other"] as const;
  const now = new Date().toISOString();
  let added = 0;
  for (const model of models.filter((item) => item.providerId === providerId)) {
    for (const task of tasks) {
      if (ranking.entries.some((entry) => entry.provider_id === providerId &&
        entry.model_id === model.modelId && entry.task_type === task)) continue;
      ranking.entries.push({
        task_type: task, provider_id: providerId, model_id: model.modelId,
        score: 0, sample_count: 0, updated_at: now,
      });
      added++;
    }
  }
  if (added > 0) await saveRanking(ranking);
  return added;
}

const previewNotes: ProjectNote[] = [];
const previewNoteSpaces = new Map<string, string>();
export async function listNotes(spaceId?: string): Promise<ProjectNote[]> {
  if (isNative) return invoke("list_notes", { spaceId: spaceId ?? null });
  return previewNotes.filter((note) => (previewNoteSpaces.get(note.id) ?? "") === (spaceId ?? ""));
}
export async function addNote(content: string, spaceId?: string): Promise<ProjectNote> {
  if (isNative) return invoke("add_note", { content, spaceId: spaceId ?? null });
  const note = { id: crypto.randomUUID(), content, updatedAt: new Date().toISOString() };
  previewNotes.unshift(note);
  if (spaceId) previewNoteSpaces.set(note.id, spaceId);
  return note;
}
export async function deleteNote(id: string): Promise<void> {
  if (isNative) return invoke("delete_note", { id });
  const index = previewNotes.findIndex((note) => note.id === id);
  if (index >= 0) previewNotes.splice(index, 1);
  previewNoteSpaces.delete(id);
}

export async function compareMessage(chatId: string, content: string, models: ModelOption[], onDelta: (delta: ChatDelta) => void): Promise<void> {
  if (!isNative) throw new Error("Porównanie modeli jest dostępne w aplikacji desktopowej.");
  const unlisten = await listen<ChatDelta>("chat:delta", (event) => onDelta(event.payload));
  try { await invoke("compare_message", { chatId, content, models }); }
  finally { unlisten(); }
}

export async function chooseWinner(comparisonId: string, winnerId: string): Promise<Message> {
  return invoke("choose_comparison_winner", { comparisonId, winnerId });
}

export interface VoteAggregate {
  task_type: TaskType;
  provider_id: string;
  model_id: string;
  comparisons: number;
  wins: number;
}

export async function exportVoteAggregates(): Promise<VoteAggregate[]> {
  return isNative ? invoke("export_vote_aggregates") : [];
}


const previewStopped = new Set<string>();
export async function stopGeneration(chatId: string): Promise<void> {
  if (isNative) return invoke("stop_generation", { chatId });
  previewStopped.add(chatId);
}

export interface ProjectSpace { id: string; name: string }
const previewSpaces: ProjectSpace[] = [
  { id: "demo-space-code", name: "Projekt aplikacji" },
  { id: "demo-space-design", name: "Design system" },
];
const previewChatSpaces = new Map<string, string>([
  ["demo-1", "demo-space-code"], ["demo-3", "demo-space-code"], ["demo-4", "demo-space-code"],
  ["demo-2", "demo-space-design"], ["demo-5", "demo-space-design"],
]);
export async function listSpaces(): Promise<ProjectSpace[]> {
  return isNative ? invoke("list_spaces") : [...previewSpaces];
}
export async function createSpace(name: string): Promise<ProjectSpace> {
  if (isNative) return invoke("create_space", { name });
  const space = { id: crypto.randomUUID(), name: name.trim() };
  previewSpaces.push(space); return space;
}
export async function renameSpace(id: string, name: string): Promise<ProjectSpace> {
  if (isNative) return invoke("rename_space", { id, name });
  const space = previewSpaces.find((item) => item.id === id);
  if (!space) throw new Error("Nie znaleziono projektu.");
  space.name = name.trim(); return { ...space };
}
export async function deleteSpace(id: string): Promise<void> {
  if (isNative) return invoke("delete_space", { id });
  const index = previewSpaces.findIndex((item) => item.id === id);
  if (index < 0) throw new Error("Nie znaleziono projektu.");
  previewSpaces.splice(index, 1);
  for (const [chat, space] of [...previewChatSpaces.entries()]) if (space === id) previewChatSpaces.delete(chat);
}
export async function getChatSpace(chatId: string): Promise<string | null> {
  return isNative ? invoke("get_chat_space", { chatId }) : previewChatSpaces.get(chatId) ?? null;
}
export async function assignChatSpace(chatId: string, spaceId: string | null): Promise<void> {
  if (isNative) return invoke("assign_chat_space", { chatId, spaceId });
  if (spaceId) previewChatSpaces.set(chatId, spaceId); else previewChatSpaces.delete(chatId);
}

export interface AgentTeam { id: string; name: string; roleIds: string[] }
const previewTeams: AgentTeam[] = [];
export async function listTeams(): Promise<AgentTeam[]> {
  return isNative ? invoke("list_teams") : [...previewTeams];
}
export async function saveTeam(team: AgentTeam): Promise<void> {
  if (isNative) return invoke("save_team", { team });
  const index = previewTeams.findIndex((item) => item.id === team.id);
  if (index >= 0) previewTeams[index] = team; else previewTeams.push(team);
}
export async function deleteTeam(id: string): Promise<void> {
  if (isNative) return invoke("delete_team", { id });
  const index = previewTeams.findIndex((item) => item.id === id);
  if (index >= 0) previewTeams.splice(index, 1);
}

export async function importTeam(template: import("./teamTemplate").TeamTemplate): Promise<{ team: AgentTeam; roles: AgentRole[] }> {
  if (isNative) return invoke("import_team", { template });
  const roles: AgentRole[] = template.roles.map((role) => ({ ...role, id: crypto.randomUUID() }));
  const team: AgentTeam = { id: crypto.randomUUID(), name: template.name, roleIds: roles.map((role) => role.id) };
  for (const role of roles) await saveRole(role);
  await saveTeam(team);
  return { team, roles };
}

export interface ThreadMetadata { id: string; preview: string; spaceId: string | null }
export async function listThreadMetadata(): Promise<ThreadMetadata[]> {
  if (isNative) return invoke("list_thread_metadata");
  const previews: Record<string, string> = {
    "demo-1": "Zacznij od klasyfikacji intencji i tabeli rankingu…",
    "demo-2": "Zaproponuj spójny kierunek dla strony produktu.",
    "demo-3": "Przygotuj komponent React do zarządzania zadaniami.",
    "demo-4": "Omów kolejne etapy wdrożenia na Windows.",
    "demo-5": "Zbierz najważniejsze ustalenia z tego sprintu.",
    "demo-6": "Jak uporządkować dokumentację projektu?",
  };
  return demoChats.map(chat => ({ id: chat.id, preview: previews[chat.id] ?? "", spaceId: previewChatSpaces.get(chat.id) ?? null }));
}
