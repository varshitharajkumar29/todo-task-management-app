/* =========================================================
   TaskFlow Frontend Application
   Connects to the Express + SQLite REST API at /api/tasks.
   Supports an optional window.TASKFLOW_API_BASE override when
   frontend and backend are hosted on separate origins.
   All user text is rendered with textContent (no raw HTML)
   to prevent cross-site scripting (XSS).
   ========================================================= */

const API_ROOT = (window.TASKFLOW_API_BASE || "").replace(/\/$/, "");
const API_BASE = `${API_ROOT}/api/tasks`;

const state = {
  tasks: [],
  counts: { total: 0, pending: 0, completed: 0 },
  status: "all",
  priority: "all",
  search: "",
  deletingTaskId: null
};

// DOM References
const els = {
  sidebar: document.getElementById("sidebar"),
  sidebarOverlay: document.getElementById("sidebarOverlay"),
  menuBtn: document.getElementById("menuBtn"),
  sidebarClose: document.getElementById("sidebarClose"),
  navItems: document.querySelectorAll(".nav-item"),

  totalCount: document.getElementById("totalCount"),
  pendingCount: document.getElementById("pendingCount"),
  completedCount: document.getElementById("completedCount"),
  navAllCount: document.getElementById("navAllCount"),
  navPendingCount: document.getElementById("navPendingCount"),
  navCompletedCount: document.getElementById("navCompletedCount"),
  pendingSectionCount: document.getElementById("pendingSectionCount"),
  completedSectionCount: document.getElementById("completedSectionCount"),

  scrollToFormBtn: document.getElementById("scrollToFormBtn"),
  addTaskSection: document.getElementById("addTaskSection"),
  taskForm: document.getElementById("taskForm"),
  taskTitle: document.getElementById("taskTitle"),
  taskPriority: document.getElementById("taskPriority"),
  taskDueDate: document.getElementById("taskDueDate"),
  taskCategory: document.getElementById("taskCategory"),
  taskDescription: document.getElementById("taskDescription"),
  titleError: document.getElementById("titleError"),
  createTaskBtn: document.getElementById("createTaskBtn"),

  searchInput: document.getElementById("searchInput"),
  statusFilter: document.getElementById("statusFilter"),
  priorityFilter: document.getElementById("priorityFilter"),
  resetFiltersBtn: document.getElementById("resetFiltersBtn"),

  loadingState: document.getElementById("loadingState"),
  errorState: document.getElementById("errorState"),
  pendingSection: document.getElementById("pendingSection"),
  completedSection: document.getElementById("completedSection"),
  pendingList: document.getElementById("pendingList"),
  completedList: document.getElementById("completedList"),
  pendingEmpty: document.getElementById("pendingEmpty"),
  completedEmpty: document.getElementById("completedEmpty"),

  editModal: document.getElementById("editModal"),
  editForm: document.getElementById("editForm"),
  editTaskId: document.getElementById("editTaskId"),
  editTitle: document.getElementById("editTitle"),
  editTitleError: document.getElementById("editTitleError"),
  editPriority: document.getElementById("editPriority"),
  editDueDate: document.getElementById("editDueDate"),
  editCategory: document.getElementById("editCategory"),
  editStatus: document.getElementById("editStatus"),
  editDescription: document.getElementById("editDescription"),
  closeEditModal: document.getElementById("closeEditModal"),
  cancelEditBtn: document.getElementById("cancelEditBtn"),
  saveEditBtn: document.getElementById("saveEditBtn"),

  deleteModal: document.getElementById("deleteModal"),
  deleteTaskTitle: document.getElementById("deleteTaskTitle"),
  closeDeleteModal: document.getElementById("closeDeleteModal"),
  cancelDeleteBtn: document.getElementById("cancelDeleteBtn"),
  confirmDeleteBtn: document.getElementById("confirmDeleteBtn"),

  toast: document.getElementById("toast")
};

let toastTimer = null;
let searchDebounce = null;

/* ---------- Helpers ---------- */
function showToast(message, type = "success") {
  els.toast.textContent = message;
  els.toast.className = `toast ${type}`;
  els.toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.hidden = true;
  }, 3500);
}

function setLoading(isLoading) {
  els.loadingState.hidden = !isLoading;
}

