# TaskFlow — Online To-Do & Task Management Application

A full-stack task management web application built with **HTML5, CSS3, Vanilla JavaScript, Node.js, Express.js, and SQLite**.

---

## Live Deployment

- **Live Website URL:** *Pending deployment (`render.yaml` Blueprint included)*
- **Backend API URL:** *Same origin (`<LIVE_URL>/api/tasks`)*
- **GitHub Repository:** [https://github.com/varshitharajkumar29/todo-task-management-app](https://github.com/varshitharajkumar29/todo-task-management-app) *(push pending)*

---

## Features

- Responsive dashboard with sidebar navigation (All Tasks, Pending, Completed)
- Live summary counters for **Total**, **Pending**, and **Completed** tasks
- Create tasks with **title, description, due date, priority (Low/Medium/High), and category**
- Edit existing tasks via a modal dialog
- Toggle completion status between Pending and Completed
- Delete tasks with a custom confirmation modal
- Real-time search by title and filters by status and priority
- Overdue date highlighting for pending tasks
- Persistent SQLite database storage (WAL mode + indexes)
- Input validation, parameterised SQL queries, XSS-safe rendering, and clear empty/loading/error states

---

## Technologies Used

- **Frontend:** HTML5, CSS3, Vanilla JavaScript (Fetch API, safe `textContent` rendering)
- **Backend:** Node.js (`>= 22.5.0`), Express.js, `cors`, `dotenv`
- **Database:** SQLite via Node.js built-in `node:sqlite` (`DatabaseSync`)

---

## Frontend Details

- `frontend/index.html` — dashboard layout, Add Task form, Edit modal, Delete confirmation modal
- `frontend/css/style.css` — responsive navy, white, and blue interface
- `frontend/js/app.js` — REST API integration, filtering, debounced search, DOM rendering (`textContent`), optional `window.TASKFLOW_API_BASE` override if hosted separately from the backend

## Backend Details

- `backend/server.js` — Express server with `trust proxy`, security headers, CORS config, health check, static file serving, centralized error handler, and graceful SQLite shutdown
- `backend/database.js` — SQLite schema initialization, WAL mode, and indexes
- `backend/routes/tasks.js` — REST API routes with strict input validation and parameterised queries
- `backend/.node-version` — pins Node.js `22` for cloud deployment

## Database Information

- **Engine:** SQLite (`node:sqlite`, stored at `DB_PATH`, default `./data/tasks.db`)
- **Table:** `tasks`
  - `id` (`INTEGER PRIMARY KEY AUTOINCREMENT`)
  - `title` (`TEXT NOT NULL`)
  - `description` (`TEXT NOT NULL DEFAULT ''`)
  - `due_date` (`TEXT`, `YYYY-MM-DD`)
  - `priority` (`TEXT CHECK IN ('Low', 'Medium', 'High')`)
  - `category` (`TEXT NOT NULL DEFAULT 'General'`)
  - `completed` (`INTEGER CHECK IN (0, 1)`)
  - `created_at` (`TEXT`)
  - `updated_at` (`TEXT`)
- **Production Note:** On Render's free tier, the filesystem resets on redeploy/restart. Attach a Render **Persistent Disk** (e.g., mount `/var/data` and set `DB_PATH=/var/data/tasks.db`) for durable production persistence across redeploys.

---

## Environment Variables Required

See `backend/.env.example`:

| Variable | Required | Default | Description |
|----------|----------|---------|-------------|
| `PORT` | No | `3001` | HTTP port for Express server |
| `DB_PATH` | No | `./data/tasks.db` | Path to SQLite database file |
| `CORS_ORIGIN` | No | `http://localhost:3001` | Comma-separated allowed frontend origins |

---

## Installation & Local Setup

### Prerequisites
- **Node.js v22.5.0 or newer** (`node -v`)

### Steps
1. Clone the repository and open the backend folder:
   ```bash
   git clone https://github.com/varshitharajkumar29/todo-task-management-app.git
   cd todo-task-management-app/backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. *(Optional)* Copy `.env.example` to `.env`:
   ```bash
   copy .env.example .env
   ```
4. Start the server:
   ```bash
   npm start
   ```
5. Visit `http://localhost:3001`.

---

## API Documentation

| Method | Endpoint | Description | Status Codes |
|--------|----------|-------------|--------------|
| `GET` | `/api/health` | Health check + DB connectivity verification | `200`, `503` |
| `GET` | `/api/tasks` | List tasks (`?status=all\|pending\|completed`, `?priority=all\|Low\|Medium\|High`, `?search=...`) + counts | `200`, `400` |
| `GET` | `/api/tasks/:id` | Get single task by ID | `200`, `400`, `404` |
| `POST` | `/api/tasks` | Create a new task | `201`, `400` |
| `PUT` | `/api/tasks/:id` | Update a task | `200`, `400`, `404` |
| `PATCH` | `/api/tasks/:id/status` | Toggle completion (`{ "completed": true }`) | `200`, `400`, `404` |
| `DELETE` | `/api/tasks/:id` | Delete a task | `200`, `400`, `404` |

---

## Production Deployment (Render)

1. Push this repository to GitHub.
2. In **Render**, choose **New → Blueprint** (uses `render.yaml`) or **New → Web Service**:
   - **Root Directory:** `backend`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/health`
   - **Env Vars:** `NODE_VERSION=22`, `DB_PATH=./data/tasks.db`, `CORS_ORIGIN=https://your-service.onrender.com`
3. *(Recommended for persistent production storage)* Attach a Render Persistent Disk and point `DB_PATH` to the mounted disk path.

---

## Screenshots

*(Add screenshots of the deployed dashboard here after deployment.)*

---

## Author

**Vasaguddam Varshitha**  
B.Tech Computer Science and Engineering · Manipal University Jaipur · GitHub: [@varshitharajkumar29](https://github.com/varshitharajkumar29)
