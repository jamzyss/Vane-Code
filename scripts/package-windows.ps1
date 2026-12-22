param(
    [string]$Version = "0.2.0",
    [string]$Makensis = "makensis",
    [ValidateSet("x86_64-pc-windows-msvc", "aarch64-pc-windows-msvc")]
    [string]$Target = "x86_64-pc-windows-msvc",
    [switch]$TargetDirectory
)
$ErrorActionPreference = "Stop"
& (Join-Path $PSScriptRoot 'check-release-version.ps1') -Version $Version
$projectRoot = Split-Path -Parent $PSScriptRoot
$releaseDir = Join-Path $projectRoot "src-tauri/target"
if ($TargetDirectory) { $releaseDir = Join-Path $releaseDir $Target }
$releaseDir = Join-Path $releaseDir "release"
$appExe = Join-Path $releaseDir "smartrouter.exe"
$outputDir = Join-Path $projectRoot "artifacts"
if (!(Test-Path -LiteralPath $appExe -PathType Leaf)) { throw "Brak pliku aplikacji: $appExe" }
if ((Get-Item -LiteralPath $appExe).Length -eq 0) { throw "Plik aplikacji jest pusty." }
New-Item -ItemType Directory -Force -Path $outputDir | Out-Null
$setup = Join-Path $outputDir "SmartRouter_${Version}_${Target}-setup.exe"
& $Makensis "/DAPP_EXE=$appExe" "/DOUT_FILE=$setup" "/DVERSION=$Version" (Join-Path $projectRoot "installer/SmartRouter.nsi")
if ($LASTEXITCODE -ne 0) { throw "Nie udało się utworzyć instalatora." }
if (!(Test-Path -LiteralPath $setup -PathType Leaf) -or (Get-Item -LiteralPath $setup).Length -eq 0) {
    throw "Nie znaleziono gotowego instalatora."
}
$portable = Join-Path $outputDir "SmartRouter_${Version}_${Target}-portable.zip"
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$stream = [System.IO.File]::Open($portable, [System.IO.FileMode]::Create)
try {
    $archive = [System.IO.Compression.ZipArchive]::new($stream, [System.IO.Compression.ZipArchiveMode]::Create, $true)
    try {
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $appExe, "SmartRouter.exe") | Out-Null
    } finally { $archive.Dispose() }
} finally { $stream.Dispose() }
Write-Output "Gotowe pakiety Windows w $outputDir"
