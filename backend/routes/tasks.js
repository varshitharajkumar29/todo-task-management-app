/* =========================================================
   Tasks REST API Routes
   Endpoints:
     GET    /api/tasks              List & filter tasks + counts
     GET    /api/tasks/:id          Fetch a single task
     POST   /api/tasks              Create a new task
     PUT    /api/tasks/:id          Update an existing task
     PATCH  /api/tasks/:id/status   Toggle completion status
     DELETE /api/tasks/:id          Delete a task
   All queries use parameterised SQL (?) to prevent SQL injection.
   ========================================================= */

const express = require("express");
const { db } = require("../database");

const router = express.Router();

const ALLOWED_PRIORITIES = new Set(["Low", "Medium", "High"]);
const ALLOWED_STATUS_FILTERS = new Set(["all", "pending", "completed"]);

/**
 * Strip control characters and trim whitespace from user strings.
 */
function cleanText(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
}

/**
 * Parse and validate a positive integer route :id parameter.
 */
function parseTaskId(rawId) {
  if (!/^\d+$/.test(rawId)) return null;
  const id = Number(rawId);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/**
 * Validate YYYY-MM-DD date string strictly (rejects e.g. 2026-02-31).
 */
function isValidDateString(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

/**
 * Convert SQLite row (completed: 0/1) to clean API JSON shape.
 */
function formatTask(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    due_date: row.due_date,
    priority: row.priority,
    category: row.category,
    completed: Boolean(row.completed),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

/**
 * Validate fields for creating or updating a task.
 */
function validateTaskInput(body, { isUpdate = false } = {}) {
  const errors = [];
  const data = {};

  if (!isUpdate || body.title !== undefined) {
    const title = cleanText(body.title);
    if (!title) {
      errors.push("Task title is required.");
    } else if (title.length > 120) {
      errors.push("Task title must be 120 characters or fewer.");
    } else {
      data.title = title;
    }
  }

  if (!isUpdate || body.description !== undefined) {
    const description = cleanText(body.description ?? "");
    if (description.length > 1000) {
      errors.push("Task description must be 1000 characters or fewer.");
    } else {
      data.description = description;
    }
  }

  if (!isUpdate || body.due_date !== undefined) {
    const rawDate = body.due_date === null ? "" : cleanText(String(body.due_date ?? ""));
    if (!rawDate) {
      data.due_date = null;
    } else if (!isValidDateString(rawDate)) {
      errors.push("Due date must be a valid date in YYYY-MM-DD format.");
    } else {
      data.due_date = rawDate;
    }
  }

  if (!isUpdate || body.priority !== undefined) {
    const priority = cleanText(body.priority ?? "Medium");
    if (!ALLOWED_PRIORITIES.has(priority)) {
      errors.push("Priority must be Low, Medium, or High.");
    } else {
      data.priority = priority;
    }
  }

  if (!isUpdate || body.category !== undefined) {
    const category = cleanText(body.category ?? "") || "General";
    if (category.length > 50) {
      errors.push("Category must be 50 characters or fewer.");
    } else {
      data.category = category;
    }
  }

  if (body.completed !== undefined) {
    if (typeof body.completed === "boolean") {
      data.completed = body.completed ? 1 : 0;
    } else if (body.completed === 0 || body.completed === 1) {
      data.completed = body.completed;
    } else {
      errors.push("Completed must be a boolean value.");
    }
  } else if (!isUpdate) {
    data.completed = 0;
  }

  return { errors, data };
}

/**
 * Fetch aggregate task counts across the full table.
 */
function getTaskCounts() {
  const row = db
    .prepare(
      `SELECT
        COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN completed = 0 THEN 1 ELSE 0 END), 0) AS pending,
        COALESCE(SUM(CASE WHEN completed = 1 THEN 1 ELSE 0 END), 0) AS completed
       FROM tasks`
    )
    .get();

  return {
    total: Number(row.total),
    pending: Number(row.pending),
    completed: Number(row.completed)
  };
}

// GET /api/tasks?status=all|pending|completed&priority=all|Low|Medium|High&search=...
router.get("/", (req, res, next) => {
  try {
    const statusParam = cleanText(String(req.query.status || "all")).toLowerCase();
    const priorityParam = cleanText(String(req.query.priority || "all"));
    const searchParam = cleanText(String(req.query.search || ""));

    if (!ALLOWED_STATUS_FILTERS.has(statusParam)) {
      return res.status(400).json({ error: "Invalid status filter. Use all, pending, or completed." });
    }

    if (priorityParam !== "all" && !ALLOWED_PRIORITIES.has(priorityParam)) {
      return res.status(400).json({ error: "Invalid priority filter. Use all, Low, Medium, or High." });
    }

    const conditions = [];
    const params = [];

    if (statusParam === "pending") {
      conditions.push("completed = 0");
    } else if (statusParam === "completed") {
      conditions.push("completed = 1");
    }

    if (priorityParam !== "all") {
      conditions.push("priority = ?");
      params.push(priorityParam);
    }

    if (searchParam) {
      conditions.push("title LIKE ?");
      params.push(`%${searchParam}%`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const sql = `
      SELECT id, title, description, due_date, priority, category, completed, created_at, updated_at
      FROM tasks
      ${whereClause}
      ORDER BY
        completed ASC,
        CASE priority
          WHEN 'High' THEN 1
          WHEN 'Medium' THEN 2
          ELSE 3
        END ASC,
        CASE WHEN due_date IS NULL THEN 1 ELSE 0 END ASC,
        due_date ASC,
        created_at DESC
    `;

    const rows = db.prepare(sql).all(...params);
    const counts = getTaskCounts();

    return res.json({
      tasks: rows.map(formatTask),
      counts
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/tasks/:id
router.get("/:id", (req, res, next) => {
  try {
    const id = parseTaskId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid task ID." });
    }

    const row = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    if (!row) {
      return res.status(404).json({ error: "Task not found." });
    }

    return res.json({ task: formatTask(row) });
  } catch (err) {
    return next(err);
  }
});

// POST /api/tasks
router.post("/", (req, res, next) => {
  try {
    const { errors, data } = validateTaskInput(req.body || {}, { isUpdate: false });
    if (errors.length > 0) {
      return res.status(400).json({ error: errors[0], details: errors });
    }

    const result = db
      .prepare(
        `INSERT INTO tasks (title, description, due_date, priority, category, completed)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(data.title, data.description, data.due_date, data.priority, data.category, data.completed);

    const created = db.prepare("SELECT * FROM tasks WHERE id = ?").get(Number(result.lastInsertRowid));
    return res.status(201).json({
      message: "Task created successfully.",
      task: formatTask(created),
      counts: getTaskCounts()
    });
  } catch (err) {
    return next(err);
  }
});

// PUT /api/tasks/:id
router.put("/:id", (req, res, next) => {
  try {
    const id = parseTaskId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid task ID." });
    }

    const existing = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    if (!existing) {
      return res.status(404).json({ error: "Task not found." });
    }

    const { errors, data } = validateTaskInput(req.body || {}, { isUpdate: true });
    if (errors.length > 0) {
      return res.status(400).json({ error: errors[0], details: errors });
    }

    const merged = {
      title: data.title !== undefined ? data.title : existing.title,
      description: data.description !== undefined ? data.description : existing.description,
      due_date: data.due_date !== undefined ? data.due_date : existing.due_date,
      priority: data.priority !== undefined ? data.priority : existing.priority,
      category: data.category !== undefined ? data.category : existing.category,
      completed: data.completed !== undefined ? data.completed : existing.completed
    };

    db.prepare(
      `UPDATE tasks
       SET title = ?, description = ?, due_date = ?, priority = ?, category = ?, completed = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      merged.title,
      merged.description,
      merged.due_date,
      merged.priority,
      merged.category,
      merged.completed,
      id
    );

    const updated = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    return res.json({
      message: "Task updated successfully.",
      task: formatTask(updated),
      counts: getTaskCounts()
    });
  } catch (err) {
    return next(err);
  }
});

// PATCH /api/tasks/:id/status
router.patch("/:id/status", (req, res, next) => {
  try {
    const id = parseTaskId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid task ID." });
    }

    const existing = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    if (!existing) {
      return res.status(404).json({ error: "Task not found." });
    }

    if (typeof req.body?.completed !== "boolean") {
      return res.status(400).json({ error: "Field 'completed' must be a boolean." });
    }

    db.prepare(
      "UPDATE tasks SET completed = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(req.body.completed ? 1 : 0, id);

    const updated = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
    return res.json({
      message: req.body.completed ? "Task marked as completed." : "Task marked as pending.",
      task: formatTask(updated),
      counts: getTaskCounts()
    });
  } catch (err) {
    return next(err);
  }
});

// DELETE /api/tasks/:id
router.delete("/:id", (req, res, next) => {
  try {
    const id = parseTaskId(req.params.id);
    if (!id) {
      return res.status(400).json({ error: "Invalid task ID." });
    }

    const result = db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
    if (result.changes === 0) {
      return res.status(404).json({ error: "Task not found." });
    }

    return res.json({
      message: "Task deleted successfully.",
      deletedId: id,
      counts: getTaskCounts()
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
