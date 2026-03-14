import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import {
  Plus, Trash2, CheckCircle2, Circle, ClipboardList, Loader2,
  Search, X, Pencil, Check, ChevronUp,
  Flame, Minus, ArrowDown, Tag, Clock,
  Rocket, Briefcase, User, ShoppingCart, Heart,
  AlertTriangle, SlidersHorizontal, Sparkles,
  CheckCheck,
} from "lucide-react";
import "./index.css";

const API = "http://localhost:3000";

// Constants

const PRIORITIES = [
  { value: "high",   label: "High",   icon: Flame,    cls: "priority-high" },
  { value: "medium", label: "Medium", icon: Minus,    cls: "priority-medium" },
  { value: "low",    label: "Low",    icon: ArrowDown, cls: "priority-low" },
];

const CATEGORIES = [
  { value: "general",  label: "General",  icon: Tag },
  { value: "work",     label: "Work",     icon: Briefcase },
  { value: "personal", label: "Personal", icon: User },
  { value: "shopping", label: "Shopping", icon: ShoppingCart },
  { value: "health",   label: "Health",   icon: Heart },
];

const getPriority = (v) => PRIORITIES.find((p) => p.value === v) ?? PRIORITIES[1];
const getCategory = (v) => CATEGORIES.find((c) => c.value === v) ?? CATEGORIES[0];

// Due-date helpers

function getDueStatus(due_date) {
  if (!due_date) return null;
  const due = new Date(due_date);
  if (isNaN(due)) return null;
  const now = new Date();
  const diffMs = due - now;
  const diffMins = diffMs / 60000;

  if (diffMs < 0) {
    const absMins = Math.abs(diffMins);
    if (absMins < 60) return { label: `${Math.round(absMins)}m overdue`, overdue: true };
    const absHrs = absMins / 60;
    if (absHrs < 24) return { label: `${Math.round(absHrs)}h overdue`, overdue: true };
    return { label: `${Math.round(absHrs / 24)}d overdue`, overdue: true };
  }

  if (diffMins < 60) return { label: `${Math.round(diffMins)}m left`, urgent: true };
  const hrs = diffMins / 60;
  if (hrs < 4) return { label: `${Math.round(hrs)}h left`, urgent: true };

  const sameDay =
    due.getFullYear() === now.getFullYear() &&
    due.getMonth() === now.getMonth() &&
    due.getDate() === now.getDate();
  if (sameDay) return { label: due.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }), today: true };

  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow =
    due.getFullYear() === tomorrow.getFullYear() &&
    due.getMonth() === tomorrow.getMonth() &&
    due.getDate() === tomorrow.getDate();
  if (isTomorrow) return { label: "Tomorrow", soon: true };

  return {
    label: due.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: due.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    }),
  };
}

