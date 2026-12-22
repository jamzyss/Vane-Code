# Vane Code 0.14.0

## Interfejs przestrzeni roboczej
- Przeniesiono motyw i układ prototypu do React/Tailwind: fioletowe powierzchnie, cyjanowy akcent, DM Sans i Geist Mono, górny pasek, lista rozmów oraz panel aktywności.
- Ekran startowy korzysta z istniejących rozmów i lokalnych statystyk; nie dodano przykładowych rozmów, odpowiedzi ani statystyk prototypu do aplikacji natywnej.
- Dodano dolny dock z magnetycznym powiększaniem, animowane menu kompozytora, wybór modelu, przechylenie kart, iskry, szkice lokalne i skrót Alt+N.
- Dodano animacje szkieletu odpowiedzi, wyświetlanie cyfr, przejścia paneli, widoczny focus i ograniczenie ruchu dla `prefers-reduced-motion`.
- Changelog nie pokazuje fikcyjnych aktualizacji. Kanał aktualizacji pozostaje nie skonfigurowany.

## Weryfikacja
- `pnpm run build`
- `cargo check --manifest-path src-tauri/Cargo.toml --message-format=short`
- `node scripts/check-release-version.mjs 0.14.0`
- Podgląd React/Vite 1280×800: ekran startowy, lista rozmów, panel aktywności i dock.
- Kontrole w natywnym oknie Tauri nie zostały ponownie uruchomione w tej sesji.
