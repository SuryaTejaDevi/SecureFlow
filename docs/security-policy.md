# Security policy

## Blocking gates

| Tool | Scope | Blocking threshold | Baseline handling |
| --- | --- | --- | --- |
| Gitleaks 8.30.1 | Repository source | Any secret finding | Isolated demo fixtures are excluded by `.gitleaks.toml`. |
| Semgrep 1.190.0 | JavaScript | `ERROR` findings from `security/policies/semgrep.yml` | `.semgrepignore` excludes demonstration fixtures. |
| npm audit | `app/package-lock.json` | High or critical advisories | Lower severities are reported but do not fail the audit command. |
| Checkov 3.4.18 | `infrastructure/terraform` | Any failed in-scope Terraform policy check | Scans only production Terraform; a short list of AWS-only controls beyond the local S3 demo is explicitly skipped. |
| Trivy 0.77.0 | Repository configuration and built image | High or critical findings | Filesystem scan skips the intentionally unsafe fixtures; image scan checks high/critical vulnerabilities. |

GitHub Actions uploads scan output and the CycloneDX SBOM as artifacts, including when a gate fails. Scanner versions are pinned in the workflow. The security workflow does not download GitHub credentials or use cloud credentials.

Checkov explicitly skips `CKV2_AWS_62` (event notifications), `CKV2_AWS_61` (lifecycle), `CKV_AWS_18` (access logging), `CKV_AWS_145` (KMS encryption), and `CKV_AWS_144` (cross-region replication). Trivy's `.trivyignore.yaml` narrowly records `AVD-AWS-0132` for customer-managed KMS. This demo uses SSE-S3 and does not create notification, logging, lifecycle, KMS, or replication resources. Although the Floci startup lists KMS as an enabled service, this project has not validated KMS-backed S3 behavior; it does not assume support. The remaining applicable checks are blocking. Reassess these scope decisions before expanding the infrastructure.

## Safe baseline

The baseline Terraform bucket blocks public access, enables server-side encryption, and enables versioning. The application uses Helmet, a 10 KiB JSON body limit, input validation, explicit 400/404/413 responses, and a non-root read-only container. Do not add blanket suppressions to make a failing scan pass; correct the issue or document a narrow, reviewed exception.

## Controlled demonstrations

Unsafe examples are isolated under `security/fixtures/`; they are not imported, built into the app image, or scanned in the normal baseline path. Each demonstration is expected to return a non-zero status:

1. **Secret detection:** scan `security/fixtures/demo-secret.txt` with Gitleaks using default rules (do not use the baseline allowlist config).
2. **Insecure JavaScript:** scan `security/fixtures/insecure-code.js` with `security/policies/semgrep.yml`; the `eval` and shell-command rules should report.
3. **Vulnerable dependency:** run `npm audit --prefix security/fixtures/vulnerable-dependency --audit-level=high`; the locked old Lodash version is a test-only dependency.
4. **Insecure container and Terraform:** run Trivy config against `security/fixtures/insecure-container.Dockerfile` and Checkov against `security/fixtures/insecure-terraform`; both should exit non-zero.

These are deliberately failing examples; they are not CI baseline commands. The synthetic AWS-shaped strings in the secret fixture are invalid placeholders, not usable credentials.

## Reports and remediation

CI reports are attached to the workflow run as `validation-reports` and `security-reports`. Review tool output, update the affected dependency or configuration, and rerun the blocking gate. SBOMs describe the built app image and are not proof that the image is vulnerability-free.
