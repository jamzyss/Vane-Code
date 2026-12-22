export interface UiPreferences {
  displayName: string;
  theme: "dark" | "light";
  onboardingSeen: boolean;
  followSystem: boolean;
}

const storageKey = "smartrouter.ui.v1";
const defaults: UiPreferences = { displayName: "", theme: "dark", onboardingSeen: false, followSystem: false };

export function readUiPreferences(): UiPreferences {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) ?? "{}") as Partial<UiPreferences>;
    return {
      displayName: typeof saved.displayName === "string" ? saved.displayName.slice(0, 60) : defaults.displayName,
      theme: saved.theme === "light" || saved.theme === "dark" ? saved.theme : defaults.theme,
      onboardingSeen: saved.onboardingSeen === true,
      followSystem: typeof saved.followSystem === "boolean" ? saved.followSystem : false,
    };
  } catch { return defaults; }
}

export function writeUiPreferences(preferences: UiPreferences): void {
  try { localStorage.setItem(storageKey, JSON.stringify(preferences)); } catch { /* Storage may be unavailable in preview. */ }
}