function showErrorBanner(message) {
  els.errorState.textContent = message;
  els.errorState.hidden = !message;
}

function setSidebarOpen(open) {
  els.sidebar.classList.toggle("open", open);
  els.sidebarOverlay.hidden = !open;
  els.menuBtn.setAttribute("aria-expanded", String(open));
}

function isOverdue(dueDate, completed) {
  if (!dueDate || completed) return false;
  const today = new Date();
  const isoToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return dueDate < isoToday;
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  const [year, month, day] = dateStr.slice(0, 10).split("-");
  if (!year || !month || !day) return dateStr;
  return `${day}/${month}/${year}`;
}

async function apiRequest(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }
  if (!response.ok) {
    throw new Error(payload.error || `Request failed (${response.status})`);
  }
  return payload;
}

/* ---------- Render Functions ---------- */
function updateCounts(counts) {
  state.counts = counts;
  els.totalCount.textContent = String(counts.total);
  els.pendingCount.textContent = String(counts.pending);
  els.completedCount.textContent = String(counts.completed);
  els.navAllCount.textContent = String(counts.total);
  els.navPendingCount.textContent = String(counts.pending);
  els.navCompletedCount.textContent = String(counts.completed);
}

function syncViewControls() {
  els.statusFilter.value = state.status;
  els.navItems.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.view === state.status);
  });
}

function buildTaskCard(task) {
  const card = document.createElement("article");
  card.className = `task-card${task.completed ? " completed" : ""}`;
  card.dataset.id = String(task.id);

  // Toggle status circle button
  const checkBtn = document.createElement("button");
  checkBtn.type = "button";
  checkBtn.className = "check-btn";
  checkBtn.setAttribute(
    "aria-label",
    task.completed ? `Mark "${task.title}" as pending` : `Mark "${task.title}" as completed`
  );
  checkBtn.title = task.completed ? "Mark as pending" : "Mark as completed";
  checkBtn.textContent = task.completed ? "✓" : "";
  checkBtn.addEventListener("click", () => toggleTaskStatus(task));

  // Main details
  const main = document.createElement("div");
  main.className = "task-main";

  const title = document.createElement("h3");
  title.className = "task-title";
  title.textContent = task.title;
  main.appendChild(title);

  if (task.description) {
    const desc = document.createElement("p");
    desc.className = "task-desc";
    desc.textContent = task.description;
    main.appendChild(desc);
  }

  const meta = document.createElement("div");
  meta.className = "task-meta";

  const priorityPill = document.createElement("span");
  priorityPill.className = `pill priority-${task.priority.toLowerCase()}`;
  priorityPill.textContent = `${task.priority} Priority`;
  meta.appendChild(priorityPill);

  const categoryPill = document.createElement("span");
  categoryPill.className = "pill category-pill";
  categoryPill.textContent = task.category || "General";
  meta.appendChild(categoryPill);

  if (task.due_date) {
    const dueEl = document.createElement("span");
    const overdue = isOverdue(task.due_date, task.completed);
    dueEl.className = `meta-date${overdue ? " overdue" : ""}`;
    dueEl.textContent = overdue
      ? `Overdue: ${formatDate(task.due_date)}`
      : `Due: ${formatDate(task.due_date)}`;
    meta.appendChild(dueEl);
  }

  const createdEl = document.createElement("span");
  createdEl.className = "meta-date";
  createdEl.textContent = `Added: ${formatDate(task.created_at)}`;
  meta.appendChild(createdEl);

  main.appendChild(meta);

  // Action buttons
  const actions = document.createElement("div");
  actions.className = "task-actions";

  const toggleBtn = document.createElement("button");
  toggleBtn.type = "button";
  toggleBtn.className = "icon-action";
  toggleBtn.textContent = task.completed ? "Mark Pending" : "Complete";
  toggleBtn.addEventListener("click", () => toggleTaskStatus(task));

  const editBtn = document.createElement("button");
  editBtn.type = "button";
  editBtn.className = "icon-action";
  editBtn.textContent = "Edit";
  editBtn.addEventListener("click", () => openEditModal(task));

  const deleteBtn = document.createElement("button");
  deleteBtn.type = "button";
  deleteBtn.className = "icon-action delete";
  deleteBtn.textContent = "Delete";
  deleteBtn.addEventListener("click", () => openDeleteModal(task));

  actions.append(toggleBtn, editBtn, deleteBtn);
  card.append(checkBtn, main, actions);
  return card;
}

