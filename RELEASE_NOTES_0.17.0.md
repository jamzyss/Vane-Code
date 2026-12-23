# Vane Code 0.17.0

## Aktualizacje z kanału wydań
- Sprawdzanie aktualizacji korzysta z pluginu aktualizacji Tauri i kanału GitHub Releases repozytorium `jamzyss/Vane-Code`.
- Kanał „Stabilny” czyta `https://github.com/jamzyss/Vane-Code/releases/latest/download/latest.json`. Kanał „Wczesny dostęp” czyta `https://github.com/jamzyss/Vane-Code/releases/download/early-access/latest.json`.
- Aplikacja weryfikuje podpis pobranego pakietu kluczem publicznym z `tauri.conf.json` i pokazuje postęp pobierania.
- Kanał Stabilny powstaje po wypchnięciu taga `v<wersja>`. Kanał Wczesny dostęp powstaje po ręcznym uruchomieniu workflow `Publish Vane Code update release` z kanałem `early`; wydanie ma tag `early-access` i jest oznaczone jako wstępne.

## Przełączniki
- „Wczesny dostęp” przełącza kanał, zeruje pobraną aktualizację i ponownie sprawdza wydania.
- „Automatycznie pobieraj aktualizacje” pobiera nowsze wydanie zaraz po sprawdzeniu kanału.
- „Instaluj aktualizacje automatycznie” instaluje pobraną wersję i uruchamia ponownie aplikację, gdy żaden agent nie pracuje.
- „Zezwalaj członkom zespołu na aktualizacje” honoruje plik `team-update-request` w katalogu danych aplikacji. Skrypt `scripts/request-team-update.ps1` zapisuje taką prośbę; gdy komputer jest bezczynny, aplikacja pobiera i instaluje aktualizację.
- Sprawdzanie w tle działa po starcie aplikacji, po zmianie preferencji, po zakończeniu pracy agentów i co 6 godzin.

## Konfiguracja kanału
- W `tauri.conf.json` są wpisane klucz publiczny, adres Stabilnego kanału i `createUpdaterArtifacts: true`.
- Klucz prywatny podpisu leży w `src-tauri/.updater-key/updater.key` (poza Git). Dodaj jego zawartość jako sekret GitHub `TAURI_SIGNING_PRIVATE_KEY`. Sekret `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` może być pusty, bo klucz nie ma hasła.
- Repozytorium musi być publiczne, bo aplikacja pobiera plik `latest.json` bez logowania. Obecnie adres GitHub zwraca 404.
- Workflow `.github/workflows/publish-update.yml` buduje pakiety NSIS, DMG, AppImage, DEB i RPM, podpisuje je i publikuje wydanie z `latest.json`.

## Weryfikacja
- `tsc -b`, `vite build`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `bun scripts/check-release-version.mjs 0.17.0`
- Nie sprawdzono publikacji wydania ani instalacji pakietu: kanał GitHub nie jest jeszcze opublikowany, a repozytorium zwraca 404.
