'use strict';

const express = require('express');
const db = require('../db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

const STAFF = authorize('admin', 'receptionist'); // housekeepers excluded
const PAYMENTS = ['pending', 'paid', 'refunded'];
const STATUSES = ['confirmed', 'checked_in', 'checked_out', 'cancelled'];

const SELECT_JOINED = `
  SELECT b.*,
         g.first_name, g.last_name, g.passport,
         r.number AS room_number, r.type AS room_type, r.price AS room_price
  FROM bookings b
  JOIN guests g ON g.id = b.guest_id
  JOIN rooms  r ON r.id = b.room_id
`;

function nights(checkIn, checkOut) {
  const ms = new Date(checkOut) - new Date(checkIn);
  return Math.max(1, Math.round(ms / 86400000));
}

// GET /api/bookings?search=&status=&payment=
router.get('/', STAFF, (req, res) => {
  const { search = '', status = '', payment = '' } = req.query;
  const clauses = [];
  const params = {};

  if (search) {
    clauses.push('(g.first_name LIKE @q OR g.last_name LIKE @q OR r.number LIKE @q OR g.passport LIKE @q)');
    params.q = `%${search}%`;
  }
  if (status)  { clauses.push('b.status = @status');          params.status = status; }
  if (payment) { clauses.push('b.payment_status = @payment'); params.payment = payment; }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  res.json(db.prepare(`${SELECT_JOINED} ${where} ORDER BY b.check_in DESC`).all(params));
});

// GET /api/bookings/:id
router.get('/:id', STAFF, (req, res) => {
  const row = db.prepare(`${SELECT_JOINED} WHERE b.id = ?`).get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Booking not found' });
  res.json(row);
});

// POST /api/bookings — admin + receptionist
router.post('/', STAFF, (req, res) => {
  const {
    room_id, guest_id, check_in, check_out,
    payment_status = 'pending', status = 'confirmed',
    total_amount, notes = '',
  } = req.body || {};

  if (!room_id || !guest_id || !check_in || !check_out) {
    return res.status(400).json({ error: 'Room, guest, check-in and check-out are required' });
  }
  if (new Date(check_out) <= new Date(check_in)) {
    return res.status(400).json({ error: 'Check-out must be after check-in' });
  }
  if (!PAYMENTS.includes(payment_status) || !STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid status value' });
  }

  const room = db.prepare('SELECT * FROM rooms WHERE id = ?').get(room_id);
  const guest = db.prepare('SELECT id FROM guests WHERE id = ?').get(guest_id);
  if (!room)  return res.status(400).json({ error: 'Selected room does not exist' });
  if (!guest) return res.status(400).json({ error: 'Selected guest does not exist' });

  const amount = total_amount != null ? Number(total_amount) : room.price * nights(check_in, check_out);

  const tx = db.transaction(() => {
    const info = db.prepare(`
      INSERT INTO bookings (room_id, guest_id, check_in, check_out, total_amount, payment_status, status, notes)
      VALUES (?,?,?,?,?,?,?,?)
    `).run(room_id, guest_id, check_in, check_out, amount, payment_status, status, notes);

    if (status === 'checked_in') {
      db.prepare('UPDATE rooms SET status = ? WHERE id = ?').run('occupied', room_id);
    }
    return info.lastInsertRowid;
  });

  const id = tx();
  res.status(201).json(db.prepare(`${SELECT_JOINED} WHERE b.id = ?`).get(id));
});

// PUT /api/bookings/:id — admin + receptionist
router.put('/:id', STAFF, (req, res) => {
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found' });

  const {
    room_id = booking.room_id, guest_id = booking.guest_id,
    check_in = booking.check_in, check_out = booking.check_out,
    payment_status = booking.payment_status, status = booking.status,
    total_amount = booking.total_amount, notes = booking.notes,
  } = req.body || {};

  if (new Date(check_out) <= new Date(check_in)) {
    return res.status(400).json({ error: 'Check-out must be after check-in' });
  }
  if (!PAYMENTS.includes(payment_status) || !STATUSES.includes(status)) {
    return res.status(400).json({ error: 'Invalid status value' });
  }

  db.prepare(`
    UPDATE bookings
    SET room_id=?, guest_id=?, check_in=?, check_out=?, total_amount=?, payment_status=?, status=?, notes=?
    WHERE id=?
  `).run(room_id, guest_id, check_in, check_out, Number(total_amount), payment_status, status, notes, req.params.id);

  res.json(db.prepare(`${SELECT_JOINED} WHERE b.id = ?`).get(req.params.id));
});

// PATCH /api/bookings/:id/check-in
router.patch('/:id/check-in', STAFF, (req, res) => {
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found' });

  db.transaction(() => {
    db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run('checked_in', booking.id);
    db.prepare('UPDATE rooms SET status = ? WHERE id = ?').run('occupied', booking.room_id);
  })();

  res.json(db.prepare(`${SELECT_JOINED} WHERE b.id = ?`).get(booking.id));
});

// PATCH /api/bookings/:id/check-out
router.patch('/:id/check-out', STAFF, (req, res) => {
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(req.params.id);
  if (!booking) return res.status(404).json({ error: 'Booking not found' });

  db.transaction(() => {
    db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run('checked_out', booking.id);
    db.prepare('UPDATE rooms SET status = ? WHERE id = ?').run('cleaning', booking.room_id);
  })();

  res.json(db.prepare(`${SELECT_JOINED} WHERE b.id = ?`).get(booking.id));
});

// DELETE /api/bookings/:id — admin only
router.delete('/:id', authorize('admin'), (req, res) => {
  const info = db.prepare('DELETE FROM bookings WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Booking not found' });
  res.json({ ok: true });
});

module.exports = router;