function renderTasks() {
  const pendingTasks = state.tasks.filter((t) => !t.completed);
  const completedTasks = state.tasks.filter((t) => t.completed);

  els.pendingList.innerHTML = "";
  els.completedList.innerHTML = "";

  els.pendingSectionCount.textContent = String(pendingTasks.length);
  els.completedSectionCount.textContent = String(completedTasks.length);

  // Show/hide sections based on status view filter
  els.pendingSection.hidden = state.status === "completed";
  els.completedSection.hidden = state.status === "pending";

  const hasFilters = Boolean(state.search) || state.priority !== "all";

  if (pendingTasks.length === 0) {
    els.pendingEmpty.textContent = hasFilters
      ? "No pending tasks match your current search or priority filter."
      : "No pending tasks right now. Use the form above to add your next task!";
    els.pendingEmpty.hidden = false;
  } else {
    els.pendingEmpty.hidden = true;
    pendingTasks.forEach((task) => els.pendingList.appendChild(buildTaskCard(task)));
  }

  if (completedTasks.length === 0) {
    els.completedEmpty.textContent = hasFilters
      ? "No completed tasks match your current search or priority filter."
      : "No completed tasks yet. Mark a pending task complete to see it here.";
    els.completedEmpty.hidden = false;
  } else {
    els.completedEmpty.hidden = true;
    completedTasks.forEach((task) => els.completedList.appendChild(buildTaskCard(task)));
  }
}

/* ---------- Data Operations ---------- */
async function loadTasks() {
  setLoading(true);
  showErrorBanner("");
  try {
    const params = new URLSearchParams();
    params.set("status", state.status);
    params.set("priority", state.priority);
    if (state.search) {
      params.set("search", state.search);
    }

    const data = await apiRequest(`${API_BASE}?${params.toString()}`);
    state.tasks = data.tasks;
    updateCounts(data.counts);
    renderTasks();
  } catch (err) {
    showErrorBanner(`Could not load tasks: ${err.message}`);
  } finally {
    setLoading(false);
  }
}

async function createTask(event) {
  event.preventDefault();
  const title = els.taskTitle.value.trim();
  const titleGroup = els.taskTitle.closest(".form-group");

  if (!title) {
    els.titleError.textContent = "Please enter a task title.";
    titleGroup.classList.add("has-error");
    els.taskTitle.focus();
    return;
  }
  els.titleError.textContent = "";
  titleGroup.classList.remove("has-error");

  els.createTaskBtn.disabled = true;
  try {
    const payload = {
      title,
      description: els.taskDescription.value.trim(),
      due_date: els.taskDueDate.value || null,
      priority: els.taskPriority.value,
      category: els.taskCategory.value.trim() || "General"
    };

    const data = await apiRequest(API_BASE, {
      method: "POST",
      body: JSON.stringify(payload)
    });

    els.taskForm.reset();
    els.taskPriority.value = "Medium";
    showToast(data.message || "Task created.");
    await loadTasks();
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    els.createTaskBtn.disabled = false;
  }
}

