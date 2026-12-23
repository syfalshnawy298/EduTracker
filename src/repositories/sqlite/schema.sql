-- EduTracker database schema (SQLite).
-- Run automatically when the server starts (CREATE TABLE IF NOT EXISTS = safe to run many times).

PRAGMA foreign_keys = ON;

-- Login accounts: admin / teacher / parent. Passwords are stored as bcrypt hashes, never as text.
CREATE TABLE IF NOT EXISTS accounts (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  login         TEXT NOT NULL UNIQUE,                 -- email for admin/teacher, mobile for parent
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin', 'teacher', 'parent')),
  teacher       TEXT                                  -- teacher name that links the account to its groups
);

CREATE TABLE IF NOT EXISTS class_groups (
  id       TEXT PRIMARY KEY,
  subject  TEXT NOT NULL,
  teacher  TEXT NOT NULL,
  days     TEXT NOT NULL,
  time     TEXT NOT NULL,
  place    TEXT NOT NULL DEFAULT '',
  capacity INTEGER NOT NULL CHECK (capacity > 0),
  price    REAL NOT NULL CHECK (price >= 0)
);

CREATE TABLE IF NOT EXISTS students (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  grade        TEXT NOT NULL,
  track        TEXT NOT NULL,
  school       TEXT NOT NULL DEFAULT '',
  parent_name  TEXT NOT NULL DEFAULT '',
  parent_phone TEXT NOT NULL,                         -- links the student to the parent account (login)
  barcode      TEXT NOT NULL UNIQUE
);
CREATE INDEX IF NOT EXISTS idx_students_parent_phone ON students(parent_phone);

-- Many-to-many: a student can be in several groups, a group has several students
CREATE TABLE IF NOT EXISTS student_groups (
  student_id TEXT NOT NULL REFERENCES students(id),
  group_id   TEXT NOT NULL REFERENCES class_groups(id),
  PRIMARY KEY (student_id, group_id)
);

-- One attendance session = date + group + makeup (0/1)
CREATE TABLE IF NOT EXISTS attendance_sheets (
  date         TEXT NOT NULL,
  group_id     TEXT NOT NULL REFERENCES class_groups(id),
  makeup       INTEGER NOT NULL DEFAULT 0,
  finalized    INTEGER NOT NULL DEFAULT 0,
  finalized_at INTEGER,
  finalized_by TEXT,
  PRIMARY KEY (date, group_id, makeup)
);

-- One row per student in a session
CREATE TABLE IF NOT EXISTS attendance_records (
  date       TEXT NOT NULL,
  group_id   TEXT NOT NULL,
  makeup     INTEGER NOT NULL DEFAULT 0,
  student_id TEXT NOT NULL REFERENCES students(id),
  status     TEXT CHECK (status IN ('present', 'absent', 'late', 'excused')),
  time       TEXT,                                    -- check-in time
  hw         INTEGER,                                 -- homework done: 1 / 0 / NULL (not set)
  notified   INTEGER,                                 -- absence alert already sent to the parent
  PRIMARY KEY (date, group_id, makeup, student_id),
  FOREIGN KEY (date, group_id, makeup) REFERENCES attendance_sheets(date, group_id, makeup)
);
CREATE INDEX IF NOT EXISTS idx_att_student ON attendance_records(student_id);

-- Monthly fees. No row = not paid yet.
CREATE TABLE IF NOT EXISTS payments (
  month      TEXT NOT NULL,                           -- YYYY-MM
  student_id TEXT NOT NULL REFERENCES students(id),
  group_id   TEXT NOT NULL REFERENCES class_groups(id),
  status     TEXT NOT NULL CHECK (status IN ('paid', 'late', 'exempt')),
  PRIMARY KEY (month, student_id, group_id)
);
CREATE INDEX IF NOT EXISTS idx_payments_month ON payments(month);

CREATE TABLE IF NOT EXISTS exams (
  id        TEXT PRIMARY KEY,
  group_id  TEXT NOT NULL REFERENCES class_groups(id),
  type      TEXT NOT NULL CHECK (type IN ('Quiz', 'Weekly exam', 'Monthly exam')),
  title     TEXT NOT NULL DEFAULT '',
  date      TEXT NOT NULL,
  max_score REAL NOT NULL CHECK (max_score > 0)
);

CREATE TABLE IF NOT EXISTS scores (
  exam_id    TEXT NOT NULL REFERENCES exams(id),
  student_id TEXT NOT NULL REFERENCES students(id),
  score      REAL,
  notified   INTEGER NOT NULL DEFAULT 0,              -- low-grade alert already sent
  PRIMARY KEY (exam_id, student_id)
);
CREATE INDEX IF NOT EXISTS idx_scores_student ON scores(student_id);

CREATE TABLE IF NOT EXISTS notifications (
  id         TEXT PRIMARY KEY,
  type       TEXT NOT NULL CHECK (type IN ('absent', 'grade', 'info')),
  student_id TEXT NOT NULL REFERENCES students(id),
  group_id   TEXT REFERENCES class_groups(id),
  text       TEXT NOT NULL,
  ts         INTEGER NOT NULL,                        -- milliseconds since 1970
  whatsapp   TEXT NOT NULL DEFAULT '{}',              -- JSON: { status, providerId?, error?, at? }
  meta       TEXT                                     -- JSON or NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_student ON notifications(student_id);

-- Who already read which notification (each account has its own read state)
CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id TEXT NOT NULL REFERENCES notifications(id),
  account_id      TEXT NOT NULL REFERENCES accounts(id),
  PRIMARY KEY (notification_id, account_id)
);

-- Always exactly one row (id = 1)
CREATE TABLE IF NOT EXISTS settings (
  id               INTEGER PRIMARY KEY CHECK (id = 1),
  notify_absent    INTEGER NOT NULL DEFAULT 1,
  notify_low_grade INTEGER NOT NULL DEFAULT 1
);
