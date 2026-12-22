import { invoke, isTauri } from "@tauri-apps/api/core";

export interface LocalProfile { name: string; initials: string; color: string }
export interface UsageDay { date: string; tokens: number; messages: number }
export interface ProfileStats {
  tokens: number; messages: number; activeDays: number; record: UsageDay | null;
  currentStreak: number; currentStart: string | null;
  longestStreak: number; longestStart: string | null; longestEnd: string | null;
}
export interface UpdatePreferences { earlyAccess: boolean; autoDownload: boolean; autoInstall: boolean; teamUpdates: boolean }
const defaultProfile: LocalProfile = { name: "Profil lokalny", initials: "SR", color: "#174680" };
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
export async function getProfileStats(): Promise<ProfileStats> {
  if (native) return invoke("get_profile_stats");
  return { tokens: 0, messages: 0, activeDays: 0, record: null, currentStreak: 0, currentStart: null, longestStreak: 0, longestStart: null, longestEnd: null };
}
export const getActivityHeatmap = (): Promise<UsageDay[]> => native ? invoke("get_activity_heatmap") : Promise.resolve([]);
export const getUpdatePreferences = (): Promise<UpdatePreferences> => native ? invoke("get_update_preferences") : Promise.resolve(read("sr.updates", defaultUpdates));
export async function saveUpdatePreferences(preferences: UpdatePreferences): Promise<void> {
  if (native) return invoke("save_update_preferences", { preferences });
  write("sr.updates", preferences);
}
export const checkForUpdates = (): Promise<string> => native ? invoke("check_for_updates") : Promise.reject(new Error("Sprawdzanie aktualizacji nie jest dostępne w podglądzie."));
export const installUpdateWhenIdle = (): Promise<void> => native ? invoke("install_update_when_idle") : Promise.reject(new Error("Brak pobranej aktualizacji."));
