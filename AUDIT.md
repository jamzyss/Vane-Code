# AUDIT — Vane Code UI

## Scope and method
- Baseline is the committed `v0.11.0` tree, mounted in a separate Playwright Chromium profile using Vite's browser preview and the unmodified `C:\Users\Jakub\Downloads\audit.mjs`.
- Final state uses the same isolated browser preview and script. The product's existing Windows instance was already open; a second Tauri WebView failed to create with WebView2 HRESULT `0x8007139F`. I did not terminate that process or access its database. Screenshots therefore validate the React preview, not native window chrome or Rust-backed data.
- The baseline and final screenshot sets are in `ui-audit/before/` and `ui-audit/after/`. The script saves 1920x1080, 1366x768, and 900x650 plus `report.json`.

## Baseline findings
The unmodified v0.11 UI produced 138 findings across the three viewports (46 repeated per size), with no browser console errors:
- Six visible font sizes, including 9, 10, and 11px text, plus a 32px greeting.
- Nine distinct non-zero corner radii.
- Targets below 24px in the mode switch, title controls, and model control.
- Several contrast ratios below 4.5:1 (lowest reported 3.3:1).
- Repeated controls/content: Code/Chat appeared twice; search had both a global action and a second filter input; OpenCode status repeated in the sidebar and start card; settings/profile had duplicate entry points.
- Three repeated landing cards used the same icon/title/description/arrow pattern. The page also had an all-caps eyebrow and an OpenCode status panel.
- Source inspection found that startup and “Nowa rozmowa” persisted an empty chat immediately. Code/Chat had no distinct mode context. The app lacked a bundled local font.
- An active rail marker was placed at `left: -7px`, crossing the rail edge and creating a stray vertical stroke.

## Final audit
`node audit.mjs after` exited 0 at all three viewport sizes. `report.json` has no console errors and no reported size, contrast, overflow, target-size, font-count, or radius-count problems. I viewed the final 900x650 screenshot after the run.

## Remaining limits
The preview uses frontend fixture conversations and cannot verify real Tauri commands, provider accounts, native window controls, filesystem paths, SQLite persistence, or Keyring behavior. The final screenshots are not screenshots of the already-running Windows Tauri window. Those items need a native run after the existing app is closed and restarted with CDP enabled, using a separately configured Tauri data directory.
