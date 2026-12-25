import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root .env if present, then server/.env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const nodeEnv = process.env.NODE_ENV || 'development';
const rawSecret = process.env.JWT_SECRET;

if (nodeEnv === 'production' && (!rawSecret || rawSecret.length < 24)) {
  throw new Error('JWT_SECRET must be set to a strong value (at least 24 chars) in production.');
}

export const config = {
  nodeEnv,
  isProd: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT || 5000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  dbDriver: (process.env.DB_DRIVER || 'postgres').toLowerCase() as 'postgres' | 'pglite',
  databaseUrl:
    process.env.DATABASE_URL ||
    'postgresql://campusconnect:campusconnect_dev_password@localhost:5432/campusconnect',
  pgliteDataDir: process.env.PGLITE_DATA_DIR || path.resolve(__dirname, '../../data/pglite'),
  jwtSecret: rawSecret || 'campusconnect-local-dev-secret-change-me-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  autoMigrate: process.env.AUTO_MIGRATE === 'true',
};
