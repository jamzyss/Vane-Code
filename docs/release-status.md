# Stan wydania Vane Code

## Windows

Budowa standardowa została przerwana z powodu braku programu linkującego Visual Studio. Próba z dostępnym kompilatorem GNU dotarła do błędu kompilacji zależności keyring. Nie powstał zweryfikowany plik aplikacji Windows.

Skrypt pakowania i instalator NSIS przeszły próbę z zastępczym plikiem. Wynik tej próby nie jest aplikacją Vane Code. Uruchomienie instalatora i aplikacji z rzeczywistym plikiem pozostaje niezweryfikowane.

## Zakres MVP

| Element | Stan |
| --- | --- |
| Czat i dostawcy | Kod interfejsu i adapterów istnieje. Brak testu pełnej aplikacji z rzeczywistymi kontami dostawców. |
| Router i ranking | Testy wydzielonego routera oraz kompilacja interfejsu są dostępne. Pełny przebieg natywny pozostaje niezweryfikowany. |
| Porównania i limity | Lokalny zapis głosów i żądań oraz ustawienia limitów są zaimplementowane. Nie potwierdzono limitów raportowanych przez dostawców. |
| Instalator i wydanie | Skrypt i workflow przygotowują pakiety. Skonfigurowano kanał aktualizacji GitHub (podpis, `latest.json`, workflow publikacji), ale repozytorium zwraca 404 i nie opublikowano wydania. |
| Publiczny ranking | Statyczna strona i eksport danych są dostępne w projekcie. Publikacja strony wymaga osobnego wdrożenia. |
| Pamięć i MCP | Kod lokalnej pamięci i wywołań MCP istnieje. Wydzielone testy SQLite i lokalnego MCP przeszły. |
| Konta, Stripe i Pro | Brak wdrożenia kont, płatności i planu Pro. Cena i zakres planu wymagają decyzji właściciela. |
| Aktualizacje | Sprawdzanie, pobieranie, weryfikacja podpisu i instalacja są podłączone do kanałów GitHub. Brak opublikowanego kanału, więc instalacji nie sprawdzono na gotowym wydaniu. |
| Przegląd wydania | Lokalny widok zapisuje wyniki pięciu testerów i uruchamia testy routera. Brak wyników rzeczywistej grupy testerów i publikacji. |

## Ograniczenia

Nie zweryfikowano działania aplikacji jako gotowego pakietu Windows ani wymiany danych z usługami produkcyjnymi. Ten dokument opisuje stan projektu i nie stanowi zatwierdzenia wydania.
