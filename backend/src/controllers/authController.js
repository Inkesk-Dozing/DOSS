import { v4 as uuidv4 } from 'uuid';
import { clusterEvents } from '../events/clusterEvents.js';
import {
  createAccessToken,
  createRefreshToken,
  hashPassword,
  verifyPassword,
  verifyRefreshToken,
} from '../middleware/auth.js';

export function createAuthController(store, jwtSecret) {
  const logAction = async (actorId, actorEmail, action, resource, details) => {
    const entry = {
      id: uuidv4(),
      actor_id: actorId,
      actor_email: actorEmail,
      action,
      resource,
      details,
      created_at: new Date().toISOString(),
    };
    await store.appendAuditLog(entry);
    clusterEvents.emit('audit:new', entry);
  };

  return {
    async register(req, res) {
      try {
        const { email, full_name, password } = req.body ?? {};
        if (!email || typeof email !== 'string' || !password || String(password).length < 6) {
          res.status(400).json({
            success: false,
            message: 'Valid email and password (min 6 chars) required',
          });
          return;
        }

        const passwordHash = await hashPassword(String(password));
        const user = {
          id: uuidv4(),
          email: email.trim().toLowerCase(),
          full_name: String(full_name || 'Cloud User').trim(),
          password_hash: passwordHash,
          role: 'user',
          quota_bytes: 1024 * 1024 * 1024,
          created_at: new Date().toISOString(),
        };

        const created = await store.createUser(user);
        await store
          .createBucket({
            id: uuidv4(),
            owner_id: created.id,
            name: 'personal',
            visibility: 'private',
            created_at: new Date().toISOString(),
          })
          .catch(() => {});

        const token = createAccessToken(created.id, created.email, created.role, jwtSecret);
        const refresh_token = createRefreshToken(created.id, jwtSecret);
        await store.saveRefreshToken(created.id, refresh_token);
        await logAction(
          created.id,
          created.email,
          'USER_REGISTER',
          created.id,
          'Registered new user account'
        );

        res.status(201).json({
          success: true,
          message: 'User registered successfully',
          data: {
            token,
            refresh_token,
            user: {
              id: created.id,
              email: created.email,
              full_name: created.full_name,
              role: created.role,
              quota_bytes: created.quota_bytes,
            },
          },
        });
      } catch (err) {
        res.status(409).json({ success: false, message: err?.message || 'Registration failed' });
      }
    },

    async login(req, res) {
      const { email, password } = req.body ?? {};
      if (!email || !password) {
        res.status(400).json({ success: false, message: 'Email and password required' });
        return;
      }

      const user = await store.findUserByEmail(String(email).trim());
      if (!user || !(await verifyPassword(String(password), user.password_hash))) {
        res.status(401).json({ success: false, message: 'Invalid email or password' });
        return;
      }

      const token = createAccessToken(user.id, user.email, user.role, jwtSecret);
      const refresh_token = createRefreshToken(user.id, jwtSecret);
      await store.saveRefreshToken(user.id, refresh_token);
      await logAction(user.id, user.email, 'USER_LOGIN', user.id, 'Authenticated via password');

      res.json({
        success: true,
        message: 'Login successful',
        data: {
          token,
          refresh_token,
          user: {
            id: user.id,
            email: user.email,
            full_name: user.full_name,
            role: user.role,
            quota_bytes: user.quota_bytes,
          },
        },
      });
    },

    async refresh(req, res) {
      const { refresh_token } = req.body ?? {};
      if (!refresh_token || typeof refresh_token !== 'string') {
        res.status(400).json({ success: false, message: 'refresh_token is required' });
        return;
      }
      try {
        const { sub } = verifyRefreshToken(refresh_token, jwtSecret);
        const valid = await store.hasRefreshToken(sub, refresh_token);
        if (!valid) {
          res.status(401).json({ success: false, message: 'Refresh token revoked' });
          return;
        }
        const user = await store.findUserById(sub);
        if (!user) {
          res.status(401).json({ success: false, message: 'User not found' });
          return;
        }
        const token = createAccessToken(user.id, user.email, user.role, jwtSecret);
        res.json({
          success: true,
          message: 'Access token refreshed',
          data: { token },
        });
      } catch {
        res.status(401).json({ success: false, message: 'Invalid or expired refresh token' });
      }
    },

    async logout(req, res) {
      const { refresh_token } = req.body ?? {};
      await store.revokeRefreshToken(
        req.user.id,
        typeof refresh_token === 'string' ? refresh_token : undefined
      );
      await logAction(req.user.id, req.user.email, 'USER_LOGOUT', req.user.id, 'Revoked refresh token');
      res.json({ success: true, message: 'Logged out successfully' });
    },

    async getMe(req, res) {
      const user = await store.findUserById(req.user.id);
      if (!user) {
        res.status(404).json({ success: false, message: 'User not found' });
        return;
      }
      const usage = await store.getUsageDashboard(user.id);
      res.json({
        success: true,
        message: 'Profile retrieved',
        data: {
          id: user.id,
          email: user.email,
          full_name: user.full_name,
          role: user.role,
          quota_bytes: user.quota_bytes,
          used_bytes: usage.used_bytes,
          created_at: user.created_at,
        },
      });
    },
  };
}
