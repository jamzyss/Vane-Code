# Wydania SmartRouter

Do czasu wyraźnego polecenia zatrzymania każda zmiana projektu otrzymuje nowe wydanie.
Zwiększaj numer wersji o jeden w części minor (0.2.0, 0.3.0 itd.), zerując patch.
Aktualizuj package.json, Cargo.toml, Cargo.lock i tauri.conf.json oraz informacje o wydaniu.
Uruchom testy i sprawdź wersje. Zapisz zmiany w Git i oznacz tagiem v<wersja>.
Jeśli skonfigurowano zdalne repozytorium i użytkownik nadal zezwala na publikację, wypchnij commit i tag.
Jeśli zdalnego repozytorium brak, zgłoś ten fakt i zachowaj lokalny commit i tag.
