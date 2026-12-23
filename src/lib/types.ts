export type Role = "user" | "assistant";
export type ViewKey = "chat" | "memory" | "teams" | "mcp" | "ranking" | "review" | "profile" | "updates";
export type TaskType = "coding" | "design" | "image" | "reasoning" | "research" | "writing" | "other";

export interface ChatSummary {
  id: string;
  title: string;
  updatedAt: string;
}
export interface ChatSearchResult {
  chat: ChatSummary;
  excerpt: string;
}

export interface Message {
  id: string;
  role: Role;
  content: string;
  modelId?: string;
  taskType?: TaskType;
  createdAt: string;
  routeReason?: string;
  comparisonId?: string;
  done?: boolean;
  activities?: ChatActivity[];
  attachments?: ImageAttachment[];
}

export interface ImageAttachment { name: string; mimeType: string; data: string }

export interface ChatActivity {
  id: string;
  tool: string;
  title: string;
  detail?: string;
  output?: string;
}

export interface ModelOption {
  providerId: string;
  modelId: string;
  score: number;
}
export interface ModelBudget {
  providerId: string;
  modelId: string;
  dailyRequests: number | null;
  usedToday: number;
  costPerRequestPln: number | null;
}
export interface UsageSummary {
  totalRequests: number;
  localRequests: number;
  todayRequests: number;
  estimatedSavingsPln?: number | null;
}
export interface TesterResult {
  name: string;
  outcome: "pending" | "pass" | "fail";
  notes: string;
}
export interface ReleaseReview {
  version: string;
  changes: string;
  buildPath: string;
  testers: TesterResult[];
  approvedAt: string | null;
}
export interface RegressionResult {
  prompt: string;
  expected: string | null;
  actual: string | null;
  passed: boolean;
}
export interface McpServer {
  id: string;
  name: string;
  url: string;
}
export interface McpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface RankingEntry {
  task_type: TaskType;
  provider_id: string;
  model_id: string;
  score: number;
  sample_count: number;
  updated_at: string;
  source_url?: string;
  source_label?: string;
}
export interface RankingDocument {
  schema_version: number;
  updated_at: string;
  source: string;
  entries: RankingEntry[];
}

export interface ProjectNote {
  id: string;
  content: string;
  updatedAt: string;
}

export interface AgentRole {
  id: string;
  name: string;
  instruction: string;
  providerId?: string | null;
  modelId?: string | null;
}

export interface ProviderStatus {
  id: string;
  name: string;
  kind: "cloud" | "local" | "opencode-account" | "app";
  connected: boolean;
  connectionState: "connected_local" | "connected_key" | "disconnected";
  detail: string;
  remaining?: number;
}

export interface ChatDelta {
  chatId: string;
  messageId: string;
  delta: string;
  done?: boolean;
  modelId?: string;
  taskType?: TaskType;
  reason?: string;
  activity?: ChatActivity;
  comparisonId?: string;
}
