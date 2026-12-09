# POLCRM IA - local zero-cost homologation bootstrap (Windows PowerShell 5.1+)
# Downloads the public fork, verifies Node.js 22.13+, installs locked dependencies,
# runs upstream quality gates, and starts an isolated localhost-only instance.
$ErrorActionPreference = 'Stop'
$repo = 'https://github.com/cristianoferreirasmx/GoHyperLevel/archive/refs/heads/feat/zero-cost-cloudflare-path.zip'
$root = Join-Path $env:LOCALAPPDATA 'POLCRM-IA\homologacao'
$src = Join-Path $root 'source'
$data = Join-Path $root 'data'
$zip = Join-Path $root 'source.zip'

Write-Host 'POLCRM IA - homologacao local sem custos' -ForegroundColor Cyan
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js nao encontrado. Instale Node.js 22.13 ou superior (LTS) e execute novamente.'
}
if (-not (Get-Command npm.cmd -ErrorAction SilentlyContinue)) {
  throw 'npm.cmd nao encontrado. Reinstale Node.js LTS incluindo npm.'
}
$nodeVersion = (node -p "process.versions.node").Trim()
$major = [int]($nodeVersion.Split('.')[0])
$minor = [int]($nodeVersion.Split('.')[1])
if (($major -lt 22) -or (($major -eq 22) -and ($minor -lt 13))) {
  throw "Versao Node.js $nodeVersion. Necessario Node.js 22.13 ou superior."
}
if (Test-Path $src) { Remove-Item $src -Recurse -Force }
Get-ChildItem $root -Directory -Filter 'GoHyperLevel-*' -ErrorAction SilentlyContinue | Remove-Item -Recurse -Force
New-Item -ItemType Directory -Force -Path $root,$data | Out-Null
Write-Host 'Baixando o codigo publico do fork...'
Invoke-WebRequest -Uri $repo -OutFile $zip
Expand-Archive -Path $zip -DestinationPath $root -Force
$archiveFolder = Get-ChildItem $root -Directory | Where-Object { $_.Name -like 'GoHyperLevel-*' } | Select-Object -First 1
if (-not $archiveFolder) { throw 'Nao foi possivel localizar o codigo extraido.' }
Move-Item $archiveFolder.FullName $src
Remove-Item $zip -Force
Push-Location $src
try {
  # Force npm lifecycle scripts to use cmd.exe, never the blocked npm.ps1 PowerShell shim.
  $env:npm_config_script_shell = "$env:SystemRoot\System32\cmd.exe"
  $env:npm_config_script_shell = $env:npm_config_script_shell.Replace('\\','\')
  Write-Host 'Instalando dependencias travadas pelo package-lock.json...'
  & npm.cmd ci
  if ($LASTEXITCODE -ne 0) { throw 'npm ci falhou.' }

  $checks = @('typecheck','test','build','licenses','oss:check','i18n:check')
  foreach ($check in $checks) {
    Write-Host "Executando npm run $check ..."
    & npm.cmd run $check
    if ($LASTEXITCODE -ne 0) { throw "Falha em npm run $check. Consulte a saida acima." }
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
  & npm.cmd start
}
finally {
  Remove-Item Env:PGHL_ADMIN_PASSWORD -ErrorAction SilentlyContinue
  Pop-Location
}
