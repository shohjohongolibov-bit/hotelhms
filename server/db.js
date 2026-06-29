'use strict';

const path = require('path');
const fs = require('fs');
const { DatabaseSync } = require('node:sqlite');
const bcrypt = require('bcryptjs');

const DB_PATH = path.join(__dirname, 'data.sqlite');
const isFresh = !fs.existsSync(DB_PATH);

const raw = new DatabaseSync(DB_PATH);
raw.exec('PRAGMA journal_mode = WAL');
raw.exec('PRAGMA foreign_keys = ON');

/* Thin compatibility layer over the built-in node:sqlite module so the rest of
   the codebase keeps using a small, stable better-sqlite3-style API.
   Using node:sqlite removes the only native dependency, so `npm install` needs
   no C/C++ build tools (no Visual Studio, no node-gyp). Requires Node 22.13+. */
const db = {
  prepare(sql) {
    const stmt = raw.prepare(sql);
    // accept bare named params ({ q } for @q), matching better-sqlite3 behaviour
    if (typeof stmt.setAllowBareNamedParameters === 'function') {
      stmt.setAllowBareNamedParameters(true);
    }
    return stmt;
  },
  exec(sql) { return raw.exec(sql); },
  pragma(str) { return raw.exec(`PRAGMA ${str}`); },
  transaction(fn) {
    return (...args) => {
      raw.exec('BEGIN');
      try {
        const result = fn(...args);
        raw.exec('COMMIT');
        return result;
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      }
    };
  },
  close() { return raw.close(); },
};

/* ------------------------------------------------------------------ schema */
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    username      TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    full_name     TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('admin','receptionist','housekeeper')),
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    number      TEXT NOT NULL UNIQUE,
    type        TEXT NOT NULL,
    price       REAL NOT NULL CHECK (price >= 0),
    capacity    INTEGER NOT NULL CHECK (capacity > 0),
    status      TEXT NOT NULL DEFAULT 'available'
                CHECK (status IN ('available','occupied','cleaning','maintenance')),
    description TEXT DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS guests (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    first_name TEXT NOT NULL,
    last_name  TEXT NOT NULL,
    passport   TEXT NOT NULL UNIQUE,
    phone      TEXT NOT NULL,
    email      TEXT DEFAULT '',
    address    TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    room_id        INTEGER NOT NULL REFERENCES rooms(id)  ON DELETE RESTRICT,
    guest_id       INTEGER NOT NULL REFERENCES guests(id) ON DELETE RESTRICT,
    check_in       TEXT NOT NULL,
    check_out      TEXT NOT NULL,
    total_amount   REAL NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'pending'
                   CHECK (payment_status IN ('pending','paid','refunded')),
    status         TEXT NOT NULL DEFAULT 'confirmed'
                   CHECK (status IN ('confirmed','checked_in','checked_out','cancelled')),
    notes          TEXT DEFAULT '',
    created_at     TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_bookings_room  ON bookings(room_id);
  CREATE INDEX IF NOT EXISTS idx_bookings_guest ON bookings(guest_id);
`);

/* -------------------------------------------------------------------- seed */
function seed() {
  const insUser = db.prepare(
    `INSERT INTO users (username, password_hash, full_name, role) VALUES (?,?,?,?)`
  );
  insUser.run('admin', bcrypt.hashSync('admin123', 10), 'Aziz Karimov', 'admin');
  insUser.run('reception', bcrypt.hashSync('reception123', 10), 'Dilnoza Yusupova', 'receptionist');
  insUser.run('housekeeper', bcrypt.hashSync('house123', 10), 'Bekzod Tursunov', 'housekeeper');

  const insRoom = db.prepare(
    `INSERT INTO rooms (number, type, price, capacity, status, description) VALUES (?,?,?,?,?,?)`
  );
  const rooms = [
    ['101', 'Standard',   60,  2, 'available',   'Cozy standard room with city view'],
    ['102', 'Standard',   60,  2, 'occupied',    'Standard room near the elevator'],
    ['103', 'Standard',   65,  2, 'cleaning',    'Standard room with twin beds'],
    ['201', 'Deluxe',     95,  3, 'available',   'Deluxe room with balcony'],
    ['202', 'Deluxe',     95,  3, 'occupied',    'Deluxe room with garden view'],
    ['203', 'Deluxe',    100,  3, 'maintenance', 'Deluxe room, AC under repair'],
    ['301', 'Suite',     160,  4, 'available',   'Executive suite with living area'],
    ['302', 'Suite',     160,  4, 'available',   'Suite with panoramic windows'],
    ['401', 'Family',    140,  5, 'occupied',    'Spacious family room'],
    ['402', 'Family',    145,  5, 'cleaning',    'Family room with two bathrooms'],
    ['501', 'Penthouse', 320,  6, 'available',   'Top-floor penthouse with terrace'],
    ['502', 'Penthouse', 320,  6, 'available',   'Penthouse with private jacuzzi'],
  ];
  for (const r of rooms) insRoom.run(...r);

  const insGuest = db.prepare(
    `INSERT INTO guests (first_name, last_name, passport, phone, email, address) VALUES (?,?,?,?,?,?)`
  );
  const guests = [
    ['John',   'Smith',   'AA1234567', '+998901112233', 'john.smith@mail.com', 'London, UK'],
    ['Maria',  'Garcia',  'BB2345678', '+998902223344', 'maria.g@mail.com',    'Madrid, Spain'],
    ['Sardor', 'Aliyev',  'CC3456789', '+998903334455', 'sardor.a@mail.com',   'Tashkent, UZ'],
    ['Yuki',   'Tanaka',  'DD4567890', '+998904445566', 'yuki.t@mail.com',     'Tokyo, Japan'],
    ['Pierre', 'Dubois',  'EE5678901', '+998905556677', 'pierre.d@mail.com',   'Paris, France'],
    ['Olga',   'Ivanova', 'FF6789012', '+998906667788', 'olga.i@mail.com',     'Moscow, Russia'],
  ];
  for (const g of guests) insGuest.run(...g);

  const insBooking = db.prepare(
    `INSERT INTO bookings (room_id, guest_id, check_in, check_out, total_amount, payment_status, status, notes)
     VALUES (?,?,?,?,?,?,?,?)`
  );
  const bookings = [
    [2, 1, '2026-06-20', '2026-06-25', 300, 'paid',    'checked_in',  'Early check-in requested'],
    [5, 2, '2026-06-22', '2026-06-26', 380, 'paid',    'checked_in',  'Honeymoon, flowers in room'],
    [9, 3, '2026-06-23', '2026-06-28', 700, 'pending', 'checked_in',  'Corporate guest'],
    [1, 4, '2026-07-01', '2026-07-04', 180, 'pending', 'confirmed',   'Airport transfer booked'],
    [7, 5, '2026-07-05', '2026-07-10', 800, 'paid',    'confirmed',   'Spa package included'],
    [4, 6, '2026-06-10', '2026-06-14', 380, 'paid',    'checked_out', 'Repeat guest'],
  ];
  for (const b of bookings) insBooking.run(...b);
}

if (isFresh) {
  db.transaction(seed)();
  console.log('[db] fresh database created and seeded');
}

module.exports = db;