async function toggleTaskStatus(task) {
  try {
    const data = await apiRequest(`${API_BASE}/${task.id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ completed: !task.completed })
    });
    showToast(data.message || "Task status updated.");
    await loadTasks();
  } catch (err) {
    showToast(err.message, "error");
  }
}

/* ---------- Edit Modal ---------- */
function openEditModal(task) {
  els.editTaskId.value = String(task.id);
  els.editTitle.value = task.title;
  els.editPriority.value = task.priority;
  els.editDueDate.value = task.due_date || "";
  els.editCategory.value = task.category || "General";
  els.editStatus.value = task.completed ? "completed" : "pending";
  els.editDescription.value = task.description || "";
  els.editTitleError.textContent = "";
  els.editTitle.closest(".form-group").classList.remove("has-error");
  els.editModal.hidden = false;
  els.editTitle.focus();
}

function closeEditModal() {
  els.editModal.hidden = true;
}

async function submitEditForm(event) {
  event.preventDefault();
  const id = els.editTaskId.value;
  const title = els.editTitle.value.trim();

  if (!title) {
    els.editTitleError.textContent = "Task title is required.";
    els.editTitle.closest(".form-group").classList.add("has-error");
    els.editTitle.focus();
    return;
  }

  els.saveEditBtn.disabled = true;
  try {
    const data = await apiRequest(`${API_BASE}/${id}`, {
      method: "PUT",
      body: JSON.stringify({
        title,
        priority: els.editPriority.value,
        due_date: els.editDueDate.value || null,
        category: els.editCategory.value.trim() || "General",
        completed: els.editStatus.value === "completed",
        description: els.editDescription.value.trim()
      })
    });
    closeEditModal();
    showToast(data.message || "Task updated.");
    await loadTasks();
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    els.saveEditBtn.disabled = false;
  }
}

/* ---------- Delete Modal ---------- */
function openDeleteModal(task) {
  state.deletingTaskId = task.id;
  els.deleteTaskTitle.textContent = `"${task.title}"`;
  els.deleteModal.hidden = false;
  els.confirmDeleteBtn.focus();
}

function closeDeleteModal() {
  state.deletingTaskId = null;
  els.deleteModal.hidden = true;
}

async function confirmDelete() {
  if (!state.deletingTaskId) return;
  els.confirmDeleteBtn.disabled = true;
  try {
    const data = await apiRequest(`${API_BASE}/${state.deletingTaskId}`, {
      method: "DELETE"
    });
    closeDeleteModal();
    showToast(data.message || "Task deleted.");
    await loadTasks();
  } catch (err) {
    showToast(err.message, "error");
  } finally {
    els.confirmDeleteBtn.disabled = false;
  }
}

/* ---------- Event Listeners ---------- */
els.menuBtn.addEventListener("click", () => setSidebarOpen(true));
els.sidebarClose.addEventListener("click", () => setSidebarOpen(false));
els.sidebarOverlay.addEventListener("click", () => setSidebarOpen(false));

els.scrollToFormBtn.addEventListener("click", () => {
  els.addTaskSection.scrollIntoView({ behavior: "smooth", block: "start" });
  setTimeout(() => els.taskTitle.focus(), 250);
});

els.navItems.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.status = btn.dataset.view;
    syncViewControls();
    setSidebarOpen(false);
    loadTasks();
  });
});

els.taskForm.addEventListener("submit", createTask);
els.taskTitle.addEventListener("input", () => {
  if (els.taskTitle.value.trim()) {
    els.titleError.textContent = "";
    els.taskTitle.closest(".form-group").classList.remove("has-error");
  }
});

els.searchInput.addEventListener("input", () => {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => {
    state.search = els.searchInput.value.trim();
    loadTasks();
  }, 220);
});

els.statusFilter.addEventListener("change", () => {
  state.status = els.statusFilter.value;
  syncViewControls();
  loadTasks();
});

els.priorityFilter.addEventListener("change", () => {
  state.priority = els.priorityFilter.value;
  loadTasks();
});

els.resetFiltersBtn.addEventListener("click", () => {
  state.status = "all";
  state.priority = "all";
  state.search = "";
  els.searchInput.value = "";
  els.priorityFilter.value = "all";
  syncViewControls();
  loadTasks();
});

els.editForm.addEventListener("submit", submitEditForm);
els.closeEditModal.addEventListener("click", closeEditModal);
els.cancelEditBtn.addEventListener("click", closeEditModal);
els.editModal.addEventListener("click", (e) => {
  if (e.target === els.editModal) closeEditModal();
});

els.closeDeleteModal.addEventListener("click", closeDeleteModal);
els.cancelDeleteBtn.addEventListener("click", closeDeleteModal);
els.confirmDeleteBtn.addEventListener("click", confirmDelete);
els.deleteModal.addEventListener("click", (e) => {
  if (e.target === els.deleteModal) closeDeleteModal();
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!els.editModal.hidden) closeEditModal();
    if (!els.deleteModal.hidden) closeDeleteModal();
    if (els.sidebar.classList.contains("open")) setSidebarOpen(false);
  }
});

// Initial Load
syncViewControls();
loadTasks();
