param([string]$msg)
$output = ''
foreach ($line in $input) { if ($line -match '^\s*GazDelivery:(.+)$') { $output = $Matches[1].Trim() } }
if ($output) { Write-Host "BLOCKED: $output"; exit 1 }
exit 0
