# Vane Code 0.23.0

## OpenCode
- Błędy JSON z OpenCode są teraz mapowane na komunikaty zrozumiałe dla użytkownika.
- Limit darmowego użycia dostawcy (HTTP 429) wskazuje, że trzeba wybrać inny model albo połączyć dostawcę z własnym dostępem w OpenCode.
- Błąd uwierzytelnienia wskazuje na konieczność ponownego logowania w OpenCode.

## Weryfikacja
- `cargo test --manifest-path src-tauri/Cargo.toml opencode::tests`
- `cargo check --manifest-path src-tauri/Cargo.toml --message-format=short`
- `pnpm run build`
- `node scripts/check-release-version.mjs 0.23.0`
