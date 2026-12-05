$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host '1) Verificando sintaxe JS...'
Get-ChildItem web/app.js, web/modules/*.js, web/timestudio/app.js, web/timestudio/modules/*.js, ../02_DESKTOP_TIMESTUDIO/main.js | ForEach-Object {
  node --check $_.FullName
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host '2) Verificando sintaxe PHP...'
Get-ChildItem web/*.php, web/lib/*.php, web/handlers/*.php | ForEach-Object {
  php -l $_.FullName | Out-Null
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host '3) Executando suites unitarias Node...'
Get-ChildItem tests/unit/*.test.mjs | ForEach-Object {
  node $_.FullName
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host '4) Executando caracterizacao em web/...'
$env:WEB_DIR = 'web'
node tests/characterization/run.mjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host '5) Espelhando codigo de web/ para hostinger_public_html/ (preservando dados/config)...'
robocopy web hostinger_public_html *.php *.js *.html *.css *.json /S /NJH /NJS /NDL /XF db_config.php *_data.json custom_areas.json dre_app.db *.sqlite *.db /XD storage backups __pycache__ .git
if ($LASTEXITCODE -ge 8) { exit $LASTEXITCODE }

Write-Host '6) Validando caracterizacao em hostinger_public_html/...'
$env:WEB_DIR = 'hostinger_public_html'
node tests/characterization/run.mjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host 'ALL_VERIFIED_AND_SYNCED'
