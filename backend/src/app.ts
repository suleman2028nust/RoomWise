import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { config } from './config.js';
import { designRouter } from './routes/design.js';
import { speechRouter } from './routes/speech.js';

export function createApp() {
  const app = express();
  const onVercel = process.env.VERCEL === '1';
  if (onVercel) app.set('trust proxy', 1);

  // ── Security Hardening ──────────────────────────────────────────────────────
  app.disable('x-powered-by');

  // Simple security headers
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    next();
  });

  // ── CORS ────────────────────────────────────────────────────────────────────
  app.use(
    cors({
      origin: (origin, callback) => {
        // Vercel only grants browser access to the configured frontend.
        if (onVercel) {
          callback(null, !origin || origin === config.frontendOrigin);
          return;
        }
        callback(null, !origin || origin === config.frontendOrigin ||
          /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(origin));
      },
      credentials: true,
      methods: ['GET', 'POST', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    }),
  );

  // Four 5 MiB references grow to 26.7 MiB after base64 encoding.
  app.use(express.json({ limit: '28mb' }));

  // Handle JSON parsing errors cleanly
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof Error && 'status' in err && err.status === 413) {
      res.status(413).json({ error: 'Request too large. Reduce the size of your reference images.' });
      return;
    }
    if (err instanceof SyntaxError && 'status' in err && (err as { status: number }).status === 400) {
      res.status(400).json({ error: 'Malformed JSON request body' });
      return;
    }
    next(err);
  });

  // ── IP rate limiter ─────────────────────────────────────────────────────────
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: config.rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests – please wait a moment and try again.' },
  });
  app.use('/api/design', limiter);
  app.use('/api/speech', rateLimit({windowMs: 60_000, max: 60}), speechRouter);

  // ── Health check ────────────────────────────────────────────────────────────
  app.get('/api/health', (_req, res) => {
    const activeModel =
      config.aiProvider === 'groq'
        ? config.groqModel
        : 'RoomWise Deterministic Engine';
    res.json({
      status: 'ok',
      provider: config.aiProvider,
      model: activeModel,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    });
  });

  // ── Routes ──────────────────────────────────────────────────────────────────
  app.use('/api/design', designRouter);

  // ── 404 Not Found ───────────────────────────────────────────────────────────
  app.use((_req, res) => {
    res.status(404).json({ error: 'Resource not found' });
  });

  // ── Global error handler (never leak stack traces or env variables) ─────────
  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[server:error]', err instanceof Error ? err.message : err);
    res.status(500).json({
      error: 'An internal server error occurred',
      message: config.nodeEnv === 'development' && err instanceof Error ? err.message : undefined,
    });
  });

  return app;
}

// Vercel invokes Express directly. The local listener lives in server.ts.
export default createApp();
