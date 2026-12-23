# Vane Code 0.24.0

## Wersjonowanie
- Dodano widoczne w aplikacji objaśnienie MAJOR.MINOR.PATCH na przykładzie `0.23.0`.
- Rozszerzono `AGENTS.md`, by AI pracujące nad aplikacją stosowało tę samą interpretację i repozytoryjną regułę wydań.

## Weryfikacja
- `pnpm run build`
- `cargo check --manifest-path src-tauri/Cargo.toml --message-format=short`
- `node scripts/check-release-version.mjs 0.24.0`
