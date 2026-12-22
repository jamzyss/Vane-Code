param(
    [string] $OutputPath = (Join-Path (Split-Path $PSScriptRoot -Parent) 'src-tauri/resources/benchmarks/swe-bench.snapshot.json')
)

$ErrorActionPreference = 'Stop'
$url = 'https://raw.githubusercontent.com/SWE-bench/swe-bench.github.io/master/data/info_for_leaderboard.json'
$data = Invoke-RestMethod -Uri $url -TimeoutSec 60
$now = [DateTime]::UtcNow.ToString('o')
$entries = @()
foreach ($model in @('gpt-5', 'gpt-5-mini')) {
    $instances = $data.PSObject.Properties[$model].Value
    if ($null -eq $instances) { continue }
    $results = @($instances.PSObject.Properties | ForEach-Object { $_.Value } | Where-Object { $_.resolved -is [bool] })
    if ($results.Count -eq 0) { continue }
    $resolved = @($results | Where-Object { $_.resolved }).Count
    $entries += @{
        task_type = 'coding'
        provider_id = 'openai'
        model_id = $model
        score = $resolved / [double]$results.Count
        sample_count = $results.Count
        updated_at = $now
        source_url = $url
        source_label = 'SWE-bench leaderboard · wynik systemu z agentem'
    }
}
if ($entries.Count -eq 0) { throw 'Źródło nie zawiera oczekiwanych wyników.' }
$document = @{ schema_version = 1; updated_at = $now; source = 'SWE-bench'; entries = $entries }
New-Item -ItemType Directory -Force (Split-Path $OutputPath -Parent) | Out-Null
$document | ConvertTo-Json -Depth 10 | Set-Content -Encoding utf8 -LiteralPath $OutputPath
Write-Output "Zapisano zestaw do przeglądu: $OutputPath"
