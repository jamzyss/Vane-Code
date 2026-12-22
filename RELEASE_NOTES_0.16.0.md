# Vane Code 0.16.0

## Zużycie tokenów
- Tokeny są liczone w każdej zakończonej odpowiedzi. Aplikacja używa wartości zgłoszonych przez dostawcę (OpenAI, Claude, Gemini, Grok, Ollama, OpenCode), a gdy dostawca ich nie poda, używa szacunku: jeden token na cztery znaki tekstu (prompt i odpowiedź).
- Szacunek obejmuje też odpowiedzi OpenCode przez HTTP, porównania modeli oraz generowanie obrazów (tokeny promptu).
- Podgląd Vite zapisuje lokalnie tokeny, wiadomości i żądania w `localStorage`. Statystyki profilu, rekordowy dzień, serie, wykres aktywności, cel dnia i pierścienie limitów liczą się więc również bez Tauri.
- Suma tokenów zależy od długości promptu i odpowiedzi, więc każda rozmowa zwiększa licznik „Tokeny” w profilu.

## Weryfikacja
- `tsc -b`, `vite build`
- `cargo test --manifest-path src-tauri/Cargo.toml` (test `estimate_tokens`)
- `bun scripts/check-release-version.mjs 0.16.0`
- Podgląd Vite w Chromium: wysłanie wiadomości zwiększa tokeny, wiadomości i aktywność w profilu.
