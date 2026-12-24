# Vane Code

## 0.13.0
- Dodano prywatne wskazanie lokalnego repozytorium i ograniczone dołączanie wybranych plików źródłowych do rozmów w trybie Code.
- Model może analizować repozytorium i przygotować proponowane poprawki; aplikacja nie uruchamia poleceń ani nie zapisuje zmian w repozytorium.

Lokalna aplikacja desktopowa do rozmów z modelami AI. Interfejs działa w React, a aplikacja Windows korzysta z Tauri i Rust.

## Uruchomienie interfejsu

Zainstaluj Node.js 24 i pnpm 11, a następnie uruchom w katalogu projektu

```powershell
pnpm install --frozen-lockfile
pnpm dev
```

Otwórz `http://127.0.0.1:1420`. Przeglądarka pokazuje podgląd interfejsu. Rozmowy z modelami i trwały zapis wymagają aplikacji desktopowej.

## Aplikacja Windows

Po przygotowaniu narzędzi do budowania aplikacji Tauri dla Windows uruchom

```powershell
pnpm tauri dev
```

Ollama domyślnie działa pod adresem `http://localhost:11434`. Interfejs dostawców obejmuje OpenAI, Claude, Gemini i Grok. W rankingu można dodać modele dostawcy bez oceny benchmarkowej. Router korzysta z modeli dostępnych u dostawcy i wpisanych do rankingu dla danego zadania. Wpisy początkowe są przykładowymi ocenami i można je zmienić w widoku rankingu.

## Funkcje

- Historia rozmów w lokalnej bazie SQLite i strumieniowanie odpowiedzi.
- Automatyczna klasyfikacja zadania, wybór modelu i ręczny wybór dla kolejnej wiadomości.
- Porównanie dwóch odpowiedzi i zapis wybranej odpowiedzi w rozmowie.
- Notatki projektu dołączane do rozmów i role agentów z własnymi instrukcjami.
- Sekwencyjna praca wybranych ról w jednej rozmowie. Kolejność wynika z kolejności zaznaczenia ról.
- Edycja lokalnego rankingu oraz statyczna strona `ranking.html` w wyniku budowania interfejsu.
- Dzienne limity żądań dla modeli i podsumowanie lokalnego użycia. Router pomija modele po wykorzystaniu 90% ustawionego limitu. Przy pisaniu i prostych zadaniach mocniej uwzględnia pozostały zapas.
- Zarządzanie historią rozmów, w tym zmiana nazwy i usuwanie.
- Dodawanie serwerów MCP przez adres HTTP, wybór katalogów dla czatu i zatwierdzanie propozycji wywołań modelu. Wynik można wstawić do kolejnej wiadomości.

## Generowanie obrazów

Po podłączeniu Gemini wybierz w rankingu kategorię Grafika i dodaj dostępny model obrazowy Google. Nowa instalacja zawiera przykładowy wpis `gemini-2.5-flash-image` bez oceny benchmarkowej. Dostępność zależy od konta.

W czacie włącz przycisk „Obraz”, opisz grafikę i wyślij wiadomość. Router wybiera najwyżej oceniony dostępny model Google z kategorii Grafika, uwzględniając lokalny limit. Obraz zapisuje się w historii rozmowy. Generowanie może wiązać się z opłatą dostawcy.

