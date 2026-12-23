# Vane Code 0.20.0

## Poprawki budowania
- Poprawiono logowanie dostawcy w terminalu na Linuksie (`src-tauri/src/opencode.rs`). Polecenie jest przekazywane do `sh -lc` jako referencja, więc wersja dla Linuksa się kompiluje.
- Usunięto ostrzeżenie o nieosiągalnym kodzie po restarcie aplikacji w instalacji aktualizacji na macOS i Linuksie (`src-tauri/src/updates.rs`).

## Weryfikacja
- `tsc -b`, `vite build`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `cargo test --manifest-path tools/storage-check/Cargo.toml`
- `bun scripts/check-release-version.mjs 0.20.0`
- Kompilacja dla Linuksa sprawdzana w workflow `Publish Vane Code update release`.
