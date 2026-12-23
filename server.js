import path from 'node:path';
import { fileURLToPath } from 'node:url';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { connectDatabase, disconnectDatabase, isMongoConnected } from './src/config/db.js';
import { env } from './src/config/env.js';
import { initStore } from './src/data/store.js';
import { errorHandler, notFoundHandler } from './src/middleware/errorHandler.js';
import { apiLimiter } from './src/middleware/rateLimit.js';
import adminRoutes from './src/routes/adminRoutes.js';
import authRoutes from './src/routes/authRoutes.js';
import contactRoutes from './src/routes/contactRoutes.js';
import galleryRoutes from './src/routes/galleryRoutes.js';
import membershipRoutes from './src/routes/membershipRoutes.js';
import planRoutes from './src/routes/planRoutes.js';
import programRoutes from './src/routes/programRoutes.js';
import statsRoutes from './src/routes/statsRoutes.js';
import trainerRoutes from './src/routes/trainerRoutes.js';

const app = express();

// Trust first proxy when deployed behind Nginx/Render/Railway/Vercel
app.set('trust proxy', 1);

// Security HTTP headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Explicit CORS origin allowlist (plus project preview Vercel URLs for tam933's projects and localhost in dev)
const isLocalDevOrigin = (origin) =>
  !env.isProd && /^https?:\/\/(localhost|127\.0\.0\.1|\[\::1\])(:\d+)?$/i.test(origin);

const isAllowedProjectOrigin = (origin) =>
  origin === 'https://arenaclient-three.vercel.app' ||
  /^https:\/\/[a-z0-9-]+-tam933s-projects\.vercel\.app$/i.test(origin);

app.use(
  cors({
    origin(origin, callback) {
      const normalized = origin ? origin.replace(/\/+$/, '') : '';
      if (
        !normalized ||
        env.allowedOrigins.includes(normalized) ||
        isAllowedProjectOrigin(normalized) ||
        isLocalDevOrigin(normalized)
      ) {
        return callback(null, true);
      }
      const corsErr = new Error(`Origin not allowed by CORS: ${origin}`);
      corsErr.statusCode = 403;
      return callback(corsErr);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// Serve safely uploaded gallery images
app.use('/uploads', express.static(env.uploadsDir, { fallthrough: true, index: false }));

let initPromise = null;

export async function ensureInitialized() {
  if (!initPromise) {
    initPromise = (async () => {
      await connectDatabase();
      await initStore();
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

// Root status route for quick deployment verification
app.get('/', (_req, res) => {
  res.json({
    success: true,
    service: 'HomieArena API',
    status: 'ok',
    health: '/api/health',
  });
});

// Global rate limit for API routes
app.use('/api', apiLimiter);

// Ensure database & store are initialized (essential for Vercel serverless cold starts)
app.use('/api', async (_req, _res, next) => {
  try {
    await ensureInitialized();
    return next();
  } catch (err) {
    return next(err);
  }
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    service: 'HomieArena API',
    status: 'ok',
    storage: isMongoConnected() ? 'mongodb' : 'local-json',
    timestamp: new Date().toISOString(),
  });
});

// Modular API routes
app.use('/api/auth', authRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/programs', programRoutes);
app.use('/api/plans', planRoutes);
app.use('/api/trainers', trainerRoutes);
app.use('/api/gallery', galleryRoutes);
app.use('/api/memberships', membershipRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/admin', adminRoutes);

// Express 5 safe 404 & error handlers
app.use(notFoundHandler);
app.use(errorHandler);

let server;

async function startServer() {
  await ensureInitialized();

  server = app.listen(env.port, () => {
    console.log(`[HomieArena] Secure API listening on http://localhost:${env.port} (${env.nodeEnv})`);
  });
}

async function shutdown(signal) {
  console.log(`\n[HomieArena] Received ${signal}. Shutting down gracefully...`);
  if (server) {
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  } else {
    process.exit(0);
  }
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (!env.isVercel && isMainModule) {
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));

  startServer().catch((err) => {
    console.error('[HomieArena] Fatal startup error:', err);
    process.exit(1);
  });
}

export default app;
