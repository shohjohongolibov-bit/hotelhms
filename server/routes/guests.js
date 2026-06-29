'use strict';

const express = require('express');
const db = require('../db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// Housekeepers have no access to guest data.
const STAFF = authorize('admin', 'receptionist');

// GET /api/guests?search=
router.get('/', STAFF, (req, res) => {
  const { search = '' } = req.query;
  let rows;
  if (search) {
    const q = `%${search}%`;
    rows = db.prepare(`
      SELECT * FROM guests
      WHERE first_name LIKE ? OR last_name LIKE ? OR passport LIKE ? OR phone LIKE ? OR email LIKE ?
      ORDER BY created_at DESC
    `).all(q, q, q, q, q);
  } else {
    rows = db.prepare('SELECT * FROM guests ORDER BY created_at DESC').all();
  }
  // Attach booking count for the list view.
  const counter = db.prepare('SELECT COUNT(*) c FROM bookings WHERE guest_id = ?');
  for (const g of rows) g.bookings_count = counter.get(g.id).c;
  res.json(rows);
});

// GET /api/guests/:id — full profile with related rooms + bookings
router.get('/:id', STAFF, (req, res) => {
  const guest = db.prepare('SELECT * FROM guests WHERE id = ?').get(req.params.id);
  if (!guest) return res.status(404).json({ error: 'Guest not found' });

  guest.bookings = db.prepare(`
    SELECT b.*, r.number AS room_number, r.type AS room_type
    FROM bookings b JOIN rooms r ON r.id = b.room_id
    WHERE b.guest_id = ? ORDER BY b.check_in DESC
  `).all(req.params.id);

  res.json(guest);
});

// POST /api/guests — admin + receptionist (guest registration)
router.post('/', STAFF, (req, res) => {
  const { first_name, last_name, passport, phone, email = '', address = '' } = req.body || {};
  if (!first_name || !last_name || !passport || !phone) {
    return res.status(400).json({ error: 'First name, last name, passport and phone are required' });
  }
  try {
    const info = db.prepare(`
      INSERT INTO guests (first_name, last_name, passport, phone, email, address)
      VALUES (?,?,?,?,?,?)
    `).run(first_name.trim(), last_name.trim(), passport.trim(), phone.trim(), email.trim(), address.trim());
    res.status(201).json(db.prepare('SELECT * FROM guests WHERE id = ?').get(info.lastInsertRowid));
  } catch (e) {
    if (String(e).includes('UNIQUE')) return res.status(409).json({ error: 'Passport number already registered' });
    res.status(500).json({ error: 'Could not create guest' });
  }
});

// PUT /api/guests/:id — admin + receptionist
router.put('/:id', STAFF, (req, res) => {
  const guest = db.prepare('SELECT * FROM guests WHERE id = ?').get(req.params.id);
  if (!guest) return res.status(404).json({ error: 'Guest not found' });

  const { first_name, last_name, passport, phone, email, address } = req.body || {};
  try {
    db.prepare(`
      UPDATE guests SET first_name=?, last_name=?, passport=?, phone=?, email=?, address=? WHERE id=?
    `).run(
      (first_name ?? guest.first_name).trim(),
      (last_name ?? guest.last_name).trim(),
      (passport ?? guest.passport).trim(),
      (phone ?? guest.phone).trim(),
      (email ?? guest.email).trim(),
      (address ?? guest.address).trim(),
      req.params.id
    );
    res.json(db.prepare('SELECT * FROM guests WHERE id = ?').get(req.params.id));
  } catch (e) {
    if (String(e).includes('UNIQUE')) return res.status(409).json({ error: 'Passport number already registered' });
    res.status(500).json({ error: 'Could not update guest' });
  }
});

// DELETE /api/guests/:id — admin only
router.delete('/:id', authorize('admin'), (req, res) => {
  const linked = db.prepare('SELECT COUNT(*) c FROM bookings WHERE guest_id = ?').get(req.params.id).c;
  if (linked) return res.status(409).json({ error: 'Cannot delete a guest who has bookings' });

  const info = db.prepare('DELETE FROM guests WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Guest not found' });
  res.json({ ok: true });
});

module.exports = router;
