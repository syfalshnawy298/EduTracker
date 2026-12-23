# EduTracker (Frontend + Backend)

Node.js + Express REST API **and** the EduTracker website (in `public/`), served together by one server.
Groups, students, attendance (barcode), monthly fees, exams, notifications and **WhatsApp alerts to parents**.

Data is saved in a real **SQLite database** (one file: `data/edutracker.db`, created automatically on the first run
with demo data). Nothing extra to install: SQLite is built into Node.js.

## Run
```bash
# needs Node.js 22.13 or newer (node -v)
npm install
cp .env.example .env      # edit JWT_SECRET (required in production)
npm start                 # then open http://localhost:4000 in the browser (npm run dev = auto reload)
npm test                  # 9 end-to-end tests (use a temporary database, your data is not touched)
npm run db:reset          # deletes the database file; next start creates a fresh one with the demo data
```
Demo logins: `admin@edutracker.com / admin123` | `teacher@edutracker.com / teacher123` | parent `01000001001 / parent123`

## Frontend (`public/`)
Plain HTML/CSS/JS. The old `data.js` (browser localStorage) was replaced by `api.js`, which sends every request to the backend
with the login token. `common.js` = shared helpers, `pages.js` = one function per page (login, dashboard, students...).
No calculations happen in the browser anymore: attendance %, averages, fees, permissions and WhatsApp all come from the API.

## Structure
```
public/                the website (login.html, dashboard.html, ..., api.js, common.js, pages.js, style.css)
src/
  server.js            starts the server
  app.js               middleware + mounts the routes
  config/              reads .env
  middleware/          auth (JWT + roles), error handler, async wrapper
  routes/              URL -> service call (thin)
  services/            ALL business rules (permissions, attendance, fees, grades, WhatsApp...)
  repositories/        data access: contract (index.js), sqlite/ = real database, memory/ = temporary alternative
  utils/               validation, dates, phone, messages, csv, errors
tests/api.test.js
```
Request flow: `route -> middleware (token, role) -> service -> repository`.

## Authentication
Send `Authorization: Bearer <token>` (token comes from `/api/auth/login`).
Errors are always `{ "error": "message" }` with a proper status (400 validation, 401 not signed in,
403 no permission, 404 not found, 409 conflict).

## Endpoints
| Method & path | Who | What |
|---|---|---|
| POST `/api/auth/login` `{login,password,role}` | all | sign in -> `{token,user}` |
| POST `/api/auth/register` `{name,login,password,role}` | all | sign up (teacher / parent) |
| GET / PUT `/api/auth/me` | all | my account / edit name and email |
| POST `/api/auth/accounts` | admin | create any account |
| GET `/api/dashboard` | all | home page numbers (different for staff and parent) |
| GET `/api/students?q=` | all | students list with attendance %, average, unpaid |
| POST `/api/students` | staff | add student |
| GET `/api/students/:id` | all | full profile |
| PUT `/api/students/:id/groups` `{groups:[...]}` | staff | change groups |
| GET `/api/students/:id/report?month=YYYY-MM[&format=csv]` | all | monthly report (JSON or Excel CSV) |
| GET / POST `/api/groups` | staff | list / add group |
| GET `/api/attendance?groupId&date&makeup` | staff | attendance sheet |
| PUT `/api/attendance/status` `{groupId,date,makeup,studentId,status}` | staff | present / absent / late / excused / null |
| PUT `/api/attendance/homework` `{...,studentId,homework}` | staff | true / false / null |
| POST `/api/attendance/scan` `{groupId,date,makeup,code}` | staff | barcode check-in |
| POST `/api/attendance/finalize` `{groupId,date,makeup}` | staff | lock + mark absentees + WhatsApp |
| GET `/api/payments?groupId&month` | staff | fees sheet + totals |
| PUT `/api/payments` `{studentId,groupId,month,status}` | staff | paid / late / exempt / null |
| GET `/api/payments/overdue?month` | staff | who owes (with WhatsApp links) |
| POST `/api/payments/remind` `{month,groupId?,studentId?,force?}` | staff | send fee reminders on WhatsApp |
| GET `/api/exams?groupId`, POST `/api/exams` | staff | list / add exam |
| GET / PUT `/api/exams/:id/scores` | staff | read / save scores (below 50% alerts the parent) |
| GET `/api/exams/ranking?groupId` | staff | ranking + weak students |
| GET `/api/notifications` | all | my notifications + unread count |
| POST `/api/notifications/read-all`, `/api/notifications/:id/read` | all | mark read |
| POST `/api/notifications/:id/resend` | staff | resend on WhatsApp |
| GET / PUT `/api/settings` | staff | notifyAbsent / notifyLowGrade |
| POST `/api/settings/reset` `{confirm:true}` | admin | clear attendance, fees, exams, notifications |
| GET `/api/health` | public | server is alive |

## WhatsApp
`WHATSAPP_MODE` in `.env`:
- `mock` (default): nothing is really sent, it is logged and saved with status `mock`.
- `cloud`: real sending through Meta WhatsApp Cloud API (needs `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID`).
- `off`: the server never sends; staff use the `whatsappLink` (wa.me) buttons.

Note: WhatsApp only lets a business start a conversation with an **approved message template**
(free text works only inside 24h after the parent wrote to you). For production, create a template in
Meta Business Manager and change the payload in `sendCloud()` (`src/services/whatsappService.js`) to `type: "template"`.

## Database
`src/repositories/sqlite/schema.sql` creates the tables when the server starts (safe to run many times).
Services never write SQL: they call the functions listed in `src/repositories/index.js`, and `sqlite/index.js` runs the SQL.

| Table | Holds |
|---|---|
| `accounts` | admin / teacher / parent logins (password stored as a bcrypt hash) |
| `class_groups` | groups: subject, teacher, days, time, place, capacity, monthly price |
| `students` | students + the parent phone that links them to the parent account |
| `student_groups` | which student is in which group (many-to-many) |
| `attendance_sheets` | one class session: date + group + makeup, and whether it is finalized (locked) |
| `attendance_records` | each student in a session: status, check-in time, homework, alert already sent |
| `payments` | monthly fee status per student, group and month |
| `exams` / `scores` | exams of a group and each student's score |
| `notifications` / `notification_reads` | alerts for parents/staff, WhatsApp result, and who read what |
| `settings` | notifyAbsent / notifyLowGrade (always one row) |

```mermaid
erDiagram
  class_groups ||--o{ student_groups : has
  students ||--o{ student_groups : joins
  class_groups ||--o{ attendance_sheets : "has sessions"
  attendance_sheets ||--o{ attendance_records : contains
  students ||--o{ attendance_records : has
  students ||--o{ payments : pays
  class_groups ||--o{ payments : "fees of"
  class_groups ||--o{ exams : has
  exams ||--o{ scores : has
  students ||--o{ scores : gets
  students ||--o{ notifications : "alerts about"
  notifications ||--o{ notification_reads : "read by"
  accounts ||--o{ notification_reads : reads
```

Safety built into the schema: foreign keys are ON, `CHECK` rules reject impossible values (status, role, capacity...),
`login` and `barcode` are UNIQUE, and "Finalize" uses an atomic `UPDATE ... WHERE finalized = 0` so two people
pressing it together cannot send the WhatsApp alerts twice.

Other database (MySQL/PostgreSQL)? Write a folder with the same functions as `sqlite/index.js` (the contract is at the top of
`src/repositories/index.js`) and add it to the selector at the bottom of that file. `DB_DRIVER=memory` in `.env`
switches to the old temporary in-memory data.
