#!/usr/bin/env bash
set -euo pipefail
if [[ $# -ne 1 || ! -f "$1" ]]; then
  printf 'Użycie: bash install-linux.sh /ścieżka/VaneCode.AppImage\n' >&2
  exit 1
fi
printf 'Zainstalować Vane Code w katalogu użytkownika? [t/N] '
read -r answer
[[ "$answer" == "t" || "$answer" == "T" ]] || exit 0
app_dir="${XDG_DATA_HOME:-$HOME/.local/share}/smartrouter"
desktop_dir="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$app_dir" "$desktop_dir"
cp -- "$1" "$app_dir/VaneCode.AppImage"
chmod +x "$app_dir/VaneCode.AppImage"
escaped_path=$(printf '%s' "$app_dir/VaneCode.AppImage" | sed 's/\\/\\\\/g; s/"/\\"/g; s/`/\\`/g; s/\$/\\$/g; s/%/%%/g')
printf '[Desktop Entry]\nType=Application\nName=Vane Code\nExec="%s"\nTerminal=false\nCategories=Office;Utility;\n' "$escaped_path" > "$desktop_dir/dev.smartrouter.desktop"
printf 'Zainstalowano Vane Code dla bieżącego użytkownika.\n'
