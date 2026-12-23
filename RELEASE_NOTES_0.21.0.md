# Vane Code 0.21.0

## Role w zespołach agentów
- Każda rola w widoku „Zespoły agentów” ma przycisk edycji. Wczytuje on nazwę, instrukcję i model roli do formularza.
- Przycisk „Zapisz rolę” aktualizuje rolę wybraną do edycji (zachowuje jej identyfikator) zamiast tworzyć nową. Bez wybranej roli nadal tworzy nową rolę.
- Podczas edycji formularz pokazuje informację i przycisk „Anuluj”. Usunięcie edytowanej roli czyści formularz.

## Weryfikacja
- `tsc -b`, `vite build`
- `cargo test --manifest-path src-tauri/Cargo.toml`
- `cargo test --manifest-path tools/storage-check/Cargo.toml`
- `bun scripts/check-release-version.mjs 0.21.0`
