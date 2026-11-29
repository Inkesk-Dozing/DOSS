import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

export async function hashPassword(password) {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

export function createAccessToken(userId, email, role, secret) {
  return jwt.sign({ sub: userId, email, role, type: 'access' }, secret, { expiresIn: '1h' });
}

export function createRefreshToken(userId, secret) {
  return jwt.sign({ sub: userId, type: 'refresh' }, secret, { expiresIn: '7d' });
}

export function verifyRefreshToken(token, secret) {
  const decoded = jwt.verify(token, secret);
  if (decoded.type !== 'refresh') {
    throw new Error('Invalid refresh token');
  }
  return { sub: decoded.sub };
}

export function authenticate(secret) {
  return (req, res, next) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      res.status(401).json({ success: false, message: 'Missing or invalid Authorization header' });
      return;
    }
    const token = header.slice('Bearer '.length);
    try {
      const decoded = jwt.verify(token, secret);
      if (decoded.type && decoded.type !== 'access') {
        res.status(401).json({ success: false, message: 'Access token required' });
        return;
      }
      req.user = { id: decoded.sub, email: decoded.email, role: decoded.role };
      next();
    } catch {
      res.status(401).json({ success: false, message: 'Invalid or expired JWT' });
    }
  };
}

export function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ success: false, message: 'Admin privileges required for this action' });
    return;
  }
  next();
}

export function errorHandler(err, _req, res, _next) {
  const status = err?.status || 500;
  res.status(status).json({
    success: false,
    message: err?.message || 'Internal server error',
  });
}
