import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export interface LocalProfile { name: string; initials: string; color: string }
export interface UsageDay { date: string; tokens: number; messages: number }
export interface ProfileStats {
  tokens: number; messages: number; activeDays: number; record: UsageDay | null;
  currentStreak: number; currentStart: string | null;
  longestStreak: number; longestStart: string | null; longestEnd: string | null;
}
export interface UpdatePreferences { earlyAccess: boolean; autoDownload: boolean; autoInstall: boolean; teamUpdates: boolean }
export type UpdatePhase = "idle" | "checking" | "upToDate" | "available" | "downloading" | "ready" | "installing" | "error";
export interface UpdateStatus {
  channel: "stable" | "early"; state: UpdatePhase; currentVersion: string;
  availableVersion: string | null; notes: string | null; progress: number | null; total: number | null;
  message: string; checkedAt: string | null;
}
const defaultProfile: LocalProfile = { name: "Profil lokalny", initials: "VC", color: "#174680" };
const defaultUpdates: UpdatePreferences = { earlyAccess: false, autoDownload: true, autoInstall: false, teamUpdates: false };
const native = isTauri();
function read<T>(key: string, fallback: T): T {
  try { return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback; } catch { return fallback; }
}
function write<T>(key: string, value: T): void { localStorage.setItem(key, JSON.stringify(value)); }
export const getProfile = (): Promise<LocalProfile> => native ? invoke("get_profile") : Promise.resolve(read("sr.profile", defaultProfile));
export async function updateProfile(profile: LocalProfile): Promise<LocalProfile> {
  if (native) return invoke("update_profile", { profile });
  write("sr.profile", profile); return profile;
}
const usageKey = "sr.usage";
const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const shiftDay = (days: number) => { const date = new Date(); date.setHours(12, 0, 0, 0); date.setDate(date.getDate() + days); return dayKey(date); };
/** Zapisuje zużycie w podglądzie Vite, żeby statystyki i wykres liczyły tokeny także bez Tauri. */
export function recordLocalUsage(tokens: number, messages: number): void {
  if (native) return;
  const map = read<Record<string, UsageDay>>(usageKey, {});
  const today = dayKey(new Date());
  const entry = map[today] ?? { date: today, tokens: 0, messages: 0 };
  map[today] = { date: today, tokens: entry.tokens + Math.max(0, Math.round(tokens)), messages: entry.messages + Math.max(0, messages) };
  write(usageKey, map);
}
function previewDays(): UsageDay[] {
  const map = read<Record<string, UsageDay>>(usageKey, {});
  const days: UsageDay[] = [];
  for (let i = 364; i >= 0; i--) { const key = shiftDay(-i); days.push(map[key] ?? { date: key, tokens: 0, messages: 0 }); }
  return days;
}
function previewStats(): ProfileStats {
  const days = previewDays();
  const active = days.filter((day) => day.messages > 0 || day.tokens > 0);
  let longest = 0, run = 0, start: string | null = null, previous = "";
  let longestStart: string | null = null, longestEnd: string | null = null, record: UsageDay | null = null;
  for (const day of active) {
    const date = new Date(day.date + "T12:00:00"); date.setDate(date.getDate() - 1);
    if (previous && dayKey(date) === previous) run += 1; else { run = 1; start = day.date; }
    if (run > longest) { longest = run; longestStart = start; longestEnd = day.date; }
    previous = day.date;
    if (!record || day.tokens > record.tokens || (day.tokens === record.tokens && day.date > record.date)) record = day;
  }
  const current = previous === dayKey(new Date()) || previous === shiftDay(-1);
  return {
    tokens: days.reduce((sum, day) => sum + day.tokens, 0), messages: days.reduce((sum, day) => sum + day.messages, 0),
    activeDays: active.length, record,
    currentStreak: current ? run : 0, currentStart: current ? start : null,
    longestStreak: longest, longestStart, longestEnd,
  };
}
export async function getProfileStats(): Promise<ProfileStats> {
  if (native) return invoke("get_profile_stats");
  return previewStats();
}
export const getActivityHeatmap = (): Promise<UsageDay[]> => native ? invoke("get_activity_heatmap") : Promise.resolve(previewDays());
export const getUpdatePreferences = (): Promise<UpdatePreferences> => native ? invoke("get_update_preferences") : Promise.resolve(read("sr.updates", defaultUpdates));
export async function saveUpdatePreferences(preferences: UpdatePreferences): Promise<void> {
  if (native) return invoke("save_update_preferences", { preferences });
  write("sr.updates", preferences);
}
export const getUpdateStatus = (): Promise<UpdateStatus> => native ? invoke("get_update_status") : Promise.resolve({ channel: "stable", state: "idle", currentVersion: "", availableVersion: null, notes: null, progress: null, total: null, message: "", checkedAt: null });
export const checkForUpdates = (): Promise<UpdateStatus> => native ? invoke("check_for_updates") : Promise.reject(new Error("Sprawdzanie aktualizacji działa w aplikacji desktopowej."));
export const installUpdateWhenIdle = (): Promise<UpdateStatus> => native ? invoke("install_update_when_idle") : Promise.reject(new Error("Instalacja aktualizacji działa w aplikacji desktopowej."));
export const appIdle = (): Promise<void> => native ? invoke("app_idle") : Promise.resolve();
export function onUpdateStatus(callback: (status: UpdateStatus) => void): () => void {
  if (!native) return () => {};
  let disposed = false;
  let unlisten: (() => void) | undefined;
  void listen<UpdateStatus>("updates:status", (event) => callback(event.payload))
    .then((stop) => { if (disposed) stop(); else unlisten = stop; })
    .catch(() => {});
  return () => { disposed = true; unlisten?.(); };
}
