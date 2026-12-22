param([Parameter(Mandatory = $true)][string]$Version)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if ($Version -notmatch '^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$') {
    throw 'Podaj poprawny numer wersji, np. 0.1.0.'
}
$package = Get-Content -Raw -LiteralPath (Join-Path $root 'package.json') | ConvertFrom-Json
$tauri = Get-Content -Raw -LiteralPath (Join-Path $root 'src-tauri/tauri.conf.json') | ConvertFrom-Json
$cargo = Get-Content -Raw -LiteralPath (Join-Path $root 'src-tauri/Cargo.toml')
$packageSection = [regex]::Match($cargo, '(?ms)^\[package\]\s*(.*?)(?=^\[|\z)')
$cargoVersion = [regex]::Match($packageSection.Groups[1].Value, '(?m)^version\s*=\s*"([^"]+)"').Groups[1].Value
$versions = @{ 'package.json' = $package.version; 'tauri.conf.json' = $tauri.version; 'Cargo.toml' = $cargoVersion }
foreach ($file in $versions.Keys) {
    if ($versions[$file] -ne $Version) { throw "Wersja w $file nie zgadza się z $Version." }
}
Write-Output "Wersje wydania zgodne: $Version"
