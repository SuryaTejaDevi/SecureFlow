param(
    [switch]$ProvisionInfrastructure
)

$ErrorActionPreference = "Stop"
$repositoryRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$terraformDirectory = Join-Path $repositoryRoot "infrastructure\terraform"

if ($ProvisionInfrastructure) {
    Push-Location $terraformDirectory
    try {
        terraform init -input=false
        if ($LASTEXITCODE -ne 0) {
            throw "Terraform initialization failed."
        }

        terraform apply
        if ($LASTEXITCODE -ne 0) {
            throw "Terraform apply failed."
        }
    }
    finally {
        Pop-Location
    }
}

Push-Location $repositoryRoot
try {
    docker compose up -d --build app
    if ($LASTEXITCODE -ne 0) {
        throw "Docker Compose deployment failed."
    }

    Write-Output "Application deployment started. Check health at http://localhost:3000/health"
}
finally {
    Pop-Location
}
