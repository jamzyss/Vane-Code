# Vane Code 0.22.0

## Sprawdzanie pracy przez agenta
- Każde zadanie dla agenta ma dodaną instrukcję systemową (`COMPLETION_RULE` w `src-tauri/src/lib.rs`).
- Po wykonaniu zadania agent ma uruchomić dostępne testy, kompilację lub inne kroki weryfikacji pasujące do zadania.
- Jeśli coś jest niedokończone, niepełne lub nie działa, agent ma to dokończyć przed wysłaniem odpowiedzi.
- W odpowiedzi agent krótko pisze, co sprawdził i co poprawił.
- Instrukcja działa dla zwykłych dostawców, OpenCode, porównania modeli i zespołu agentów.

## Weryfikacja
- `tsc -b`, `vite build`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `cargo test --manifest-path tools/storage-check/Cargo.toml`
- `bun scripts/check-release-version.mjs 0.22.0`
