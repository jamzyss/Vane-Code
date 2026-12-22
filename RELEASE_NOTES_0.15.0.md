# Vane Code 0.15.0

## Interfejs zgodny z przepisem
- Przeniesiono do React cały przepis: tokeny kolorów, czcionki DM Sans (opsz) i Geist Mono z latin-ext, układ `.app` z górną belką 48px, listą czatów 292px, panelem aktywności 288px zwijanymi sprężyną oraz pływającym dockiem.
- Ikony interfejsu i glify awatarów pochodzą z jednego zestawu ścieżek SVG; ikona PNG jest użyta bez przerysowania w belce (28px), na starcie (72px) i jako favicon.
- Lista czatów ma kartę „Cel dnia” z pierścieniem, zakładki z przesuwaną kreską, zwijane foldery, wiersze z awatarem, podglądem, czasem, kropką nieprzeczytanych i wirującym pierścieniem pracującego agenta.
- Start ma nagłówek clamp(30px,4vw,48px), płomień z serią dni, kafle P W Ś C P S N, pole tekstowe z licznikiem znaków i szablony 6-kolumnowe z klockami miniatur.
- Czat pokazuje wiadomość użytkownika po prawej, krok agenta w karcie ze spinnerem i ptaszkiem, odpowiedź 15,5px/1,7 do 66ch oraz przyciski kopiuj i ponów.
- Dock ma magnetyczne powiększanie sąsiadów, dymki z opóźnieniem 0,25 s, kafel limitów z dwoma pierścieniami i profil z inicjałami.
- Profil i Aktualizacje mają nowe karty, statystyki 6-kolumnowe z wpadającymi cyframi, wykres 53×7 kratek, przełączniki 38×22 i rozwijane „Co nowego”.

## Animacje i zachowania
- Dodano zlewające się krople pod „+” z filtrem goo, menu modelu wyrastające z przycisku, iskry i rozgrzewanie pola, przechył kart z plamą światła, skeleton stron i odpowiedzi, unveil oraz fade słów z blur(3px).
- Dodano płynne przejście pola tekstowego między startem a dołem czatu (FLIP) i podświetlenie wybranego czatu jadące za wyborem.
- Prawy klik na czacie otwiera menu: Przypnij, Zmień nazwę, Pobierz .md, Usuń z „Cofnij” przez 6 s. Komendy: `/nowy`, `/wyczysc`, `/pauza`, `/aktywnosc`, `/panel`.
- Pierwsza wiadomość dnia zapala kafel dnia, sypie iskrami i pokazuje toast „Seria: N dni”. Zakończenie pracy w tle ustawia „●” w tytule okna i pokazuje toast.
- Ctrl+K szuka w tytułach i treści wiadomości oraz poleceniach; paleta ma okno 600px, 13vh od góry i wiersze co 30 ms.
- `prefers-reduced-motion: reduce` wyłącza animacje CSS, dock, iskry, przechył i morph.

## Weryfikacja
- `tsc -b` i `vite build`
- `bun scripts/check-release-version.mjs 0.15.0`
- Podgląd Vite 1366×768 w Chromium (Playwright): start, czat, gooey, menu modelu, dock, profil, aktualizacje, paleta, menu czatu, cofnięcie usunięcia, komendy, widok 820px.
- Brak błędów w konsoli. Kontrola w natywnym oknie Tauri nie została uruchomiona w tej sesji.
