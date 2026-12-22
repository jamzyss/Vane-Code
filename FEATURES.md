# Vane Code UI feature inventory

Run scope: Playwright against the React/Vite preview in the isolated `ui-audit/after-profile` browser profile. This does not claim a native Tauri/backend test. “PASS” means the browser preview control was clicked and its visible UI effect checked.

| Area | Control / field / shortcut | Result |
| --- | --- | --- |
| Title bar | Code / Chat switch | PASS — one top switch; Code context appears only in Code |
| Title bar | Back / Forward navigation | NOT TESTED — requires populated native route history |
| Title bar | Sidebar and details panel toggles | PASS — details panel opened and closed; sidebar toggle not separately exercised |
| Title bar | Close tab | NOT TESTED |
| Title bar | Minimize / maximize / close window | NOT TESTED — native Tauri only |
| Icon rail | Workspace, tools, journal navigation | PASS — tools and journal views opened |
| Icon rail | Inbox/unread navigation | NOT TESTED |
| Icon rail | Updates | PASS — updates view opened |
| Icon rail | Help | PASS — help dialog opened; Escape closed it |
| Icon rail | Settings | PASS — provider settings dialog opened |
| Icon rail | Profile | PASS — profile view loaded and showed the no-activity state |
| Sidebar | New conversation | PASS — draft opens without a blank persisted/listed row |
| Sidebar | New project | PASS — named form accepts a name, submits, and shows confirmation |
| Sidebar | Search action | PASS — search dialog opened |
| Sidebar | Ctrl+K | PASS — opens conversation search |
| Sidebar | All / unread filter menu | PASS — toggled to unread and back |
| Sidebar | Collapse project group | NOT TESTED |
| Sidebar | Open conversation | PASS — search result opened a conversation; rail/history data is preview fixture data |
| Sidebar | Manage/rename/delete conversation | NOT TESTED |
| Composer | Message field and first send | PASS — message appeared and a non-empty row was created only after send |
| Composer | Enter / Shift+Enter | PASS — send and newline behavior checked |
| Composer | Attachment menu | PASS — menu and file action are visible; file selection/upload not exercised |
| Composer | Model picker | PASS — opens and displays an honest empty state; no provider models exist in preview |
| Composer | MCP picker and compare flow | PARTIAL — menu entries visible; actual tool/model execution not tested |
| Composer | Voice input | NOT TESTED — microphone permissions/native capability unavailable in preview |
| Profile | Edit / share / copy or save stats | NOT TESTED |
| Providers | API key, account login, OpenCode launch/URL, Ollama URL | NOT TESTED — native keyring/provider calls are unavailable in preview |
| Updates | Release notes, preference toggles, check/install | NOT TESTED — native updater is unavailable in preview |
| Other screens | Ranking, memory, teams, MCP, review interactions | NOT TESTED end to end |

The original prompt asks for every control to pass in a running Tauri app. That acceptance condition is **not met**: the available native window was already running without CDP, and a second WebView could not be created. The preview-only checks above do not substitute for the remaining native tests.
# Wydanie 0.13.0 — praca nad repozytorium

- `+` → `Repozytorium projektu`: wskazanie lub odłączenie lokalnego folderu — backend waliduje folder i zachowuje ścieżkę w lokalnym SQLite.
- Tryb `Code`: przekazanie ograniczonego, lokalnie odczytanego kontekstu repozytorium do czatu — weryfikacja: `cargo check` i build frontendu.
- Model przygotowuje propozycję do ręcznego zastosowania; nie ma automatycznego zapisu plików ani uruchamiania poleceń.
- Ręczny wybór rzeczywistego folderu i odpowiedź providera nie zostały przetestowane w natywnym oknie podczas tego wydania.
