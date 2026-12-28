# Architecture

## Runtime and infrastructure

```mermaid
flowchart TB
    Client[HTTP client] --> API[Express 5 app]
    API --> Health[Health and status routes]
    API --> Validate[Validated JSON endpoint]
    API --> Metrics[Prometheus metrics endpoint]
    Prometheus[Prometheus] -->|15-second scrape over Compose DNS| Metrics
    Grafana[Grafana dashboard] -->|provisioned PromQL datasource| Prometheus
    Terraform[Terraform AWS provider] -->|http://localhost:4566| Floci[Existing Floci S3 API]
    Floci --> S3[Artifact bucket: private, encrypted, versioned]
```

Compose publishes the application, Prometheus, and Grafana only on loopback. Prometheus TSDB data and Grafana data use named volumes; Grafana's datasource and dashboard are provisioned from read-only files. Grafana anonymous access is disabled and its admin account is configured with environment variables from the ignored `.env` file.

`src/app.js` exports the Express instance without opening a socket. `src/server.js` is the production entry point. The built image uses Node 26 Alpine, installs production dependencies in a separate stage, upgrades Alpine packages, removes the unused npm CLI from the runtime layer, and runs as the non-root `node` account. Compose additionally uses a read-only root filesystem, dropped capabilities, and loopback-only published ports.

The Terraform configuration manages an S3 bucket and three bucket-level controls: public-access blocking, server-side AES-256 encryption, and versioning. The provider sends S3 calls to the existing Floci endpoint with dummy local credentials. No Floci container or AWS infrastructure is created by this repository.

## CI workflow

```mermaid
flowchart LR
    Event[Pull request or push to main] --> Validate[Tests, lint, npm audit, Terraform validate]
    Event --> Security[Gitleaks, Semgrep, Checkov, Trivy]
    Security --> Image[Build image and scan]
    Image --> SBOM[Generate CycloneDX SBOM]
    Validate --> Artifacts[Upload reports]
    SBOM --> Artifacts
    Validate --> Smoke[Main-only Compose deployment smoke test]
    Security --> Smoke
```

The workflow has read-only repository permissions. No cloud credentials, registry push, or remote deployment is configured. The `main` job exercises a temporary Compose app on the GitHub-hosted runner and tears it down.

## Request metrics

The app exposes `http_requests_total` with method, normalized route, and status labels, plus `http_request_duration_seconds` as a histogram. Runtime metrics are collected by `@prometheus-io/client`. Route labels use the Express route template or `unmatched`; raw paths are not used as labels, avoiding user-controlled high cardinality. The `/metrics` scrape endpoint is excluded from HTTP request counters and latency observations. PromQL derives request rates and latency quantiles from these actual counters and histogram buckets.

The dashboard visualizes total requests, request rate, average and p95 latency, separate 2xx/4xx/5xx rates, process uptime, Node.js resident memory, and Node.js CPU usage. Container CPU and memory are not reported because this project does not deploy a container exporter.
