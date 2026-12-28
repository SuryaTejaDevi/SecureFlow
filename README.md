# Secure CI/CD Pipeline

A local-first DevSecOps demonstration with a hardened Express API, Docker Compose, Terraform-managed S3-compatible infrastructure on Floci, CI security gates, and Prometheus/Grafana monitoring. The GitHub workflow validates and builds the project; it does not deploy to AWS or publish images.

## Architecture

```mermaid
flowchart LR
    Dev[Developer] -->|pull request / push to main| GH[GitHub Actions]
    GH --> Tests[Tests, lint, npm audit]
    GH --> Scans[Gitleaks, Semgrep, Trivy, Checkov]
    GH --> Image[Docker build and SBOM]
    Dev --> Compose[Docker Compose]
    Compose --> API[Express API]
    Prom[Prometheus] -->|scrape /metrics| API
    Graf[Grafana dashboard] --> Prom
    TF[Terraform] -->|AWS provider, local endpoint| Floci[Existing Floci container]
    Floci --> Bucket[Local S3 bucket]
```

See [docs/architecture.md](docs/architecture.md) for the application and workflow diagrams.

## Technology

- Node.js 26, Express 5, Helmet, `@prometheus-io/client`, Node's built-in test runner, ESLint
- Docker multi-stage image and Compose
- Terraform 1.17 with AWS provider 6.75.0; local Floci S3 endpoint only
- Gitleaks, Semgrep, npm audit, Trivy, Checkov, and Trivy CycloneDX SBOM
- Prometheus and Grafana with provisioned dashboard
- GitHub Actions with least-privilege read-only permissions and commit-pinned actions

## Repository layout

```text
app/src/                   Express app, server entry point, and HTTP tests
app/Dockerfile             Multi-stage, non-root production image
infrastructure/terraform/  Floci S3 bucket and security controls
security/policies/         Semgrep policy
security/fixtures/         Isolated scanner demonstrations (intentionally unsafe)
monitoring/                Prometheus scrape config and Grafana provisioning
scripts/deploy.ps1         Local Compose deploy; optional Floci provisioning
.github/workflows/ci.yml   Test, scan, build, and main-branch deployment smoke test
docker-compose.yml         App, Prometheus, and Grafana
docs/                      Architecture, security policy, and troubleshooting
```

## Prerequisites

- Windows 11 with PowerShell, Node.js 26, npm, Docker Engine and Compose, Terraform 1.17, and AWS CLI
- The existing Floci container reachable at `http://localhost:4566` for the optional infrastructure step
- GitHub is not required for local use. No cloud account or cloud credentials are used.

## Application

From the workspace root:

```powershell
Set-Location .\app
npm ci
npm test
npm run test:coverage
npm run lint
npm start
```

The app listens on port 3000 by default. Routes:

| Route | Behavior |
| --- | --- |
| `GET /` | Service status |
| `GET /health` | Health check |
| `GET /api/status` | Version and environment |
| `POST /api/validate` | Validates a JSON `name` (maximum 50 trimmed characters) |
| `GET /metrics` | Prometheus runtime and HTTP request metrics |

JSON bodies are limited to 10 KiB. Helmet supplies security headers; invalid JSON, oversized bodies, invalid input, and unknown routes receive explicit 4xx responses.

## Docker and local monitoring

From the workspace root:

```powershell
Copy-Item .env.example .env
# Set GRAFANA_ADMIN_PASSWORD in .env to a unique random password.
docker compose config --quiet
docker compose up -d --build
Invoke-RestMethod http://localhost:3000/health
```

The application container runs as the built-in non-root `node` user, has a read-only root filesystem, drops Linux capabilities, updates Alpine packages, omits the unused npm CLI from the runtime image, and has a Docker health check. Published ports are bound to loopback. Monitoring endpoints:

