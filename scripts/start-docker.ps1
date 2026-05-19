param(
  [switch]$Build
)

$ErrorActionPreference = 'Stop'

function Invoke-ComposeUp {
  param(
    [Parameter(Mandatory = $true)]
    [string]$ComposeFile,
    [Parameter(Mandatory = $true)]
    [string]$Label,
    [switch]$BuildImages
  )

  $composeArgs = @('compose', '-f', $ComposeFile, 'up', '-d')
  if ($BuildImages) {
    $composeArgs += '--build'
  }

  Write-Host "Starting $Label..." -ForegroundColor Cyan
  & docker @composeArgs

  if ($LASTEXITCODE -ne 0) {
    throw "Failed to start $Label."
  }
}

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
  throw "Docker CLI was not found. Please install Docker Desktop and make sure 'docker' is available in PATH."
}

$repoRoot = Split-Path -Parent $PSScriptRoot
$camundaCompose = Join-Path $repoRoot 'camunda-8-infra.yaml'
$lendingCompose = Join-Path $repoRoot 'lending-infra.yaml'

foreach ($file in @($camundaCompose, $lendingCompose)) {
  if (-not (Test-Path -LiteralPath $file)) {
    throw "Compose file not found: $file"
  }
}

Push-Location $repoRoot
try {
  Invoke-ComposeUp -ComposeFile $camundaCompose -Label 'Camunda infrastructure' -BuildImages:$Build
  Invoke-ComposeUp -ComposeFile $lendingCompose -Label 'Lending application stack' -BuildImages:$Build

  Write-Host ''
  Write-Host 'Docker stacks are up.' -ForegroundColor Green
  Write-Host 'Frontend: http://localhost:2213'
  Write-Host 'Backend:  http://localhost:2212'
  Write-Host 'Operate:  http://localhost:8081'
  Write-Host 'Tasklist: http://localhost:8082'
  Write-Host 'Keycloak: http://localhost:18080/auth'
  Write-Host 'Mailpit:  http://localhost:8075'
} finally {
  Pop-Location
}
