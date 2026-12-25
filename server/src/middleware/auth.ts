import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { query } from '../db/index.js';
import { unauthorized, forbidden } from '../utils/errors.js';

export type UserRole = 'student' | 'club_admin' | 'super_admin';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  department: string;
  graduationYear: number | null;
  bio: string;
  avatarColor: string;
  isActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

interface JwtPayload {
  sub: string;
  role: UserRole;
}

export function signToken(user: { id: string; role: UserRole }): string {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

async function resolveUserFromToken(token: string): Promise<AuthUser | null> {
  try {
    const payload = jwt.verify(token, config.jwtSecret) as JwtPayload;
    const result = await query<{
      id: string;
      email: string;
      full_name: string;
      role: UserRole;
      department: string;
      graduation_year: number | null;
      bio: string;
      avatar_color: string;
      is_active: boolean;
    }>(
      `SELECT id, email, full_name, role, department, graduation_year, bio, avatar_color, is_active
       FROM users WHERE id = $1`,
      [payload.sub]
    );
    const row = result.rows[0];
    if (!row || !row.is_active) return null;
    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      department: row.department,
      graduationYear: row.graduation_year,
      bio: row.bio,
      avatarColor: row.avatar_color,
      isActive: row.is_active,
    };
  } catch {
    return null;
  }
}

function extractToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    return next(unauthorized('Authentication token missing.'));
  }
  const user = await resolveUserFromToken(token);
  if (!user) {
    return next(unauthorized('Invalid, expired, or suspended account session.'));
  }
  req.user = user;
  next();
}

export async function optionalAuthenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractToken(req);
  if (token) {
    const user = await resolveUserFromToken(token);
    if (user) {
      req.user = user;
    }
  }
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(unauthorized());
    }
    if (!roles.includes(req.user.role)) {
      return next(forbidden('Insufficient role permissions for this resource.'));
    }
    next();
  };
}

export async function canManageClub(user: AuthUser, clubId: string): Promise<boolean> {
  if (user.role === 'super_admin') return true;
  if (user.role !== 'club_admin') return false;
  const res = await query<{ admin_id: string | null }>(
    `SELECT admin_id FROM clubs WHERE id = $1`,
    [clubId]
  );
  if (!res.rows[0]) return false;
  if (res.rows[0].admin_id === user.id) return true;
  // Also allow approved officers who hold club_admin role
  const officerRes = await query<{ id: string }>(
    `SELECT id FROM club_memberships WHERE club_id = $1 AND user_id = $2 AND role = 'officer' AND status = 'approved'`,
    [clubId, user.id]
  );
  return officerRes.rows.length > 0;
}

export async function getManagedClubIds(user: AuthUser): Promise<string[]> {
  if (user.role === 'super_admin') {
    const res = await query<{ id: string }>('SELECT id FROM clubs');
    return res.rows.map((r) => r.id);
  }
  const res = await query<{ id: string }>(
    `SELECT DISTINCT c.id
     FROM clubs c
     LEFT JOIN club_memberships cm ON cm.club_id = c.id AND cm.user_id = $1 AND cm.role = 'officer' AND cm.status = 'approved'
     WHERE c.admin_id = $1 OR cm.id IS NOT NULL`,
    [user.id]
  );
  return res.rows.map((r) => r.id);
}
