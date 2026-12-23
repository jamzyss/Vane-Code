param()

$dir = Join-Path $env:APPDATA 'dev.smartrouter.desktop'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$file = Join-Path $dir 'team-update-request'
Set-Content -Path $file -Value (Get-Date -Format o) -Encoding utf8
Write-Host 'Zapisano prośbę o aktualizację. Vane Code zaktualizuje się, gdy będzie bezczynny i gdy w ustawieniach włączono opcję „Zezwalaj członkom zespołu na aktualizacje”.'
