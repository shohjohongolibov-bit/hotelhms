'use strict';

const jwt = require('jsonwebtoken');

// In a production deployment this secret would come from an environment
// variable. It is hard-coded here only so the project runs out-of-the-box.
const JWT_SECRET = process.env.JWT_SECRET || 'grandstay-hms-secret-key-2026';
const TOKEN_TTL = '12h';

function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, fullName: user.full_name },
    JWT_SECRET,
    { expiresIn: TOKEN_TTL }
  );
}

// Verifies the Bearer token and attaches req.user.
function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Authentication required' });

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}

// Restricts a route to the given roles.
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'You do not have permission for this action' });
    }
    next();
  };
}

module.exports = { signToken, authenticate, authorize, JWT_SECRET };
