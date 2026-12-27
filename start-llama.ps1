param(
  [Parameter(Mandatory=$true)][string]$ModelPath,
  [int]$Ctx = 8192,
  [int]$Port = 8080,
  [string]$Ngl = 'auto',
  [string]$Bin = ''
)
# Start local llama-server for one saved local model (Vulkan). ASCII only:
# Windows PowerShell 5.1 reads BOM-less files as the system code page.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$logDir = Join-Path $root 'logs'
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
$candidates = @()
if ($Bin) { $candidates += $Bin }
if ($env:DSH_LLAMA_BIN) { $candidates += $env:DSH_LLAMA_BIN }
$binFile = Join-Path $root 'llama-bin.txt'
if (Test-Path -LiteralPath $binFile) {
  $first = Get-Content -LiteralPath $binFile -TotalCount 1 -ErrorAction SilentlyContinue
  if ($first -and $first.Trim()) { $candidates += $first.Trim() }
}
$cmd = Get-Command 'llama-server.exe' -ErrorAction SilentlyContinue
if ($cmd) { $candidates += $cmd.Source }
$candidates += (Join-Path $root 'bin\llama-server.exe')
$candidates += (Join-Path $root 'llama-server.exe')
$bin = $null
foreach ($c in $candidates) {
  if ($c -and (Test-Path -LiteralPath $c)) { $bin = $c; break }
}
if (-not $bin) {
  Write-Host '[start] llama-server.exe not found. Put it on PATH, in .\bin\, set DSH_LLAMA_BIN, or write its full path to llama-bin.txt.'
  exit 2
}
if (-not (Test-Path -LiteralPath $ModelPath)) { Write-Host ("[start] model not found: " + $ModelPath); exit 2 }
if ($Ctx -lt 512) { $Ctx = 512 }
if ($Port -lt 1 -or $Port -gt 65535) { Write-Host ("[start] invalid port: " + $Port); exit 2 }
$health = 'http://127.0.0.1:' + [string]$Port + '/health'
function Test-Health {
  try {
    $r = Invoke-WebRequest -Uri $health -UseBasicParsing -TimeoutSec 2
    return ($r.StatusCode -eq 200)
  } catch { return $false }
}
if (Test-Health) { Write-Host '[start] llama-server is already running (health 200).'; exit 0 }
$busy = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
if ($busy) { Write-Host ("[start] port " + $Port + " is occupied by another process. Free it first."); exit 3 }
$outLog = Join-Path $logDir 'llama-server.out.log'
$errLog = Join-Path $logDir 'llama-server.err.log'
# -ngl auto + --fit on lets llama.cpp choose how many layers actually fit (the old fixed -ngl 99
# tried to put a 17GB model plus its KV cache entirely in the shared iGPU memory -> OOM).
# Large contexts keep the q8_0 KV cache on CPU; smaller ones can leave KV (and flash attention) on GPU.
$llamaArgs = @('-m', $ModelPath, '-c', [string]$Ctx, '-ngl', [string]$Ngl, '-t', '8', '-tb', '8', '-b', '2048', '-ub', '512', '-lm', 'mmap', '--fit', 'on', '--jinja', '--host', '127.0.0.1', '--port', [string]$Port, '--no-warmup')
if ($Ctx -ge 65536) {
  $llamaArgs += @('-ctk', 'q8_0', '-ctv', 'q8_0', '--no-kv-offload')
} else {
  $llamaArgs += @('-fa', 'on')
}
$p = Start-Process -FilePath $bin -ArgumentList $llamaArgs -WindowStyle Hidden -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru
Set-Content -Path (Join-Path $logDir 'llama-server.pid') -Value $p.Id -Encoding ASCII
Write-Host ("[start] started pid " + $p.Id + " model " + $ModelPath + " ctx " + $Ctx + ", loading (about 12-30 s)...")
$deadline = (Get-Date).AddSeconds(150)
while ((Get-Date) -lt $deadline) {
  if ($p.HasExited) { Write-Host ("[start] llama-server exited early, code " + $p.ExitCode + ". See logs."); exit 4 }
  if (Test-Health) { Write-Host ("[start] ready: http://127.0.0.1:" + $Port + "/v1 (ctx " + $Ctx + ")."); exit 0 }
  Start-Sleep -Milliseconds 1500
}
Write-Host '[start] timed out waiting for health 200. Check logs.'
exit 5
