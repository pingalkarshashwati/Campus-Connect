import type { Request, Response, NextFunction } from 'express';
import { AppError } from '../utils/errors.js';
import { config } from '../config.js';

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

export function errorHandler(
  err: Error & { code?: string; status?: number },
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
    return;
  }

  // Handle common PostgreSQL error codes cleanly
  if (err.code === '23505') {
    res.status(409).json({ error: 'A record with that unique value already exists.' });
    return;
  }
  if (err.code === '22P02') {
    res.status(400).json({ error: 'Invalid identifier format.' });
    return;
  }
  if (err.code === '23503') {
    res.status(400).json({ error: 'Referenced record does not exist.' });
    return;
  }
  if (err.code === '23514') {
    res.status(400).json({ error: 'Value violates database constraint.' });
    return;
  }

  if (err.name === 'SyntaxError' && err.status === 400) {
    res.status(400).json({ error: 'Malformed JSON request body.' });
    return;
  }

  if (!config.isTest) {
    console.error('[server error]', err);
  }

  res.status(500).json({
    error: config.isProd ? 'Internal server error.' : err.message || 'Internal server error.',
  });
}
