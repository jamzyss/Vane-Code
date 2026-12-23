# Vane Code 0.19.0

## Projekty i czat
- Nowa rozmowa dziedziczy projekt bieżącej rozmowy. Gdy bieżąca rozmowa jest jeszcze szkicem, aplikacja pamięta wybrany projekt i przypisuje go po zapisie nowej rozmowy w bazie.
- Dziedziczenie obejmuje też pracę zespołu ról i przypisanie projektu szkicowi w widoku „Pamięć projektu”.
- Komenda `/wyczysc` usuwa wiadomości, wyniki porównań i głosy porównań rozmowy z bazy SQLite, a potem czyści widok. Wcześniej czyściła tylko widok i wiadomości wracały po ponownym otwarciu.
- W widoku „Pamięć projektu” można zmienić nazwę wybranego projektu i usunąć projekt. Usunięcie projektu przywraca jego rozmowy do projektu domyślnego i usuwa notatki projektu.
- Dodano komendy Tauri `clear_chat_messages`, `rename_space` i `delete_space`.

## Weryfikacja
- `tsc -b`, `vite build`
- `cargo test --manifest-path src-tauri/Cargo.toml` (nowy test edycji i usuwania projektu oraz czyszczenia wiadomości)
- `cargo test --manifest-path tools/storage-check/Cargo.toml`
- `bun scripts/check-release-version.mjs 0.19.0`
- Nie sprawdzono nowych ekranów w oknie natywnym.
