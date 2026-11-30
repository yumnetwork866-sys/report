const crypto = require('crypto');
const { expandLegacyPermissions, normalizePermissions, ALL_PERMISSIONS } = require('./permissions');

const getSessionSecret = () => {
  if (!process.env.SESSION_SECRET) {
    throw new Error('SESSION_SECRET must be set in .env');
  }

  return process.env.SESSION_SECRET;
};

const sign = (value) => crypto.createHmac('sha256', getSessionSecret()).update(value).digest('base64url');

const getPasswordVersion = (user) => {
  const passwordMaterial = typeof user?.password_hash === 'string' ? user.password_hash : '';
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`pw:${passwordMaterial}`)
    .digest('base64url')
    .slice(0, 16);
};

const createSessionToken = (user, permissions = []) => {
  const payload = Buffer.from(JSON.stringify({
    sub: user.id,
    role: user.role,
    permissions: Array.isArray(permissions) ? permissions : [],
    pwv: getPasswordVersion(user),
  })).toString('base64url');
  return `${payload}.${sign(payload)}`;
};

const requireAdmin = async (req, res, next) => {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  const [payload, signature] = String(token || '').split('.');

  if (!payload || !signature || signature.length !== sign(payload).length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(sign(payload)))) {
    return res.status(401).json({ message: 'Authentication is required' });
  }

  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const hasExpiration = session.exp !== undefined && session.exp !== null;
    if (
      typeof session.role !== 'string'
      || !Number.isInteger(session.sub)
      || (hasExpiration && (!Number.isFinite(session.exp) || session.exp < Date.now()))
    ) {
      return res.status(401).json({ message: 'Session is invalid or expired' });
    }
    req.session = session;
  } catch {
    return res.status(401).json({ message: 'Session is invalid' });
  }

  try {
    const { User, Role } = require('../models');
    const user = await User.findByPk(req.session.sub, { attributes: ['id', 'role', 'is_active', 'password_hash'] });
    if (!user || user.is_active === false) {
      return res.status(401).json({ message: 'Session is no longer valid' });
    }
    if (typeof req.session.pwv === 'string' && req.session.pwv !== getPasswordVersion(user)) {
      return res.status(401).json({ message: 'Session is no longer valid' });
    }
    const role = await Role.findByPk(user.role);
    req.session.role = user.role;
    req.session.permissions = user.role === 'admin' ? ALL_PERMISSIONS : normalizePermissions(role?.permissions);
    res.set('X-Session-Access', JSON.stringify({ role: req.session.role, permissions: req.session.permissions }));
  } catch (error) {
    return next(error);
  }
  return next();
};

const requirePermission = (permission) => (req, res, next) => {
  const session = req.session;
  if (!session) {
    return res.status(401).json({ message: 'Authentication is required' });
  }
  if (session.role === 'admin') {
    return next();
  }
  if (expandLegacyPermissions(session.permissions).includes(permission)) {
    return next();
  }
  return res.status(403).json({ message: 'Không có quyền truy cập' });
};

const requireAnyPermission = (permissions) => (req, res, next) => {
  const session = req.session;
  if (!session) return res.status(401).json({ message: 'Authentication is required' });
  if (session.role === 'admin') return next();
  const effectivePermissions = expandLegacyPermissions(session.permissions);
  if (permissions.some((permission) => effectivePermissions.includes(permission))) return next();
  return res.status(403).json({ message: 'Không có quyền truy cập' });
};

module.exports = { createSessionToken, requireAdmin, requirePermission, requireAnyPermission };
