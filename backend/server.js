const express = require("express");
const sqlite3 = require("sqlite3").verbose();
const cors = require("cors");

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

// Database setup
const db = new sqlite3.Database("./database.db", (err) => {
  if (err) { console.error("DB open error:", err.message); process.exit(1); }
  console.log("Connected to SQLite database");
});

db.serialize(() => {
  db.run(`
    CREATE TABLE IF NOT EXISTS tasks (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      title      TEXT    NOT NULL,
      done       INTEGER DEFAULT 0,
      priority   TEXT    DEFAULT 'medium',
      category   TEXT    DEFAULT 'general',
      due_date   TEXT    DEFAULT NULL,
      created_at TEXT    DEFAULT (datetime('now','localtime')),
      updated_at TEXT    DEFAULT (datetime('now','localtime'))
    )
  `);

  // Safe migrations — add missing columns to existing databases
  const migrations = [
    "ALTER TABLE tasks ADD COLUMN priority   TEXT DEFAULT 'medium'",
    "ALTER TABLE tasks ADD COLUMN category   TEXT DEFAULT 'general'",
    "ALTER TABLE tasks ADD COLUMN due_date   TEXT DEFAULT NULL",
    "ALTER TABLE tasks ADD COLUMN updated_at TEXT DEFAULT NULL",
  ];

  migrations.forEach((sql) => {
    db.run(sql, () => {});
  });
});

// Helpers
const VALID_PRIORITIES = ["low", "medium", "high"];
const VALID_CATEGORIES = ["general", "work", "personal", "shopping", "health"];

// GET /tasks/stats  (MUST be before /tasks/:id)
app.get("/tasks/stats", (req, res) => {
  const now = new Date().toISOString();
  db.get(
    `SELECT
       COUNT(*)                                                          AS total,
       SUM(CASE WHEN done = 1 THEN 1 ELSE 0 END)                        AS completed,
       SUM(CASE WHEN done = 0 THEN 1 ELSE 0 END)                        AS pending,
       SUM(CASE WHEN done = 0
                 AND due_date IS NOT NULL
                 AND due_date != ''
                 AND due_date < ?  THEN 1 ELSE 0 END)                   AS overdue
     FROM tasks`,
    [now],
    (err, row) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({
        total:     row.total     || 0,
        completed: row.completed || 0,
        pending:   row.pending   || 0,
        overdue:   row.overdue   || 0,
      });
    }
  );
});

// GET /tasks
app.get("/tasks", (req, res) => {
  const { filter, category, priority, search } = req.query;

  let sql = "SELECT * FROM tasks WHERE 1=1";
  const params = [];

  if (filter === "pending")   { sql += " AND done = 0"; }
  if (filter === "completed") { sql += " AND done = 1"; }

  if (category && category !== "all") {
    sql += " AND category = ?";
    params.push(category);
  }

  if (priority && priority !== "all") {
    sql += " AND priority = ?";
    params.push(priority);
  }

  if (search && search.trim()) {
    sql += " AND LOWER(title) LIKE ?";
    params.push(`%${search.trim().toLowerCase()}%`);
  }

  sql += `
    ORDER BY
      CASE done WHEN 1 THEN 1 ELSE 0 END ASC,
      CASE priority WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 ELSE 4 END ASC,
      id DESC
  `;

  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// POST /tasks
app.post("/tasks", (req, res) => {
  const { title, priority = "medium", category = "general", due_date = null } = req.body;

  if (!title || !title.trim()) {
    return res.status(400).json({ error: "Title is required" });
  }
  if (!VALID_PRIORITIES.includes(priority)) {
    return res.status(400).json({ error: `Invalid priority. Must be one of: ${VALID_PRIORITIES.join(", ")}` });
  }
  if (!VALID_CATEGORIES.includes(category)) {
    return res.status(400).json({ error: `Invalid category. Must be one of: ${VALID_CATEGORIES.join(", ")}` });
  }

  db.run(
    `INSERT INTO tasks (title, done, priority, category, due_date)
     VALUES (?, 0, ?, ?, ?)`,
    [title.trim(), priority, category, due_date || null],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      db.get("SELECT * FROM tasks WHERE id = ?", [this.lastID], (err2, row) => {
        if (err2) return res.status(500).json({ error: err2.message });
        res.status(201).json(row);
      });
    }
  );
});

// PUT /tasks/:id — always use explicit `done` when provided
app.put("/tasks/:id", (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid task ID" });

  const { title, priority, category, due_date, done } = req.body;

  db.get("SELECT * FROM tasks WHERE id = ?", [id], (err, task) => {
    if (err)   return res.status(500).json({ error: err.message });
    if (!task) return res.status(404).json({ error: "Task not found" });

    const updatedTitle    = title    !== undefined ? title.trim()       : task.title;
    const updatedPriority = priority !== undefined ? priority           : task.priority;
    const updatedCategory = category !== undefined ? category           : task.category;
    const updatedDueDate  = due_date !== undefined ? (due_date || null) : task.due_date;
    // When `done` is explicitly provided as a number/boolean, use it; otherwise toggle
    const updatedDone     = done !== undefined && done !== null
      ? (Number(done) === 1 ? 1 : 0)
      : (task.done === 1 ? 0 : 1);

    if (!updatedTitle) return res.status(400).json({ error: "Title cannot be empty" });

    db.run(
      `UPDATE tasks
       SET title = ?, priority = ?, category = ?, due_date = ?, done = ?,
           updated_at = datetime('now','localtime')
       WHERE id = ?`,
      [updatedTitle, updatedPriority, updatedCategory, updatedDueDate, updatedDone, id],
      function (err2) {
        if (err2) return res.status(500).json({ error: err2.message });
        db.get("SELECT * FROM tasks WHERE id = ?", [id], (err3, updated) => {
          if (err3) return res.status(500).json({ error: err3.message });
          res.json(updated);
        });
      }
    );
  });
});

// DELETE /tasks/completed  (clear all done tasks)
app.delete("/tasks/completed", (req, res) => {
  db.run("DELETE FROM tasks WHERE done = 1", function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ message: `${this.changes} completed task(s) cleared`, count: this.changes });
  });
});

// DELETE /tasks/:id
app.delete("/tasks/:id", (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid task ID" });

  db.run("DELETE FROM tasks WHERE id = ?", [id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) return res.status(404).json({ error: "Task not found" });
    res.json({ message: "Task deleted" });
  });
});

// Start
app.listen(PORT, () => {
  console.log(`API ready at http://localhost:${PORT}`);
});
