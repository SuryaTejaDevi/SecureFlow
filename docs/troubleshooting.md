# Troubleshooting

## Application tests fail or `app.listen` is undefined

Tests import `app/src/app.js`, not the server bootstrap. Run commands from `app/`:

```powershell
npm ci
npm test
npm run lint
```

Run the production server with `npm start`. The default port is 3000; set `$env:PORT` if it is occupied.

## Docker or Compose is unavailable

Confirm Docker Engine is running, then run `docker version` and `docker compose version`. Create `.env` from `.env.example`, set a unique random password, then recheck the rendered configuration with `docker compose config --quiet`. Port 3000 (app), 9090 (Prometheus), and 3001 (Grafana) must be available.

Inspect service status and logs:

```powershell
docker compose ps
docker compose logs app
docker compose logs prometheus
docker compose logs grafana
```

The app health check is `/health`. The app container has a read-only root filesystem; do not add runtime writes outside `/tmp` without adjusting the container design.

## Prometheus has no app target

Check `http://localhost:9090/targets`, verify the app is healthy with `docker compose ps`, and confirm `monitoring/prometheus/prometheus.yml` uses the Compose service DNS name `app:3000` (not `localhost`). Allow at least one scrape interval.

## Grafana dashboard is missing

Check Grafana logs and confirm the read-only dashboard and provisioning mounts in Compose. The dashboard UID is `secure-pipeline`; the API endpoint is `http://localhost:3001/api/dashboards/uid/secure-pipeline`. Sign in with the admin credentials in `.env`; anonymous access is disabled. A changed admin password in `.env` does not overwrite the password already stored in the Grafana data volume.

If application panels have no samples, confirm the Prometheus target at `http://localhost:9090/targets` is `UP`, generate HTTP traffic, and wait for at least one 15-second scrape. The 5xx panel is empty until a real server-error response occurs. Container CPU and memory panels are not provisioned because no container exporter is configured.

## Terraform cannot reach Floci

Check that the existing `floci` container is running and healthy:

```powershell
docker ps --filter name=floci
curl.exe -i http://localhost:4566/
```

Terraform defaults to the local `http://localhost:4566` endpoint and dummy credentials. Run `terraform init` after provider-lock changes, then `terraform validate` and `terraform plan`. Do not replace these dummy credentials with real credentials or point this local configuration at AWS.

If the existing container is stopped, `docker start floci` starts that same container; do not create a replacement. Floci reported in-memory storage at startup, so stopping it may clear emulator resources. After it is healthy, review `terraform plan` and approve `terraform apply` only if recreating the demo bucket is intended.

## Security scan reports a finding

Review the artifact report from the failing job. The default scans exclude only the isolated demonstration fixtures; do not remove a finding with broad allowlists. Demonstration commands are expected to fail and should target only files under `security/fixtures/`.

## Clean up

`docker compose down` stops and removes this project's containers and network while retaining named monitoring data. Terraform manages only the resources in `infrastructure/terraform`; review `terraform plan -destroy` before removing the demo bucket.
