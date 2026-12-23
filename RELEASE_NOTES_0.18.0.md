# Vane Code 0.18.0

## Kompozytor
- Usunięto opcję „Dyktowanie” z menu modelu i narzędzi w kompozytorze.
- Usunięto kod `webkitSpeechRecognition` i `SpeechRecognition`, bo WebView2 nie ma wbudowanego rozpoznawania mowy, więc opcja zawsze kończyła się komunikatem o błędzie.

## Weryfikacja
- `tsc -b`, `vite build`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `bun scripts/check-release-version.mjs 0.18.0`
- Nie sprawdzono wyglądu menu w oknie natywnym. W menu nie ma już przycisku dyktowania.
