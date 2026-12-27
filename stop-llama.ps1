# Stop the local llama-server started by start-llama.ps1 (or anything llama-server listening on 8080).
$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$pidFile = Join-Path $root 'logs\llama-server.pid'
$stopped = $false
if (Test-Path $pidFile) {
  $procId = (Get-Content $pidFile | Select-Object -First 1)
  if ($procId) {
    $proc = Get-Process -Id ([int]$procId) -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -like 'llama-server*') {
      Stop-Process -Id $proc.Id -Force
      Write-Host ("[stop] stopped pid " + $proc.Id)
      $stopped = $true
    }
  }
}
if (-not $stopped) {
  $conns = Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    $proc = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
    if ($proc -and $proc.ProcessName -like 'llama-server*') {
      Stop-Process -Id $proc.Id -Force
      Write-Host ("[stop] stopped pid " + $proc.Id)
      $stopped = $true
    }
  }
}
if (-not $stopped) { Write-Host '[stop] no llama-server on port 8080.' }
