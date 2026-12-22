# Vane Code redesign analysis (2026-12-22)

## Stack and existing UI
- Desktop shell: Tauri v2 with Rust backend (`src-tauri/`). Window decorations are disabled in `src-tauri/tauri.conf.json`; React `TitleBar` implements native window controls and drag region.
- Frontend: React 19 + TypeScript, Vite, Tailwind CSS v4 utilities plus component CSS in `src/app/workspace/workspace.css` and global CSS.
- Icons: `lucide-react`. Font stack is Inter, Segoe UI, system UI; no bundled Inter font asset was found.
- Main components: `WorkspaceShell.tsx` (`TitleBar`, `IconRail`, `ThreadList`, `Sidebar`, `ChatCanvas`), `Composer.tsx`, `App.tsx` (start screen and cards), styles in `workspace.css`.
- Existing release test: `scripts/test-release-collection.py`; no UI test framework or localization files found.

## Baseline before redesign
- The current committed UI has a 36px titlebar, 49px rail, resizable ~280px sidebar, provider status row at the top of the main canvas, conversation rows with colorful icons and previews, a dense quick action/usage/filter block, and a centered start screen with local stats and three entry cards.
- CSS variables exist for workspace surfaces and text, but some component styling is inline and a few colors are repeated in component CSS.
- No `shot.mjs` or screenshot automation script exists in the repository, so a baseline screenshot could not be generated with the supplied procedure. No files outside the project were created as a substitute.

## Plan
1. Record this project analysis and baseline.
2. Simplify the thread list to title/time rows and compact project labels while retaining unread and management actions.
3. Consolidate sidebar quick actions and put filters in the search/filter menu.
4. Move OpenCode status into the sidebar and remove the floating status row from the canvas.
5. Simplify and enlarge the empty state, composer, and three local action cards.
6. Centralize dark palette and spacing/type scale in CSS tokens; retain light theme mappings.
7. Build after each component/style step, then run frontend build, Rust check, and release collection test.
8. Bump to 0.11.0, update release notes, commit and tag locally.

## Risks
- There is no screenshot tooling in the repository, so final visual comparison must be done in the running desktop app.
- The sidebar's search dialog and the inline conversation search need to keep their existing behavior while reducing controls.
- The empty state has a fixed composer below it, so layout changes must preserve small-window scrolling and composer visibility.

## Zmiany wykonane
- Sidebar uproszczono do wierszy akcji, stanu OpenCode, wyszukiwania z menu filtrów, grup rozmów, profilu i ustawień.
- Wiersze rozmów pokazują tytuł, czas względny i stan nieprzeczytany; usunięto dekoracyjne awatary i drugą linię podglądu.
- Status OpenCode przeniesiono do sidebaru. Kliknięcie odświeża, próbuje uruchomić wykrytą binarkę lub otwiera ustawienia.
- Ekran startowy ma lekki nagłówek, informację o lokalnym przechowywaniu i trzy karty akcji. Composer powiększono; skróty są dostępne po najechaniu na pole.
- Utworzono tokeny dla odstępów, promieni, typografii i powierzchni. Backend i format danych pozostają bez zmian.
