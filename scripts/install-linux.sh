#!/usr/bin/env bash
set -euo pipefail
if [[ $# -ne 1 || ! -f "$1" ]]; then
  printf 'Użycie: bash install-linux.sh /ścieżka/SmartRouter.AppImage\n' >&2
  exit 1
fi
printf 'Zainstalować SmartRouter w katalogu użytkownika? [t/N] '
read -r answer
[[ "$answer" == "t" || "$answer" == "T" ]] || exit 0
app_dir="${XDG_DATA_HOME:-$HOME/.local/share}/smartrouter"
desktop_dir="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
mkdir -p "$app_dir" "$desktop_dir"
cp -- "$1" "$app_dir/SmartRouter.AppImage"
chmod +x "$app_dir/SmartRouter.AppImage"
escaped_path=$(printf '%s' "$app_dir/SmartRouter.AppImage" | sed 's/\\/\\\\/g; s/"/\\"/g; s/`/\\`/g; s/\$/\\$/g; s/%/%%/g')
printf '[Desktop Entry]\nType=Application\nName=SmartRouter\nExec="%s"\nTerminal=false\nCategories=Office;Utility;\n' "$escaped_path" > "$desktop_dir/dev.smartrouter.desktop"
printf 'Zainstalowano SmartRouter dla bieżącego użytkownika.\n'