- Application: [http://localhost:3000](http://localhost:3000)
- Application health: [http://localhost:3000/health](http://localhost:3000/health)
- Application metrics: [http://localhost:3000/metrics](http://localhost:3000/metrics)
- Prometheus: [http://localhost:9090](http://localhost:9090), targets at [http://localhost:9090/targets](http://localhost:9090/targets)
- Grafana: [http://localhost:3001](http://localhost:3001), dashboard **Secure Pipeline - Application Monitoring**

Sign in to Grafana with the admin username and password in the ignored local `.env` file. Anonymous access is disabled. Never commit `.env`; `.env.example` contains only a placeholder. Compose requires both `GRAFANA_ADMIN_USER` and `GRAFANA_ADMIN_PASSWORD` and will fail configuration validation if either is missing. On an existing Grafana data volume, changing `.env` does not automatically change the stored Grafana password; change it in Grafana or reset it with the Grafana CLI.

The app exports `http_requests_total` with bounded method, Express route-template, and status labels; `http_request_duration_seconds` histogram data; and Node.js process CPU, resident memory, and start-time metrics. `/metrics` scrapes are excluded from normal HTTP request counters and latency observations. Prometheus scrapes `app:3000/metrics` every 15 seconds using Compose DNS. Request rate, average latency, and p95 latency are calculated from the real counter and histogram series in PromQL.

The provisioned dashboard has 10 live panels:

1. Total HTTP requests
2. HTTP requests per second
3. Average response time
4. p95 response time
5. HTTP 2xx responses per second
6. HTTP 4xx errors per second
7. HTTP 5xx errors per second
8. Application uptime
9. Node.js process resident memory
10. Node.js process CPU usage

Container CPU and memory panels are not included: this Compose setup has no container-metrics exporter, and adding one here would require additional host-level access. The dashboard does not display fabricated container metrics.

Generate real application traffic and verify the scrape target:

```powershell
1..20 | ForEach-Object { Invoke-RestMethod http://localhost:3000/health | Out-Null }
Invoke-RestMethod http://localhost:3000/api/status | Out-Null
Invoke-RestMethod http://localhost:9090/api/v1/targets?state=active
```

In Prometheus, query `sum(http_requests_total)` to see the request counter and `rate(http_requests_total[5m])` to see request rate. In Grafana, open the provisioned dashboard and allow at least one 15-second scrape interval for new samples. The 5xx panel remains empty until the application actually serves a 5xx response; no synthetic zero or test metric is substituted.

Stop and restart the stack while retaining Prometheus and Grafana data:

```powershell
docker compose down
docker compose up -d
```

Named volumes persist unless explicitly removed with `docker compose down --volumes`. The app, Prometheus, and Grafana bind only to `127.0.0.1`; Floci remains separate on port 4566.

## Terraform and Floci

The Terraform provider is explicitly pointed to the existing local Floci endpoint. The configuration provisions an S3 bucket with public access blocked, AES-256 server-side encryption, and versioning enabled. It does not create or manage Floci itself.

```powershell
Set-Location .\infrastructure\terraform
terraform init
terraform fmt -check -recursive
terraform validate
terraform plan
terraform apply
```

The defaults use dummy `test` credentials for local Floci only. To verify the bucket with AWS CLI:

```powershell
$env:AWS_ACCESS_KEY_ID = "test"
$env:AWS_SECRET_ACCESS_KEY = "test"
aws s3api list-buckets --endpoint-url http://localhost:4566 --region us-east-1
```

This is local emulation, not an AWS deployment. Do not point the dummy-credential configuration at AWS. For cleanup of this demo bucket only, run `terraform destroy` from the Terraform directory and review the plan before confirming.

## CI/CD and deployment

`.github/workflows/ci.yml` configures tests, ESLint, a high/critical dependency gate, Terraform format/init/validate, Gitleaks, Semgrep, Checkov, Trivy filesystem and image scans, and CycloneDX SBOM generation. Reports are configured for upload as workflow artifacts. On pushes to `main`, a Compose deployment smoke test starts the app, checks `/health`, and stops the container. Third-party actions are pinned to commit SHAs. Remote workflow execution is not claimed unless verified in the target GitHub repository.

Deploy to the current machine using:

```powershell
.\scripts\deploy.ps1
```

This builds and starts the app with Compose. To also apply the local Floci Terraform configuration:

```powershell
.\scripts\deploy.ps1 -ProvisionInfrastructure
```

Infrastructure provisioning and app deployment are separate operations; use `-ProvisionInfrastructure` only when Floci should be changed. Roll back the app with `docker compose down`. Terraform-managed infrastructure is independent and can be removed with the reviewed `terraform destroy` plan.

## Security policy and demonstrations

Blocking thresholds: any detected secret, Semgrep `ERROR`, npm audit `HIGH`/`CRITICAL`, Trivy `HIGH`/`CRITICAL`, and Checkov failed Terraform checks. The deliberately unsafe files under `security/fixtures/` are excluded from baseline scans. They are isolated test data, not part of the production app or image.

See [docs/security-policy.md](docs/security-policy.md) for the gate logic and commands to demonstrate each finding. Do not copy fixture credentials into real services.

## Screenshots

- **Grafana dashboard:** _Screenshot placeholder — capture the running dashboard and add it here._
- **Prometheus target status:** _Screenshot placeholder — capture the application target in the UP state and add it here._
- **GitHub Actions:** _Screenshot placeholder — add a screenshot after a remote workflow run has been verified._

## Known limitations

- Floci and local Docker behavior may differ from AWS and a production container platform.
- The project intentionally provisions only a local S3 bucket and its supported security settings.
- The GitHub workflow validates; it does not access the user's Floci, deploy to public cloud, push an image, or use GitHub secrets.
- Container-level CPU and memory metrics are unavailable because no exporter is deployed.
- Kubernetes and Helm are not implemented.
- Scanner results and SBOMs are CI artifacts; local scanner execution requires Docker access and image pulls.

## Future improvements

- Add a real deployment target with explicit credentials, OIDC, environment approval, and rollback policy.
- Add integration tests for infrastructure consumers and alert rules for Prometheus.
- Store signed image provenance and publish an SBOM alongside a registry image.
- Add managed secret storage and authenticated monitoring for a shared deployment.