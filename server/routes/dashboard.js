'use strict';

const express = require('express');
const db = require('../db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// GET /api/dashboard/stats
router.get('/stats', (req, res) => {
  const roomsByStatus = db.prepare('SELECT status, COUNT(*) c FROM rooms GROUP BY status').all();
  const statusMap = { available: 0, occupied: 0, cleaning: 0, maintenance: 0 };
  for (const r of roomsByStatus) statusMap[r.status] = r.c;

  const totalRooms = db.prepare('SELECT COUNT(*) c FROM rooms').get().c;
  const totalGuests = db.prepare('SELECT COUNT(*) c FROM guests').get().c;
  const activeBookings = db.prepare(
    "SELECT COUNT(*) c FROM bookings WHERE status IN ('confirmed','checked_in')"
  ).get().c;
  const revenue = db.prepare(
    "SELECT COALESCE(SUM(total_amount),0) s FROM bookings WHERE payment_status = 'paid'"
  ).get().s;

  const occupancy = totalRooms ? Math.round((statusMap.occupied / totalRooms) * 100) : 0;

  const roomTypes = db.prepare('SELECT type, COUNT(*) c FROM rooms GROUP BY type ORDER BY c DESC').all();

  const recentBookings = db.prepare(`
    SELECT b.id, b.check_in, b.check_out, b.status, b.payment_status, b.total_amount,
           g.first_name, g.last_name, r.number AS room_number
    FROM bookings b
    JOIN guests g ON g.id = b.guest_id
    JOIN rooms  r ON r.id = b.room_id
    ORDER BY b.created_at DESC LIMIT 5
  `).all();

  res.json({
    totals: { rooms: totalRooms, guests: totalGuests, activeBookings, revenue, occupancy },
    roomStatus: statusMap,
    roomTypes,
    recentBookings,
  });
});

module.exports = router;
