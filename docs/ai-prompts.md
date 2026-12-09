# AI prompts

The prompts you actually used, in the order you used them, grouped by what you were trying to achieve. For each significant one: what you asked, what you got back, and what you had to correct.

Include at least one prompt that produced something wrong, and what you did about it.

If you did not use AI at all, say so here, and describe your process instead.

---

## 1. Initial workspace inspection and Day 1 frontend architecture planning

### Prompt

Asked the assistant to read all existing repository files (`README.md`, `SUBMISSION.md`, `docs/*.md`, `.gitignore`) without modifying any files yet, and produce:
1. Understanding of the assignment
2. Summary of all 10 compulsory requirements
3. Proposed frontend architecture and `frontend/` folder structure
4. Required npm dependencies (React, Vite, JSX, Tailwind CSS, React Router DOM, Axios, Lucide React, Recharts)
5. Phase-wise Day 1 frontend implementation plan
6. Proposed routes and reusable components across all 9 required pages
7. MongoDB-compatible mock data schema
8. Any ambiguities, risks, or concerns

### What you got

A structured architecture and 7-phase Day 1 plan isolating mock data behind `src/services/*Service.js`, MongoDB `ObjectId`-compatible seed schemas (`users`, `projects`, `tasks`, `taskEvents`), routes for all 9 pages, and a list of open edge-case questions around backward status moves, archived projects, alert dismissal tracking, and completion timestamps.

### What you corrected

Reviewed the draft plan and corrected four important design details before authorizing code generation:
1. **Task lifecycle:** The draft suggested optionally allowing `In Review → In Progress` (rework) and `In Progress → Backlog`. Corrected this to the strict lifecycle required by `README.md` (`Backlog → In Progress`, `In Progress → In Review | Blocked`, `In Review → Done | Blocked`, `Blocked → exact previous status`, `Done → In Progress` reopen; reject everything else).
2. **Alert dismissal reset:** The draft proposed matching `forDueDate` snapshots on `alertDismissals` to detect due-date changes. Corrected this to explicitly clear alert dismissals whenever `dueDate` actually changes, because changing a date and changing it back to the original date would falsely restore a stale dismissal under snapshot matching.
3. **8-week completion chart:** The draft proposed powering the 8-week completions chart from `task.completedAt` (cleared on reopen). Corrected this to count immutable task completion events so reopening a task does not erase past completion history.
4. **Tailwind version consistency & Day 1 mock scope:** Explicitly pinned Tailwind CSS v4 with `@tailwindcss/vite` (no mixed v3 config instructions) and instructed keeping the Day 1 mock layer lightweight rather than over-engineering a duplicate backend before Day 2 Express development.

---

## 2. Phase 1 — Frontend initialization (Vite + React JSX + Tailwind CSS v4)

### Prompt

Authorized Phase 1 only: verify workspace and Git status; scaffold Vite React (JavaScript) inside `frontend/`; install `react-router-dom`, `axios`, `lucide-react`, `recharts`, `tailwindcss`, and `@tailwindcss/vite`; configure `@tailwindcss/vite` and Tailwind v4 `@theme` design tokens (`#111827`, `#4F46E5`, `#F8FAFC`, `#FFFFFF`, `#16A34A`, `#F59E0B`, `#DC2626`, `Inter` font); remove Vite demo assets; build a minimal TaskFlow welcome screen verifying React, Tailwind v4, and Lucide icons; create initial modular directories without empty placeholder files; add `frontend/.env.example`; verify `.gitignore`; run `npm run lint` and `npm run build`; start the dev server; and record actual Phase 1 progress in `docs/`.

### What you got

- Vite `8.4.2` + React `19.3.1` scaffolded in `frontend/` using `create-vite` (`--template react --no-interactive`).
- Tailwind CSS `4.3.5` configured purely with `@tailwindcss/vite` in `frontend/vite.config.js` and `@import "tailwindcss";` + `@theme` tokens in `frontend/src/index.css`.
- Removed starter demo assets (`App.css`, `src/assets/*`, `public/icons.svg`) and replaced them with a minimal TaskFlow welcome screen (`src/App.jsx`), reusable `Button.jsx`, `appConfig.js`, Axios `apiClient.js`, and `frontend/.env.example`.
- Passed `npm run lint` (`oxlint`, 0 warnings/0 errors) and `npm run build` (`vite build`), and launched the dev server on `http://localhost:5173/`.

### What you corrected

- Verified root `.gitignore` only matched `.env`, `.env.local`, and `.env.*.local`, which could allow files like `.env.production` or `.env.development` to be tracked. Updated both `.gitignore` and `frontend/.gitignore` to `.env`, `.env.*`, and `!.env.example`, then verified exclusion/inclusion behavior with `git check-ignore -v`.
