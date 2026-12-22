param(
    [Parameter(Mandatory = $true)][string] $Baseline,
    [Parameter(Mandatory = $true)][string[]] $VoteFiles,
    [Parameter(Mandatory = $true)][string] $Output
)

$ErrorActionPreference = 'Stop'
$ranking = Get-Content -Raw -LiteralPath $Baseline | ConvertFrom-Json
if ($ranking.schema_version -ne 1 -or $null -eq $ranking.entries) { throw 'Nieprawidłowy ranking bazowy.' }
$tasks = @('coding', 'design', 'image', 'reasoning', 'research', 'writing', 'other')
$totals = @{}
foreach ($file in $VoteFiles) {
    $votes = @(Get-Content -Raw -LiteralPath $file | ConvertFrom-Json)
    foreach ($vote in $votes) {
        if ($vote.task_type -notin $tasks -or -not $vote.provider_id -or -not $vote.model_id -or
            $vote.comparisons -isnot [ValueType] -or $vote.wins -isnot [ValueType] -or
            $vote.comparisons -lt 1 -or $vote.wins -lt 0 -or $vote.wins -gt $vote.comparisons -or
            [math]::Floor([double]$vote.comparisons) -ne $vote.comparisons -or
            [math]::Floor([double]$vote.wins) -ne $vote.wins) { throw "Nieprawidłowe głosy w pliku $file." }
        $key = ConvertTo-Json -Compress -InputObject @($vote.task_type, $vote.provider_id, $vote.model_id)
        if (-not $totals.ContainsKey($key)) { $totals[$key] = @{ Count = 0L; Wins = 0L } }
        $totals[$key].Count += [long]$vote.comparisons
        $totals[$key].Wins += [long]$vote.wins
    }
}
$now = [DateTime]::UtcNow.ToString('o')
foreach ($entry in $ranking.entries) {
    $key = ConvertTo-Json -Compress -InputObject @($entry.task_type, $entry.provider_id, $entry.model_id)
    if ($totals.ContainsKey($key)) {
        $votes = $totals[$key]
        $entry.score = ([double]$entry.score * 4 + $votes.Wins) / (4 + $votes.Count)
        $entry.sample_count = [long]$entry.sample_count + $votes.Count
        $entry.updated_at = $now
        $totals.Remove($key)
    }
}
if ($totals.Count -gt 0) { Write-Warning 'Pominięto głosy modeli spoza rankingu bazowego.' }
$ranking.source = 'community-aggregate'
$ranking.updated_at = $now
$ranking | ConvertTo-Json -Depth 10 | Set-Content -Encoding utf8 -LiteralPath $Output
Write-Output "Zapisano ranking: $Output"
