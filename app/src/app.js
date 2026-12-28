const express = require("express");
const helmet = require("helmet");
const client = require("@prometheus-io/client");

const app = express();
client.collectDefaultMetrics();

const requestCounter = new client.Counter({
    name: "http_requests_total",
    help: "Total HTTP requests",
    labelNames: ["method", "route", "status"]
});
const requestDuration = new client.Histogram({
    name: "http_request_duration_seconds",
    help: "HTTP request duration in seconds",
    labelNames: ["method", "route"],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5]
});

app.use(helmet());
app.use((req, res, next) => {
    if (req.path === "/metrics") {
        return next();
    }

    const startedAt = process.hrtime.bigint();

    res.on("finish", () => {
        const route = req.route ? `${req.baseUrl}${req.route.path}` : "unmatched";
        const duration = Number(process.hrtime.bigint() - startedAt) / 1e9;

        requestCounter.inc({
            method: req.method,
            route,
            status: res.statusCode
        });
        requestDuration.observe({ method: req.method, route }, duration);
    });

    next();
});
app.use(express.json({ limit: "10kb" }));

app.get("/", (req, res) => {
    res.status(200).json({
        message: "Secure API Service",
        status: "running"
    });
});

app.get("/health", (req, res) => {
    res.status(200).json({
        status: "healthy",
        service: "secure-api-service"
    });
});

app.get("/api/status", (req, res) => {
    res.status(200).json({
        application: "Secure API Service",
        environment: process.env.NODE_ENV || "development",
        version: "1.0.0"
    });
});

app.get("/metrics", async (_req, res) => {
    res.set("Content-Type", client.register.contentType);
    res.end(await client.register.metrics());
});

app.post("/api/validate", (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";

    if (name.length === 0) {
        return res.status(400).json({
            error: "A valid name is required"
        });
    }

    if (name.length > 50) {
        return res.status(400).json({
            error: "Name must not exceed 50 characters"
        });
    }

    return res.status(200).json({
        message: "Validation successful",
        name
    });
});

app.use((req, res) => {
    res.status(404).json({
        error: "Route not found"
    });
});

app.use((error, req, res, _next) => {
    if (error.type === "entity.too.large") {
        return res.status(413).json({
            error: "Request body must not exceed 10kb"
        });
    }

    if (error.type === "entity.parse.failed") {
        return res.status(400).json({
            error: "Request body must contain valid JSON"
        });
    }

    console.error("Unhandled application error", error);
    return res.status(500).json({
        error: "Internal server error"
    });
});

module.exports = app;
