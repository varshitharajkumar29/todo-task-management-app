/* =========================================================
   Express Server (TaskFlow — To-Do & Task Management App)
   Serves both the REST API (/api/tasks) and the frontend
   static files on a single port.
   ========================================================= */

require("dotenv").config();

const path = require("node:path");
const express = require("express");
const cors = require("cors");

// Initialize database and schema on startup
const { db } = require("./database");

const taskRoutes = require("./routes/tasks");

const app = express();
const PORT = Number(process.env.PORT) || 3001;

// Required behind reverse proxies (e.g., Render, Railway)
app.set("trust proxy", 1);

// Basic security headers
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});

// Configure CORS (defaults to same-origin / configured origins)
const allowedOrigins = (process.env.CORS_ORIGIN || `http://localhost:${PORT}`)
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    }
  })
);

// Parse JSON request bodies with a sensible size limit
app.use(express.json({ limit: "100kb" }));

// Health check endpoint (verifies database connectivity)
app.get("/api/health", (req, res) => {
  try {
    db.prepare("SELECT 1 AS ok").get();
    res.json({ status: "ok", database: "connected", service: "taskflow-api" });
  } catch (err) {
    console.error("[Health Check Error]", err.message);
    res.status(503).json({ status: "error", database: "disconnected" });
  }
});

// Mount REST API routes
app.use("/api/tasks", taskRoutes);

// Handle unknown /api routes cleanly
app.use("/api/*", (req, res) => {
  res.status(404).json({ error: "API endpoint not found." });
});

// Serve frontend static files
const frontendDir = path.join(__dirname, "..", "frontend");
app.use(express.static(frontendDir));

app.get("*", (req, res) => {
  res.sendFile(path.join(frontendDir, "index.html"));
});

// Centralized error handler (avoids leaking internal stack traces)
app.use((err, req, res, _next) => {
  if (err && err.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Invalid JSON payload." });
  }
  console.error("[Server Error]", err.message);
  return res.status(500).json({ error: "An internal server error occurred." });
});

const server = app.listen(PORT, () => {
  console.log(`TaskFlow server running at http://localhost:${PORT}`);
});

// Graceful shutdown so SQLite flushes WAL cleanly
function shutdown(signal) {
  console.log(`${signal} received. Closing server and database...`);
  server.close(() => {
    try {
      db.close();
    } catch {
      // ignore close errors during shutdown
    }
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
