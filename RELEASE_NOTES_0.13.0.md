# Vane Code 0.13.0

## Prywatna praca nad repozytorium
- W composerze wybierz `+` → `Repozytorium projektu` i wskaż lokalny folder Vane Code.
- W trybie Code Vane Code dołącza do zapytania maksymalnie 24 pliki źródłowe (łącznie do 36 KB tekstu); pomija katalogi zależności/buildów, ukryte pliki oraz znane pliki sekretów.
- Ścieżka jest przechowywana w lokalnej konfiguracji SQLite. Treść repozytorium trafia do wybranego dostawcy/modelu tak samo jak treść wiadomości.
- Model może analizować projekt i przygotowywać poprawki do ręcznego zastosowania. Automatyczny zapis, wykonywanie poleceń, testów czy commitów nie jest włączony.

## Weryfikacja
- `cargo check --manifest-path src-tauri/Cargo.toml --message-format=short`
- `pnpm run build`
- `PYTHONIOENCODING=utf-8 python scripts/test-release-collection.py`
