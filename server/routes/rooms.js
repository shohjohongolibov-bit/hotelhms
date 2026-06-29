'use strict';

const express = require('express');
const db = require('../db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

const ROOM_STATUSES = ['available', 'occupied', 'cleaning', 'maintenance'];

// GET /api/rooms?search=&status=&type=  — readable by all roles
router.get('/', (req, res) => {
  const { search = '', status = '', type = '' } = req.query;
  const clauses = [];
  const params = {};

  if (search) {
    clauses.push('(number LIKE @q OR type LIKE @q OR description LIKE @q)');
    params.q = `%${search}%`;
  }
  if (status) { clauses.push('status = @status'); params.status = status; }
  if (type)   { clauses.push('type = @type');     params.type = type; }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rooms = db.prepare(`SELECT * FROM rooms ${where} ORDER BY number ASC`).all(params);
  res.json(rooms);
});

// GET /api/rooms/:id — with active bookings
router.get('/:id', (req, res) => {
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id);
  if (!room) return res.status(404).json({ error: 'Room not found' });

  room.bookings = db.prepare(`
    SELECT b.*, g.first_name, g.last_name
    FROM bookings b JOIN guests g ON g.id = b.guest_id
    WHERE b.room_id = ? ORDER BY b.check_in DESC
  `).all(req.params.id);

  res.json(room);
});

// POST /api/rooms — admin only
router.post('/', authorize('admin'), (req, res) => {
  const { number, type, price, capacity, status = 'available', description = '' } = req.body || {};
  if (!number || !type || price == null || capacity == null) {
    return res.status(400).json({ error: 'Number, type, price and capacity are required' });
  }
  if (!ROOM_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid room status' });
  }
  try {
    const info = db.prepare(`
      INSERT INTO rooms (number, type, price, capacity, status, description)
      VALUES (?,?,?,?,?,?)
    `).run(number.trim(), type.trim(), Number(price), Number(capacity), status, description);
    res.status(201).json(db.prepare('SELECT * FROM rooms WHERE id = ?').get(info.lastInsertRowid));
  } catch (e) {
    if (String(e).includes('UNIQUE')) return res.status(409).json({ error: 'Room number already exists' });
    res.status(500).json({ error: 'Could not create room' });
  }
});

// PUT /api/rooms/:id — admin only
router.put('/:id', authorize('admin'), (req, res) => {
  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id);
  if (!room) return res.status(404).json({ error: 'Room not found' });

  const { number, type, price, capacity, status, description } = req.body || {};
  if (status && !ROOM_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid room status' });
  }
  try {
    db.prepare(`
      UPDATE rooms SET number=?, type=?, price=?, capacity=?, status=?, description=? WHERE id=?
    `).run(
      (number ?? room.number).trim(),
      (type ?? room.type).trim(),
      price == null ? room.price : Number(price),
      capacity == null ? room.capacity : Number(capacity),
      status ?? room.status,
      description ?? room.description,
      req.params.id
    );
    res.json(db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id));
  } catch (e) {
    if (String(e).includes('UNIQUE')) return res.status(409).json({ error: 'Room number already exists' });
    res.status(500).json({ error: 'Could not update room' });
  }
});

// PATCH /api/rooms/:id/status — admin, housekeeper, receptionist
router.patch('/:id/status', authorize('admin', 'housekeeper', 'receptionist'), (req, res) => {
  const { status } = req.body || {};
  if (!ROOM_STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid room status' });
  }
  const info = db.prepare('UPDATE rooms SET status = ? WHERE id = ?').run(status, req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Room not found' });
  res.json(db.prepare('SELECT * FROM rooms WHERE id = ?').get(req.params.id));
});

// DELETE /api/rooms/:id — admin only
router.delete('/:id', authorize('admin'), (req, res) => {
  const linked = db.prepare('SELECT COUNT(*) c FROM bookings WHERE room_id = ?').get(req.params.id).c;
  if (linked) return res.status(409).json({ error: 'Cannot delete a room that has bookings' });

  const info = db.prepare('DELETE FROM rooms WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Room not found' });
  res.json({ ok: true });
});

module.exports = router;
