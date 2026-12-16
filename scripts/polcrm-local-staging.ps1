# POLCRM IA - local zero-cost homologation bootstrap (Windows PowerShell 5.1+)
# Clones the public fork with Git metadata, verifies Node.js 22.13+, installs locked dependencies,
# runs upstream quality gates, and starts an isolated localhost-only instance.
$ErrorActionPreference = 'Stop'
$repo = 'https://github.com/cristianoferreirasmx/GoHyperLevel.git'
$branch = 'feat/zero-cost-cloudflare-path'
$root = Join-Path $env:LOCALAPPDATA 'POLCRM-IA\homologacao'
$src = Join-Path $root 'source'
$data = Join-Path $root 'data'

Write-Host 'POLCRM IA - homologacao local sem custos' -ForegroundColor Cyan
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js nao encontrado. Instale Node.js 22.13 ou superior (LTS) e execute novamente.'
}
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
  throw 'npm.cmd nao encontrado. Reinstale Node.js LTS incluindo npm.'
}
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  throw 'Git nao encontrado. Instale Git for Windows e execute novamente.'
}
$gitCommand = (Get-Command git).Source
$gitRoot = Split-Path (Split-Path $gitCommand -Parent) -Parent
foreach ($candidate in @((Join-Path $gitRoot 'bin'),(Join-Path $gitRoot 'usr\bin'))) {
  if (Test-Path (Join-Path $candidate 'bash.exe')) { $env:PATH = "$candidate;$env:PATH" }
}
if (-not (Get-Command bash -ErrorAction SilentlyContinue)) {
  throw 'Git Bash nao encontrado. Reinstale Git for Windows incluindo Git Bash e execute novamente.'
}
$nodeVersion = (node -p "process.versions.node").Trim()
$major = [int]($nodeVersion.Split('.')[0])
$minor = [int]($nodeVersion.Split('.')[1])
if (($major -lt 22) -or (($major -eq 22) -and ($minor -lt 13))) {
  throw "Versao Node.js $nodeVersion. Necessario Node.js 22.13 ou superior."
}
if (Test-Path $src) { Remove-Item $src -Recurse -Force }
New-Item -ItemType Directory -Force -Path $root,$data | Out-Null
Write-Host 'Clonando o codigo publico do fork com historico Git...'
& git clone --depth 1 --single-branch --branch $branch $repo $src
if ($LASTEXITCODE -ne 0) { throw "git clone terminou com codigo $LASTEXITCODE." }
& git -C $src rev-parse --is-inside-work-tree | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'O codigo foi baixado, mas o historico Git nao esta disponivel.' }
Push-Location $src
try {
function Invoke-NpmCommand {
  param([Parameter(Mandatory=$true)][string]$Arguments)
  $stdout = Join-Path $env:TEMP ("polcrm-npm-out-" + [guid]::NewGuid().ToString('N') + ".txt")
  $stderr = Join-Path $env:TEMP ("polcrm-npm-err-" + [guid]::NewGuid().ToString('N') + ".txt")
  try {
    $process = Start-Process -FilePath $env:ComSpec -ArgumentList @('/d','/c',"npm.cmd $Arguments") -WorkingDirectory $src -Wait -PassThru -NoNewWindow -RedirectStandardOutput $stdout -RedirectStandardError $stderr
    if (Test-Path $stdout) { Get-Content $stdout | ForEach-Object { Write-Host $_ } }
    if (Test-Path $stderr) { Get-Content $stderr | ForEach-Object { Write-Host $_ -ForegroundColor DarkYellow } }
    if ($process.ExitCode -ne 0) { throw "npm $Arguments terminou com codigo $($process.ExitCode)." }
  }
  finally {
    Remove-Item $stdout,$stderr -Force -ErrorAction SilentlyContinue
  }
}

  # Force npm lifecycle scripts to use cmd.exe, never the blocked npm.ps1 PowerShell shim.
  $env:npm_config_script_shell = "$env:SystemRoot\System32\cmd.exe"
  Write-Host 'Instalando dependencias travadas pelo package-lock.json...'
  Invoke-NpmCommand -Arguments 'ci'

  $checks = @('typecheck','test','build','licenses','oss:check','i18n:check')
  foreach ($check in $checks) {
    Write-Host "Executando npm run $check ..."
    Invoke-NpmCommand -Arguments "run $check"
  }

  $adminEmail = Read-Host 'E-mail do administrador local (nao sera enviado a nenhum servico)'
  if ([string]::IsNullOrWhiteSpace($adminEmail)) { throw 'E-mail obrigatorio para criar o administrador local.' }
  $secure = Read-Host 'Crie uma senha local (minimo 12 caracteres)' -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { $adminPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
  if ($adminPassword.Length -lt 12) { throw 'Use uma senha com pelo menos 12 caracteres.' }

  $env:PGHL_DATA_DIR = $data
  $env:PGHL_BASE_URL = 'http://127.0.0.1:4700'
  $env:PGHL_HOST = '127.0.0.1'
  $env:PGHL_PORT = '4700'
  $env:PORT = '4700'
  $env:PGHL_ADMIN_EMAIL = $adminEmail
  $env:PGHL_ADMIN_PASSWORD = $adminPassword
  $env:PGHL_ADMIN_NAME = 'Administrador POLCRM IA'
  $env:PGHL_COMPANY_NAME = 'POLCRM IA - Homologacao'
  $env:PGHL_TIMEZONE = 'America/Sao_Paulo'
  $env:PGHL_BACKUPS = '1'
  $env:PGHL_BACKUP_KEEP = '14'
  $adminPassword = $null

  Write-Host 'Iniciando servidor local em http://127.0.0.1:4700' -ForegroundColor Green
  Write-Host 'Apenas este computador pode acessar. Feche com Ctrl+C.' -ForegroundColor Yellow
  $server = Start-Process -FilePath $env:ComSpec -ArgumentList @('/d','/c','npm.cmd start') -WorkingDirectory $src -Wait -PassThru -NoNewWindow
  if ($server.ExitCode -ne 0) { throw "Servidor terminou com codigo $($server.ExitCode)." }
}
finally {
  Remove-Item Env:PGHL_ADMIN_PASSWORD -ErrorAction SilentlyContinue
  Pop-Location
}
