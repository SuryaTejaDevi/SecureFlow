
const test = require("node:test");
const assert = require("node:assert/strict");
const app = require("./app");

const server = app.listen(0, "127.0.0.1");

test.after(() => {
    server.close();
});

async function request(path, options = {}) {
    const address = server.address();
    return fetch(`http://127.0.0.1:${address.port}${path}`, options);
}

test("GET / should return application status", async () => {
    const response = await request("/");
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.status, "running");
});

test("GET /health should return healthy", async () => {
    const response = await request("/health");
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.status, "healthy");
});

test("responses include security headers", async () => {
    const response = await request("/health");

    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("x-frame-options"), "SAMEORIGIN");
});

test("GET /api/status should return application information", async () => {
    const response = await request("/api/status");
    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.version, "1.0.0");
});

test("GET /metrics should expose request counters and latency", async () => {
    const response = await request("/metrics");
    const data = await response.text();

    assert.equal(response.status, 200);
    assert.match(response.headers.get("content-type"), /text\/plain/);
    assert.match(data, /http_requests_total/);
    assert.match(data, /http_request_duration_seconds/);
    assert.match(data, /process_cpu_seconds_total/);
    assert.match(data, /process_resident_memory_bytes/);
    assert.match(data, /process_start_time_seconds/);
});

test("HTTP metrics record real requests and exclude /metrics scrapes", async () => {
    await request("/health");

    const response = await request("/metrics");
    const data = await response.text();

    assert.match(data, /http_requests_total\{method="GET",route="\/health",status="200"\}/);
    assert.match(data, /http_request_duration_seconds_count\{method="GET",route="\/health"\}/);
    assert.doesNotMatch(data, /route="\/metrics"/);
});

test("POST /api/validate should accept valid input", async () => {
    const response = await request("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "DevSecOps" })
    });

    const data = await response.json();

    assert.equal(response.status, 200);
    assert.equal(data.name, "DevSecOps");
});

test("POST /api/validate should reject empty input", async () => {
    const response = await request("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "" })
    });

    assert.equal(response.status, 400);
});

test("POST /api/validate should reject non-string names", async () => {
    const response = await request("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: 42 })
    });

    assert.equal(response.status, 400);
});

test("POST /api/validate should reject names longer than 50 characters", async () => {
    const response = await request("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "x".repeat(51) })
    });

    assert.equal(response.status, 400);
});

test("POST /api/validate should reject request bodies over 10kb", async () => {
    const response = await request("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "x".repeat(11 * 1024) })
    });
    const data = await response.json();

    assert.equal(response.status, 413);
    assert.match(data.error, /10kb/);
});

test("POST /api/validate should reject malformed JSON", async () => {
    const response = await request("/api/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{invalid"
    });

    assert.equal(response.status, 400);
});

test("unknown routes should return 404", async () => {
    const response = await request("/unknown");

    assert.equal(response.status, 404);
});
