$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$manifest = Join-Path $root 'tools/router-check/Cargo.toml'
& cargo test --manifest-path $manifest --lib
exit $LASTEXITCODE