function formatCreatedAt(str) {
  if (!str) return "";
  const d = new Date(str);
  if (isNaN(d)) return str;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

function nowDatetimeLocal() {
  const d = new Date();
  d.setSeconds(0, 0);
  return d.toISOString().slice(0, 16);
}

// Toast

function useToast() {
  const [toasts, setToasts] = useState([]);
  const toast = useCallback((message, type = "success") => {
    const id = Date.now() + Math.random();
    setToasts((p) => [...p, { id, message, type }]);
    setTimeout(() => setToasts((p) => p.filter((t) => t.id !== id)), 3200);
  }, []);
  return { toasts, toast };
}

function ToastContainer({ toasts }) {
  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.type}`}>
          {t.type === "success" ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
          <span>{t.message}</span>
        </div>
      ))}
    </div>
  );
}

// Stats bar — computed from ALL tasks in memory

function StatsBar({ allTasks }) {
  const stats = useMemo(() => {
    const now = new Date();
    let total = allTasks.length;
    let completed = 0, pending = 0, overdue = 0;
    for (const t of allTasks) {
      if (t.done === 1) { completed++; }
      else {
        pending++;
        if (t.due_date) {
          const due = new Date(t.due_date);
          if (!isNaN(due) && due < now) overdue++;
        }
      }
    }
    return { total, completed, pending, overdue };
  }, [allTasks]);

  const pct = stats.total > 0 ? Math.round((stats.completed / stats.total) * 100) : 0;

  return (
    <div className="stats-bar">
      <div className="stats-numbers">
        <div className="stat-chip">
          <ClipboardList size={11} className="stat-icon" />
          <span className="stat-num">{stats.total}</span>
          <span className="stat-lbl">Total</span>
        </div>
        <div className="stat-chip stat-done">
          <CheckCheck size={11} className="stat-icon" />
          <span className="stat-num">{stats.completed}</span>
          <span className="stat-lbl">Done</span>
        </div>
        <div className="stat-chip stat-pending">
          <Circle size={11} className="stat-icon" />
          <span className="stat-num">{stats.pending}</span>
          <span className="stat-lbl">Pending</span>
        </div>
        {stats.overdue > 0 && (
          <div className="stat-chip stat-overdue">
            <AlertTriangle size={11} className="stat-icon" />
            <span className="stat-num">{stats.overdue}</span>
            <span className="stat-lbl">Overdue</span>
          </div>
        )}
      </div>
      <div className="progress-wrap">
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <span className="progress-pct">{pct}%</span>
      </div>
    </div>
  );
}

// Pickers

function PriorityPicker({ value, onChange, small }) {
  return (
    <div className={`pill-row${small ? " small" : ""}`}>
      {PRIORITIES.map(({ value: v, label, icon: Icon, cls }) => (
        <button key={v} type="button"
          className={`pill${value === v ? ` pill-active ${cls}` : ""}`}
          onClick={() => onChange(v)}>
          <Icon size={small ? 11 : 13} /> {label}
        </button>
      ))}
    </div>
  );
}

function CategoryPicker({ value, onChange, small }) {
  return (
    <div className={`pill-row${small ? " small" : ""}`}>
      {CATEGORIES.map(({ value: v, label, icon: Icon }) => (
        <button key={v} type="button"
          className={`pill${value === v ? " pill-active pill-cat" : ""}`}
          onClick={() => onChange(v)}>
          <Icon size={small ? 11 : 13} /> {label}
        </button>
      ))}
    </div>
  );
}

// Add Task Form

function AddTaskForm({ onAdd, busy }) {
  const [title,    setTitle]    = useState("");
  const [priority, setPriority] = useState("medium");
  const [category, setCategory] = useState("general");
  const [dueDate,  setDueDate]  = useState("");
  const [expanded, setExpanded] = useState(false);
  const inputRef = useRef();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim()) { inputRef.current?.focus(); return; }
    const ok = await onAdd({ title: title.trim(), priority, category, due_date: dueDate || null });
    if (ok) {
      setTitle(""); setDueDate(""); setPriority("medium"); setCategory("general");
      inputRef.current?.focus();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="add-form">
      <div className="add-form-row">
        <div className="input-wrap">
          <Sparkles size={15} className="input-icon" />
          <input
            ref={inputRef} id="task-input" type="text"
            placeholder="What needs to be done?"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onFocus={() => setExpanded(true)}
            autoComplete="off"
          />
          {title && (
            <button type="button" className="input-clear"
              onClick={() => { setTitle(""); inputRef.current?.focus(); }}>
              <X size={13} />
            </button>
          )}
        </div>
        <button type="submit" className="btn-add" disabled={busy}>
          {busy ? <Loader2 size={17} className="spin" /> : <Plus size={17} />}
          <span>Add</span>
        </button>
      </div>

      {expanded && (
        <div className="add-form-options">
          <div className="option-group">
            <label>Priority</label>
            <PriorityPicker value={priority} onChange={setPriority} />
          </div>
          <div className="option-group">
            <label>Category</label>
            <CategoryPicker value={category} onChange={setCategory} />
          </div>
          <div className="option-group">
            <label>Due Date &amp; Time</label>
            <div className="datetime-row">
              <div className="date-wrap">
                <Clock size={13} className="date-icon" />
                <input type="datetime-local" className="date-input"
                  value={dueDate} min={nowDatetimeLocal()}
                  onChange={(e) => setDueDate(e.target.value)} />
              </div>
              {dueDate && (
                <button type="button" className="btn-chip-sm" onClick={() => setDueDate("")}>
                  <X size={11} /> Clear
                </button>
              )}
            </div>
          </div>
          <button type="button" className="btn-collapse" onClick={() => setExpanded(false)}>
            <ChevronUp size={13} /> Collapse
          </button>
        </div>
      )}
    </form>
  );
}

// Inline Edit

function InlineEdit({ task, onSave, onCancel }) {
  const [title,    setTitle]    = useState(task.title);
  const [priority, setPriority] = useState(task.priority || "medium");
  const [category, setCategory] = useState(task.category || "general");
  const [dueDate,  setDueDate]  = useState(task.due_date || "");
  const ref = useRef();

  useEffect(() => { ref.current?.focus(); ref.current?.select(); }, []);

  const save = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    onSave({ title: title.trim(), priority, category, due_date: dueDate || null });
  };

  return (
    <form className="inline-edit" onSubmit={save} onClick={(e) => e.stopPropagation()}>
      <input ref={ref} className="inline-input" value={title}
        onChange={(e) => setTitle(e.target.value)} placeholder="Task title..." />
      <div className="inline-meta-row">
        <PriorityPicker value={priority} onChange={setPriority} small />
        <div className="date-wrap small">
          <Clock size={11} className="date-icon" />
          <input type="datetime-local" className="date-input" value={dueDate}
            onChange={(e) => setDueDate(e.target.value)} />
        </div>
      </div>
      <div className="inline-meta-row">
        <CategoryPicker value={category} onChange={setCategory} small />
      </div>
      <div className="inline-actions">
        <button type="submit" className="btn-icon-sm btn-confirm" title="Save"><Check size={13} /></button>
        <button type="button" className="btn-icon-sm btn-cancel-sm" onClick={onCancel} title="Cancel"><X size={13} /></button>
      </div>
    </form>
  );
}

// Task Item

function TaskItem({ task, onToggle, onDelete, onEdit }) {
  const [editing,   setEditing]   = useState(false);
  const [removing,  setRemoving]  = useState(false);
  const [toggling,  setToggling]  = useState(false);

  const pr  = getPriority(task.priority);
  const cat = getCategory(task.category);
  const due = getDueStatus(task.due_date);

  const isOverdue = task.done !== 1 && due?.overdue;
  const isUrgent  = task.done !== 1 && due?.urgent;

  const handleDelete = () => {
    setRemoving(true);
    setTimeout(() => onDelete(task.id), 220);
  };

  const handleToggle = () => {
    if (toggling) return;
    setToggling(true);
    onToggle(task.id);
    setTimeout(() => setToggling(false), 600);
  };

  const handleSave = (updates) => {
    onEdit(task.id, { ...updates, done: task.done });
    setEditing(false);
  };

  const itemClass = [
    "task-item",
    task.done === 1 ? "done"    : "",
    isOverdue       ? "overdue" : "",
    isUrgent        ? "urgent"  : "",
    removing        ? "removing": "",
    toggling        ? "toggling": "",
    !task.done && !isOverdue ? pr.cls : "",
  ].filter(Boolean).join(" ");

  const PrIcon  = pr.icon;
  const CatIcon = cat.icon;

  return (
    <li className={itemClass}>
      <div className="task-left">
        {/* Toggle button */}
        <button
          className={`btn-toggle${task.done === 1 ? " checked" : ""}${toggling ? " toggling" : ""}`}
          onClick={handleToggle}
          title={task.done === 1 ? "Mark as pending" : "Mark as complete"}
          disabled={toggling}
        >
          {task.done === 1
            ? <CheckCircle2 size={22} />
            : <Circle size={22} />}
        </button>

        <div className="task-body">
          {editing ? (
            <InlineEdit task={task} onSave={handleSave} onCancel={() => setEditing(false)} />
          ) : (
            <>
              <span className="task-title"
                onDoubleClick={() => { if (task.done !== 1) setEditing(true); }}
                title={task.done !== 1 ? "Double-click to edit" : undefined}>
                {task.title}
              </span>
              <div className="task-meta">
                <span className={`badge badge-priority ${pr.cls}`}><PrIcon size={10} /> {pr.label}</span>
                <span className="badge badge-cat"><CatIcon size={10} /> {cat.label}</span>
                {due && (
                  <span className={[
                    "badge badge-due",
                    due.overdue ? "due-overdue" : "",
                    due.urgent  ? "due-urgent"  : "",
                    due.today   ? "due-today"   : "",
                    due.soon    ? "due-soon"    : "",
                  ].filter(Boolean).join(" ")}>
                    <Clock size={10} /> {due.label}
                  </span>
                )}
                <span className="task-created">{formatCreatedAt(task.created_at)}</span>
              </div>
            </>
          )}
        </div>
      </div>

      {!editing && (
        <div className="task-actions">
          {task.done !== 1 && (
            <button className="btn-icon btn-edit" onClick={() => setEditing(true)} title="Edit task">
              <Pencil size={14} />
            </button>
          )}
          <button className="btn-icon btn-delete" onClick={handleDelete} title="Delete task">
            <Trash2 size={14} />
          </button>
        </div>
      )}
    </li>
  );
}

// Filters Panel

function FiltersPanel({ filter, setFilter, prFilter, setPrFilter, catFilter, setCatFilter, onReset, hasActive }) {
  return (
    <div className="filters-panel">
      <div className="filter-group">
        <span className="filter-label">Status</span>
        <div className="filter-pills">
          {[
            { value: "all",       label: "All" },
            { value: "pending",   label: "Pending" },
            { value: "completed", label: "Completed" },
          ].map(({ value, label }) => (
            <button key={value}
              className={`pill${filter === value ? " pill-active pill-status" : ""}`}
              onClick={() => setFilter(value)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="filter-group">
        <span className="filter-label">Priority</span>
        <div className="filter-pills">
          <button className={`pill${prFilter === "all" ? " pill-active pill-status" : ""}`} onClick={() => setPrFilter("all")}>All</button>
          {PRIORITIES.map(({ value, label, icon: Icon, cls }) => (
            <button key={value} className={`pill${prFilter === value ? ` pill-active ${cls}` : ""}`} onClick={() => setPrFilter(value)}>
              <Icon size={12} /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="filter-group">
        <span className="filter-label">Category</span>
        <div className="filter-pills">
          <button className={`pill${catFilter === "all" ? " pill-active pill-status" : ""}`} onClick={() => setCatFilter("all")}>All</button>
          {CATEGORIES.map(({ value, label, icon: Icon }) => (
            <button key={value} className={`pill${catFilter === value ? " pill-active pill-cat" : ""}`} onClick={() => setCatFilter(value)}>
              <Icon size={12} /> {label}
            </button>
          ))}
        </div>
      </div>

      {hasActive && (
        <button className="btn-reset" onClick={onReset}><X size={12} /> Reset all filters</button>
      )}
    </div>
  );
}

// Main App

export default function App() {
  const [allTasks, setAllTasks] = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [adding,   setAdding]   = useState(false);

  const [filter,    setFilter]    = useState("all");
  const [prFilter,  setPrFilter]  = useState("all");
  const [catFilter, setCatFilter] = useState("all");
  const [search,    setSearch]    = useState("");
  const [showFilters, setShowFilters] = useState(false);

  const { toasts, toast } = useToast();
  const searchRef   = useRef();
  const searchTimer = useRef(null);

  // Fetch tasks from the server

  const loadTasks = useCallback(async ({ f, pr, cat, q } = {}) => {
    try {
      const params = new URLSearchParams({
        filter:   f   ?? "all",
        priority: pr  ?? "all",
        category: cat ?? "all",
        search:   q   ?? "",
      });
      const r = await fetch(`${API}/tasks?${params}`);
      if (!r.ok) throw new Error();
      const d = await r.json();
      setAllTasks(Array.isArray(d) ? d : []);
    } catch {
      toast("Failed to load tasks", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // Initial load
  useEffect(() => {
    loadTasks({ f: "all", pr: "all", cat: "all", q: "" });
  }, []); // eslint-disable-line

  // Reload when filter pills change
  useEffect(() => {
    setLoading(true);
    loadTasks({ f: filter, pr: prFilter, cat: catFilter, q: search });
  }, [filter, prFilter, catFilter]); // eslint-disable-line

  // Debounced search
  useEffect(() => {
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      loadTasks({ f: filter, pr: prFilter, cat: catFilter, q: search });
    }, 280);
    return () => clearTimeout(searchTimer.current);
  }, [search]); // eslint-disable-line

  // Client-side filtering for instant feel

  const visibleTasks = useMemo(() => {
    let list = allTasks;

    if (filter === "pending")   list = list.filter((t) => t.done === 0);
    if (filter === "completed") list = list.filter((t) => t.done === 1);

    if (prFilter !== "all")  list = list.filter((t) => t.priority === prFilter);
    if (catFilter !== "all") list = list.filter((t) => t.category === catFilter);

    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((t) => t.title.toLowerCase().includes(q));
    }

    return list;
  }, [allTasks, filter, prFilter, catFilter, search]);

  // Optimistic TOGGLE — sends explicit done value so server never misinterprets falsy 0

  const handleToggle = useCallback((id) => {
    const task = allTasks.find((t) => t.id === id);
    if (!task) return;
    const newDone = task.done === 1 ? 0 : 1;

    // 1. Apply to UI immediately
    setAllTasks((prev) =>
      prev.map((t) => t.id === id ? { ...t, done: newDone } : t)
    );

    // 2. Show feedback
    toast(newDone === 1 ? "Task marked as complete" : "Task reopened");

    // 3. Sync with server — send explicit numeric done value
    fetch(`${API}/tasks/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ done: newDone }),
    }).then((r) => {
      if (!r.ok) throw new Error();
      return r.json();
    }).then((updated) => {
      // Replace with confirmed server data
      setAllTasks((prev) =>
        prev.map((t) => t.id === id ? updated : t)
      );
    }).catch(() => {
      // Revert on failure
      setAllTasks((prev) =>
        prev.map((t) => t.id === id ? task : t)
      );
      toast("Failed to update task", "error");
    });
  }, [allTasks, toast]);

  // Optimistic ADD

  const handleAdd = async (payload) => {
    if (!payload.title.trim()) return false;
    setAdding(true);

    const tempId  = `temp-${Date.now()}`;
    const tempTask = {
      id: tempId,
      title: payload.title,
      done: 0,
      priority: payload.priority || "medium",
      category: payload.category || "general",
      due_date: payload.due_date || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      _temp: true,
    };

    setAllTasks((prev) => [tempTask, ...prev]);

    try {
      const r = await fetch(`${API}/tasks`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = await r.json();

      if (!r.ok) {
        setAllTasks((prev) => prev.filter((t) => t.id !== tempId));
        toast(d.error || "Failed to add task", "error");
        return false;
      }

      setAllTasks((prev) =>
        prev.map((t) => t.id === tempId ? d : t)
      );
      toast("Task added");
      return true;
    } catch {
      setAllTasks((prev) => prev.filter((t) => t.id !== tempId));
      toast("Network error", "error");
      return false;
    } finally {
      setAdding(false);
    }
  };

  // Optimistic DELETE

  const handleDelete = useCallback((id) => {
    const prev = allTasks.find((t) => t.id === id);
    setAllTasks((p) => p.filter((t) => t.id !== id));
    toast("Task deleted");

    fetch(`${API}/tasks/${id}`, { method: "DELETE" })
      .then((r) => { if (!r.ok) throw new Error(); })
      .catch(() => {
        if (prev) setAllTasks((p) => [...p, prev].sort((a, b) => b.id - a.id));
        toast("Failed to delete task", "error");
      });
  }, [allTasks, toast]);

  // Optimistic EDIT

  const handleEdit = useCallback((id, updates) => {
    const original = allTasks.find((t) => t.id === id);
    setAllTasks((prev) =>
      prev.map((t) => t.id === id ? { ...t, ...updates } : t)
    );
    toast("Task updated");

    fetch(`${API}/tasks/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    }).then((r) => {
      if (!r.ok) throw new Error();
      return r.json();
    }).then((updated) => {
      setAllTasks((prev) => prev.map((t) => t.id === id ? updated : t));
    }).catch(() => {
      if (original) setAllTasks((prev) => prev.map((t) => t.id === id ? original : t));
      toast("Failed to update task", "error");
    });
  }, [allTasks, toast]);

  // CLEAR COMPLETED

  const handleClearCompleted = useCallback(() => {
    const completed = allTasks.filter((t) => t.done === 1);
    if (!completed.length) return;

    setAllTasks((prev) => prev.filter((t) => t.done !== 1));
    toast(`Cleared ${completed.length} completed task(s)`);

    fetch(`${API}/tasks/completed`, { method: "DELETE" })
      .then((r) => { if (!r.ok) throw new Error(); })
      .catch(() => {
        setAllTasks((prev) => [...prev, ...completed]);
        toast("Failed to clear tasks", "error");
      });
  }, [allTasks, toast]);

  // RESET FILTERS

  const handleReset = () => {
    setFilter("all"); setPrFilter("all"); setCatFilter("all"); setSearch("");
  };

  const hasActiveFilters =
    filter !== "all" || prFilter !== "all" || catFilter !== "all" || search.trim() !== "";

  const completedCount = useMemo(() => allTasks.filter((t) => t.done === 1).length, [allTasks]);

  // Render

  return (
    <div className="app-bg">
      <div className="orb orb1" />
      <div className="orb orb2" />
      <div className="orb orb3" />

      <ToastContainer toasts={toasts} />

      <div className="container">

        {/* Header */}
        <header className="app-header">
          <div className="header-left">
            <div className="logo-icon"><Rocket size={21} /></div>
            <div>
              <h1>Task Daily</h1>
              <p className="subtitle">Stay focused. Get things done.</p>
            </div>
          </div>
          <div className="header-right">
            <button
              className={`btn-icon-hdr${showFilters ? " active" : ""}`}
              onClick={() => setShowFilters((v) => !v)}
              title="Toggle filters"
            >
              <SlidersHorizontal size={16} />
              {hasActiveFilters && <span className="filter-dot" />}
            </button>
          </div>
        </header>

        {/* Stats */}
        <StatsBar allTasks={allTasks} />

        {/* Add form */}
        <AddTaskForm onAdd={handleAdd} busy={adding} />

        {/* Search */}
        <div className="search-wrap">
          <Search size={14} className="search-icon" />
          <input
            ref={searchRef} type="text" className="search-input"
            placeholder="Search tasks..." value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button className="search-clear" onClick={() => setSearch("")} title="Clear search">
              <X size={13} />
            </button>
          )}
        </div>

        {/* Filters panel */}
        {showFilters && (
          <FiltersPanel
            filter={filter}       setFilter={setFilter}
            prFilter={prFilter}   setPrFilter={setPrFilter}
            catFilter={catFilter} setCatFilter={setCatFilter}
            onReset={handleReset}
            hasActive={hasActiveFilters}
          />
        )}

        {/* Active filter chips */}
        {hasActiveFilters && (
          <div className="active-filters">
            {filter !== "all" && (
              <span className="active-chip">
                {filter} <button onClick={() => setFilter("all")}><X size={10} /></button>
              </span>
            )}
            {prFilter !== "all" && (
              <span className="active-chip chip-priority">
                {prFilter} <button onClick={() => setPrFilter("all")}><X size={10} /></button>
              </span>
            )}
            {catFilter !== "all" && (
              <span className="active-chip chip-cat">
                {catFilter} <button onClick={() => setCatFilter("all")}><X size={10} /></button>
              </span>
            )}
            {search.trim() && (
              <span className="active-chip chip-search">
                "{search}" <button onClick={() => setSearch("")}><X size={10} /></button>
              </span>
            )}
            <button className="chip-reset" onClick={handleReset}>
              <X size={10} /> Reset all
            </button>
          </div>
        )}

        {/* List header */}
        <div className="list-header">
          <span className="list-count">
            {loading
              ? <span className="loading-dots">Loading<span>.</span><span>.</span><span>.</span></span>
              : <>{visibleTasks.length} {visibleTasks.length === 1 ? "task" : "tasks"}{hasActiveFilters && <span className="filtered-label"> (filtered)</span>}</>
            }
          </span>
          {completedCount > 0 && (
            <button className="btn-clear" onClick={handleClearCompleted}>
              <Trash2 size={12} /> Clear done ({completedCount})
            </button>
          )}
        </div>

        {/* Task list */}
        <ul className="task-list">
          {loading ? (
            <div className="empty-state">
              <Loader2 size={36} className="spin muted" />
              <p>Loading tasks...</p>
            </div>
          ) : visibleTasks.length > 0 ? (
            visibleTasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                onToggle={handleToggle}
                onDelete={handleDelete}
                onEdit={handleEdit}
              />
            ))
          ) : (
            <div className="empty-state">
              <ClipboardList size={44} className="muted" />
              <p>{hasActiveFilters ? "No tasks match your filters." : "No tasks yet — add one above!"}</p>
              {hasActiveFilters && (
                <button className="btn-reset mt-2" onClick={handleReset}>
                  <X size={12} /> Clear filters
                </button>
              )}
            </div>
          )}
        </ul>

      </div>
    </div>
  );
}
