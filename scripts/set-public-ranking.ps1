param(
    [Parameter(Mandatory = $true)]
    [string] $RankingFile
)

$ErrorActionPreference = 'Stop'
$data = Get-Content -Raw -LiteralPath $RankingFile | ConvertFrom-Json
$tasks = @('coding', 'design', 'image', 'reasoning', 'research', 'writing', 'other')
if ($data.schema_version -ne 1 -or $null -eq $data.entries -or -not $data.updated_at -or -not $data.source) {
    throw 'Nieprawidłowy dokument rankingu.'
}
foreach ($entry in $data.entries) {
    if ($entry.task_type -notin $tasks -or -not $entry.model_id -or -not $entry.provider_id -or
        $null -eq $entry.score -or $entry.score -lt 0 -or $entry.score -gt 1) {
        throw 'Nieprawidłowy wpis rankingu.'
    }
}
$destination = Join-Path (Split-Path $PSScriptRoot -Parent) 'public/ranking-data.json'
New-Item -ItemType Directory -Force (Split-Path $destination -Parent) | Out-Null
$data | ConvertTo-Json -Depth 10 | Set-Content -Encoding utf8 -LiteralPath $destination
Write-Output "Zaktualizowano lokalne dane strony rankingu: $destination"
