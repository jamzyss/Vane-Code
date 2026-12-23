# Wydania Vane Code

## Znaczenie numeru wersji

Vane Code używa formatu `MAJOR.MINOR.PATCH` (SemVer):
- `MAJOR` opisuje zgodność główną. Wersje `0.x` oznaczają etap przed stabilnym wydaniem `1.0.0`; nie deklarujemy jeszcze stabilności API ani formatów danych.
- `MINOR` oznacza kolejne wydanie aplikacji z funkcjami i zmianami. Dla przykładu w `0.23.0` liczba `23` to numer wydania minor.
- `PATCH` oznacza poprawki błędów zgodne z tym samym wydaniem minor. Ostatnie `0` w `0.23.0` znaczy, że nie wydano jeszcze poprawkowego wydania `0.23.1`.

Przy tworzeniu lub poprawianiu aplikacji AI ma odróżniać znaczenie SemVer od reguły wydań Vane Code poniżej. Reguła repozytorium ma pierwszeństwo: każda zmiana projektu tworzy następne wydanie minor (`0.23.0` → `0.24.0`), a patch wraca do `0`, również dla poprawki błędu. Nie zwiększaj MAJOR automatycznie; zmianę na `1.0.0` wykonaj tylko na wyraźne polecenie.

Do czasu wyraźnego polecenia zatrzymania każda zmiana projektu otrzymuje nowe wydanie.
Zwiększaj numer wersji o jeden w części minor (0.2.0, 0.3.0 itd.), zerując patch.
Aktualizuj package.json, Cargo.toml, Cargo.lock i tauri.conf.json oraz informacje o wydaniu.
Uruchom testy i sprawdź wersje. Zapisz zmiany w Git i oznacz tagiem v<wersja>.
Jeśli skonfigurowano zdalne repozytorium i użytkownik nadal zezwala na publikację, wypchnij commit i tag.
Jeśli zdalnego repozytorium brak, zgłoś ten fakt i zachowaj lokalny commit i tag.