Formaty adapterów oparto na dokumentacji [Claude](https://platform.claude.com/docs/en/build-with-claude/streaming), [Gemini](https://ai.google.dev/api/generate-content) i [Grok](https://docs.grok.com/developers/rest-api-reference/inference/chat-completions).

## Testy routera

Uruchom `./scripts/check-router.ps1`, aby sprawdzić klasyfikację, wybór modelu i zachowanie przy wyczerpaniu limitu. Przypadki znajdują się w `src-tauri/resources/router-cases.v1.json`. Testy korzystają z kodu routera i rankingu aplikacji.

Test lokalnego serwera MCP uruchom przez `cargo test --manifest-path tools/mcp-check/Cargo.toml`. Sprawdza pobranie katalogu i wywołanie przykładowego narzędzia.

## Benchmarki

W rankingu wybierz „Pokaż zestaw SWE-bench”, sprawdź wyniki i zastosuj je do edycji. Zapis rankingu jest osobną czynnością. Wyniki SWE-bench dotyczą systemu z agentem, więc ich porównywalność zależy od konfiguracji testu.

Zestaw można odświeżyć przez `./scripts/fetch-swe-benchmark.ps1`. Zapisany plik JSON można wczytać w widoku rankingu. Import zastępuje wpisy tego samego modelu, dostawcy i typu zadania.

## Przegląd wydania

Widok „Przegląd wydania” pozwala przygotować pytanie o propozycję poprawki, zapisać wersję i ścieżkę pakietu testowego, uruchomić regresje routera oraz odnotować wyniki pięciu testerów. Zmiana kandydata zeruje wyniki. Zatwierdzenie jest lokalnym wpisem właściciela po zaliczeniu testów. Publikację pakietu wykonuje właściciel oddzielnie.

## Dane publicznego rankingu

W widoku rankingu wybierz „Kopiuj JSON rankingu” i zapisz skopiowane dane w pliku JSON. Eksport uwzględnia lokalne głosy i zawiera dane modeli bez treści rozmów. Sprawdź dane przed publikacją.

```powershell
./scripts/set-public-ranking.ps1 -RankingFile ./ranking-export.json
pnpm build
```

Strona `ranking.html` odczytuje plik `ranking-data.json`. Po budowaniu oba pliki znajdują się w `dist`. Publikację zawartości katalogu wykonuje właściciel projektu.

## Pakiety Windows

Workflow `Windows packages` buduje aplikację i przygotowuje instalator z własnym ekranem oraz wersję portable. Uruchom go ręcznie w GitHub Actions. Gotowe pliki pojawią się w artefaktach uruchomienia. Publikacja wydania pozostaje osobną czynnością właściciela.

Lokalne pakowanie wymaga zbudowanego pliku `src-tauri/target/release/smartrouter.exe` oraz programu `makensis`.

```powershell
pnpm tauri build --no-bundle
./scripts/package-windows.ps1 -Version 0.1.0
```

Pakiety trafią do `artifacts`.

## Stan projektu

Frontend buduje się przy użyciu `pnpm build`. Budowa natywna wymaga jeszcze rozwiązania błędu zależności Rust i potwierdzenia działania aplikacji Windows. Wywoływanie MCP jest obecnie ręczne. Adaptery Claude, Gemini i Grok wymagają testów z rzeczywistymi kontami dostawców. Strona rankingu zawiera dane początkowe, a jej publikacja i aktualizacja na serwerze wymagają osobnego wdrożenia. Automatyczne aktualizacje, konta, plan Pro i płatności nie są wdrożone.


## Zbiorcze głosy społeczności

W rankingu wybierz „Kopiuj zbiorcze głosy”. Eksport zawiera typ zadania, dostawcę, model oraz liczby porównań i wygranych. Udostępnienie pliku administratorowi jest dobrowolne.

Administrator może połączyć pliki z różnych instalacji z rankingiem bazowym:

~~~powershell
./scripts/merge-ranking-votes.ps1 -Baseline ./ranking-base.json -VoteFiles @('./votes-a.json', './votes-b.json') -Output ./ranking-community.json
./scripts/set-public-ranking.ps1 -RankingFile ./ranking-community.json
~~~

Używaj nieprzeliczonego rankingu bazowego oraz jednego aktualnego eksportu z każdej instalacji. Eksporty są zbiorcze i nie mają identyfikatorów, więc ponowne dodanie tego samego pliku policzy głosy drugi raz. Skrypt uwzględnia głosy modeli obecnych w bazie i ostrzega o pozostałych.

Test lokalnej bazy i agregacji głosów:

~~~powershell
cargo test --manifest-path tools/storage-check/Cargo.toml
~~~

Test obejmuje ukończone porównania, zapis ustawień i wyszukiwanie historii. Korzysta z kodu aplikacji i tymczasowej bazy SQLite.

## Własne zadania porównawcze

W rankingu wybierz kategorię i model w sekcji „Własne testy modeli”. Otwórz zadanie w nowym czacie i wyślij je ręcznie. Po odpowiedzi wróć do rankingu i zaznacz spełnione kryteria. Wynik to udział spełnionych kryteriów. Przenieś go do edycji i zapisz ranking. Test grafiki ocenia opis ilustracji. Wywołania modeli mogą zużywać limit dostawcy.

## Projekty i pamięć

W widoku „Pamięć projektu” utwórz projekt i przypisz do niego bieżącą rozmowę. Nowe rozmowy tworzone z tej rozmowy dziedziczą projekt. Każdy projekt ma osobne notatki. Dotychczasowe notatki pozostają w projekcie domyślnym. Router dołącza do rozmowy wyłącznie notatki jej projektu.

Automatyczny zestaw testów uruchom w rankingu przez „Uruchom 7 testów”. Każde zadanie tworzy osobną rozmowę i może zużyć limit dostawcy. Wyniki są oceniane według zgodności pól JSON. Test grafiki sprawdza opis ilustracji, a nie wygenerowany obraz. Przeniesienie wyników i zapis rankingu wymagają osobnych działań. Samą ocenę sprawdzisz przez `node scripts/check-benchmarks.mjs`.

Zapisane zespoły znajdziesz w widoku „Zespoły”. Wybierz role, ustaw ich kolejność i zapisz nazwę zespołu. Zespół można ponownie wybrać i edytować. Po usunięciu roli zespół pomija ją przy wczytywaniu i pozwala zapisać poprawiony skład.

Szablony zespołów można kopiować i importować w widoku „Zespoły”. Import tworzy nowe role i zespół w podanej kolejności. Przypisania modeli trzeba ustawić lokalnie. W aplikacji desktopowej role i zespół są zapisywane w jednej transakcji.

## Profil, aktualizacje i pakiety 0.1.0

Profil i ustawienia aktualizacji są dostępne z ustawień oraz z paska bocznego. Statystyki są zapisywane w lokalnej bazie SQLite od momentu wdrożenia tej funkcji. Licznik wiadomości obejmuje odpowiedzi modeli, w tym odpowiedzi porównawcze i obrazy. Tokeny obejmują wartości zgłoszone przez dostawców, a gdy dostawca ich nie poda (na przykład OpenCode przez HTTP, porównania lub obrazy), szacunek: jeden token na cztery znaki promptu i odpowiedzi. W podglądzie Vite tokeny, wiadomości i żądania są zapisywane lokalnie w przeglądarce. Dni są liczone według lokalnego kalendarza. KPI obejmują ostatnie 365 dni, a mapa pokazuje 52 tygodnie kalendarzowe z bieżącym tygodniem. Kopiowanie karty wymaga działania użytkownika i obsługi schowka przez system.

Widok aktualizacji zapisuje preferencje lokalnie i steruje sprawdzaniem, pobieraniem oraz instalacją aktualizacji z kanału wydań GitHub. Aplikacja nie wysyła statystyk profilu.

## Budowanie pakietów

Workflow .github/workflows/release.yml uruchamia się po dodaniu taga v0.1.0 lub ręcznie. Przygotowuje artefakty Windows x64 i ARM64, macOS Intel i Apple Silicon oraz Linux x64 i ARM64. Po udanych kompilacjach łączy pakiety i plik SHA256SUMS w artefakt Vane Code-release. Pakiety są dostępne w wynikach uruchomienia workflow. Workflow nie publikuje samodzielnie wydania.

Na Linuksie można zainstalować AppImage dla bieżącego użytkownika poleceniem:

    bash scripts/install-linux.sh /ścieżka/do/Vane Code.AppImage

Na macOS pakiety DMG powstają osobno dla obu architektur. Natywne formaty i działanie aplikacji wymagają weryfikacji na systemach docelowych. Dystrybucje Linuksa muszą zapewniać zgodne biblioteki systemowe. Dostępność wszystkich platform w tym projekcie nie została potwierdzona.

## Wersja desktopowa 0.4.0

Nowa powłoka pulpitu zawiera pasek tytułu z kartą rozmowy, pionowy pasek nawigacji, wyszukiwalne i filtrowane foldery rozmów, regulowany panel boczny oraz pole wiadomości przy dolnej krawędzi. W demonstracyjnym podglądzie znajdziesz przykładowe rozmowy. W aplikacji natywnej wątki są pobierane z lokalnej bazy SQLite. Ustawienie `decorations: false` w `src-tauri/tauri.conf.json` włącza własny pasek okna. Przeciąganie wykonuje komenda Tauri, a przyciski zarządzają rozmiarem i zamknięciem okna. Na Windowsie ta wersja wydaje instalator EXE oraz przenośne archiwum ZIP.
## Wersja desktopowa 0.5.0

Z panelu „Aktualizacje” uruchom „Sprawdź aplikację”, aby zobaczyć stan lokalnych dostawców, dostępne modele i wyniki testów reguł routingu. Raport można wkleić do nowej rozmowy i poprosić chatbot o analizę oraz propozycję poprawki. Funkcja nie edytuje ani nie zapisuje kodu. OpenCode zachowuje najnowsze wiadomości, przycinając starszy kontekst do limitu promptu modelu. Notatki projektu są dołączane tylko wtedy, gdy ich użycie jest włączone.

## Wersja desktopowa 0.6.0

W ustawieniach OpenCode można rozpocząć logowanie kontem ChatGPT, Claude lub Google AI Ultra. Vane Code otwiera do tego osobny terminal i nie prosi o hasło dostawcy. Konto ChatGPT może wymagać obsługiwanego planu i OpenCode. Konto Claude wymaga zainstalowanego Claude Code. Logowanie Google AI Ultra jest pilotażowe, dostępność zależy od konta, a przetwarzanie stosuje warunki Google AI Ultra. Po logowaniu odśwież wykrywanie, wybierz model OpenCode i wskaż go w selektorze modelu czatu. OpenCode zarządza tokenami dostawców lokalnie.

## Wersja desktopowa 0.7.0

Rozszerzono wykrywanie OpenCode i dodano override ścieżki binarki, uruchamianie klienta oraz obsługę porównywarki modeli OpenCode. Uporządkowano nieużywane interfejsy Rust.

## Wersja desktopowa 0.8.0

Dodano automatyczne wykrywanie endpointu OpenCode, odczyt modeli z API z fallbackiem do CLI, generowanie przez lokalne API, uruchamianie usługi w tle oraz panel statusu z konfiguracją URL i binarki.

## Wersja desktopowa 0.9.0

Naprawiono wykrywanie OpenCode Desktop na Windows przez jego osadzony CLI w LOCALAPPDATA/Programs/ai.opencode.desktop/resources/opencode-cli.exe.

## Wersja desktopowa 0.10.0

Przebudowano przestrzeń roboczą: dodano przełącznik Code/Chat, szybkie akcje i skróty w pasku bocznym oraz ekran startowy z lokalnymi statystykami i wejściami do OpenCode, modeli i rankingu. Zachowano dotychczasowe komendy Tauri i przepływ rozmów.

## Wersja desktopowa 0.11.0

Uproszczono obszar roboczy: lista rozmów pokazuje tytuły i wiek, filtry przeniesiono do menu, a status OpenCode znalazł się w sidebarze. Ekran startowy i composer dostały większy, spokojniejszy układ; zachowano istniejące rozmowy, modele, ustawienia i integracje.

## Wersja desktopowa 0.12.0

Uproszczono UI zgodnie z audytem: usunięto powielone karty i wyszukiwarki, Code/Chat ma jeden przełącznik, a pusty szkic rozmowy nie jest zapisywany. Dodano formularz tworzenia projektu, jawne stany profilu/sidebaru, lokalny font Inter i audyt Playwright. Weryfikacja natywnego okna oraz integracji Tauri wymaga ponownego uruchomienia aplikacji z CDP.

## Wersja desktopowa 0.15.0

Interfejs przestrzega przepisu Vane Code: tokeny, DM Sans i Geist Mono, górna belka 48px, lista czatów z kartą „Cel dnia”, zwijanymi folderami i awatarami, start z płomieniem serii i szablonami, pole tekstowe z gooey pod „+”, menu modelu wyrastające z przycisku, dock z magnetycznym powiększaniem i limitami oraz panelem aktywności. Dodano menu czatu pod prawym przyciskiem z „Cofnij”, komendy `/nowy`, `/wyczysc`, `/pauza`, `/aktywnosc`, `/panel`, iskry i rozgrzewanie pola, wpadające cyfry, skeleton stron, wykres 53×7 i przełączniki 38×22. Szczegóły w `RELEASE_NOTES_0.15.0.md`.

## Wersja desktopowa 0.16.0

Zużycie tokenów jest liczone w każdej odpowiedzi: z wartości zgłoszonych przez dostawcę albo z szacunku (jeden token na cztery znaki promptu i odpowiedzi), gdy dostawca ich nie podaje. Obejmuje to OpenCode, porównania modeli i generowanie obrazów. Podgląd Vite zapisuje tokeny, wiadomości i żądania w `localStorage`, więc profil, wykres aktywności i cel dnia liczą się także bez Tauri. Szczegóły w `RELEASE_NOTES_0.16.0.md`.

## Wersja desktopowa 0.22.0

Agent dostaje stałą instrukcję: po wykonaniu zadania sprawdza swoją pracę (testy, kompilacja lub inne kroki pasujące do zadania), dokańcza braki i krótko pisze, co sprawdził. Działa to dla zwykłych dostawców, OpenCode, porównania modeli i zespołu agentów. Szczegóły w `RELEASE_NOTES_0.22.0.md`.

## Wersja desktopowa 0.30.0

Przed wysłaniem wiadomości Vane Code usuwa wyłącznie nadmiarowe odstępy, zachowując bloki i fragmenty kodu inline. Pamięć projektu nie powtarza identycznych notatek, a długie polecenie OpenCode zachowuje cel z początku oraz kryteria z końca. Szczegóły w `RELEASE_NOTES_0.30.0.md`.

## Wersja desktopowa 0.21.0

W widoku „Zespoły agentów” rola ma przycisk edycji. Wczytuje on dane roli do formularza, a „Zapisz rolę” aktualizuje tę rolę zamiast tworzyć nową. Edycję można anulować. Szczegóły w `RELEASE_NOTES_0.21.0.md`.

## Wersja desktopowa 0.20.0

Naprawiono budowanie dla Linuksa (referencja polecenia logowania w terminalu) i usunięto ostrzeżenie o nieosiągalnym kodzie w instalacji aktualizacji na macOS i Linuksie. Szczegóły w `RELEASE_NOTES_0.20.0.md`.

## Wersja desktopowa 0.19.0

Nowa rozmowa dziedziczy projekt bieżącej rozmowy, także gdy jest jeszcze szkicem. Komenda `/wyczysc` usuwa wiadomości z bazy. W widoku „Pamięć projektu” można zmienić nazwę i usunąć projekt. Szczegóły w `RELEASE_NOTES_0.19.0.md`.

## Wersja desktopowa 0.18.0

Usunięto niedziałające dyktowanie głosem z menu kompozytora. WebView2 nie ma wbudowanego rozpoznawania mowy. Szczegóły w `RELEASE_NOTES_0.18.0.md`.

## Wersja desktopowa 0.17.0

Sprawdzanie i instalacja aktualizacji korzystają z kanału wydań GitHub. Kanał Stabilny czyta najnowsze wydanie, a Wczesny dostęp wydanie z tagiem `early-access`. Przełączniki w widoku aktualizacji działają w tle: pobierają nowe wersje, instalują je po zakończeniu pracy agentów i honorują prośby zespołu z pliku `team-update-request`. Konfiguracja kanału i sekrety są opisane w `RELEASE_NOTES_0.17.0.md`.

## Aktualizacje i kanał wydań

Kanał Stabilny: `https://github.com/jamzyss/Vane-Code/releases/latest/download/latest.json`. Kanał Wczesny dostęp: `https://github.com/jamzyss/Vane-Code/releases/download/early-access/latest.json`. Aplikacja pobiera tylko pakiety podpisane kluczem publicznym z `src-tauri/tauri.conf.json`.

Aby opublikować kanał, dodaj w repozytorium GitHub sekret `TAURI_SIGNING_PRIVATE_KEY` z zawartością pliku `src-tauri/.updater-key/updater.key` oraz opcjonalnie `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`, gdy klucz ma hasło. Ustaw repozytorium jako publiczne, bo aktualizacje pobierają plik `latest.json` bez logowania. Workflow `.github/workflows/publish-update.yml` buduje i podpisuje pakiety po wypchnięciu taga `v<wersja>` (kanał Stabilny) albo po ręcznym uruchomieniu z kanałem `early` (wydanie wstępne z tagiem `early-access`).

Przełącznik „Zezwalaj członkom zespołu na aktualizacje” reaguje na plik `team-update-request` w katalogu `%APPDATA%\dev.smartrouter.desktop`. Skrypt `./scripts/request-team-update.ps1` zapisuje taką prośbę, a aplikacja instaluje aktualizację, gdy jest bezczynna.

## Wersja desktopowa 0.26.0

Dodano logowanie kontem Grok/SuperGrok przez oficjalny przepływ OpenCode. Po zalogowaniu odśwież wykrywanie i wybierz model OpenCode w selektorze. Klucz xAI API pozostaje osobną metodą. Ustawienia OpenCode udostępniają także logowania ChatGPT, Claude Code i Google AI Ultra.

## Wersja desktopowa 0.27.0

W trybie Code Vane Code uruchamia agenta OpenCode Build, który najpierw planuje, potem wykonuje zmiany w wybranym folderze i sprawdza wynik. /goal <zadanie> przełącza rozmowę na Code i uruchamia ten przebieg. Wymaga folderu projektu oraz modelu OpenCode. Tryb Chat pozostaje tylko do rozmowy i planowania.

## Wersja desktopowa 0.29.0

Długie zadania Code nie są już ucinane po stałych 180 sekundach. Agent Build może pracować do 30 minut bez zdarzeń OpenCode; zwykłe planowanie ma limit 5 minut bezczynności. Każde zdarzenie CLI odnawia limit. Szczegóły w `RELEASE_NOTES_0.29.0.md`.

## Wersja desktopowa 0.31.0

Odpowiedzi OpenCode zawierają rozwijany dziennik zakończonych działań narzędzi, z opisem, poleceniem lub ścieżką i skróconym wynikiem. Szczegóły są filtrowane pod kątem typowych sekretów. Szczegóły w `RELEASE_NOTES_0.31.0.md`.

## Wersja desktopowa 0.32.0

Composer obsługuje obrazy wklejane ze schowka i dodawane z plików, z podglądem oraz analizą przez adaptery vision. Ustawienia zawierają nowe logowania OpenCode i jawnie oznaczone aplikacje, które nie mają bezpośredniej integracji. Szczegóły w `RELEASE_NOTES_0.32.0.md`.


## Wersja desktopowa 0.33.0

Przeniesiono neutralny wygląd z prototypu HTML do żywego interfejsu React: pasek górny, rail nawigacji, panel sesji, główny czat i panel aktywności. Zachowano działające czaty, composer i lokalne dane. Szczegóły w RELEASE_NOTES_0.33.0.md.
