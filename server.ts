import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import { ensureDbConnected, closeDbConnection, getDbConnectionInfo } from './server/db.ts';
import { seedIfEmpty } from './server/seed.ts';
import authRoutes from './server/routes/auth.ts';
import masterRoutes from './server/routes/master.ts';
import uploadRoutes from './server/routes/uploads.ts';
import reportRoutes from './server/routes/reports.ts';
import incidentRoutes from './server/routes/incidents.ts';
import workOrderRoutes from './server/routes/workOrders.ts';
import dashboardRoutes from './server/routes/dashboard.ts';
import publicRoutes from './server/routes/public.ts';

const PORT = Number(process.env.PORT) || 3000;
const app = express();

app.set('trust proxy', 1);
app.use(cors({ origin: true, credentials: false }));
app.use(express.json({ limit: '2mb' }));

let dbReady = false;
let dbInitError: string | null = null;

const dbBootstrapPromise = ensureDbConnected()
  .then(async () => {
    await seedIfEmpty();
    dbReady = true;
    console.log(
      `[InfraCare] MongoDB ready (db: ${mongoose.connection.name}, host: ${mongoose.connection.host})`
    );
  })
  .catch((err) => {
    dbInitError = err instanceof Error ? err.message : String(err);
    console.error('[InfraCare] MongoDB initialization failed:', err);
  });

app.get('/api/health', (_req, res) => {
  const info = getDbConnectionInfo();
  res.json({
    status: dbReady ? 'ok' : dbInitError ? 'error' : 'initializing',
    database: 'mongodb',
    mode: info.mode,
    notice: info.notice,
    error: dbInitError,
  });
});

// Ensure MongoDB connection completes before handling any /api route
app.use('/api', async (_req, res, next) => {
  if (!dbReady) {
    try {
      await dbBootstrapPromise;
    } catch {
      res.status(503).json({ error: 'Cơ sở dữ liệu MongoDB đang khởi tạo hoặc gặp sự cố.' });
      return;
    }
  }
  if (!dbReady) {
    res.status(503).json({ error: dbInitError || 'MongoDB chưa sẵn sàng.' });
    return;
  }
  next();
});

// Safe confined static serving for uploaded photos
const uploadsDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });
app.get('/uploads/:filename', (req, res) => {
  const safeName = path.basename(req.params.filename);
  const resolvedPath = path.resolve(uploadsDir, safeName);
  if (!resolvedPath.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'Không tìm thấy tệp đính kèm.' });
    return;
  }
  res.sendFile(resolvedPath);
});

app.use('/api/public', publicRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/master', masterRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/work-orders', workOrderRoutes);
app.use('/api', dashboardRoutes);

async function setupFrontendAndListen() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[InfraCare] Server listening on http://0.0.0.0:${PORT}`);
  });
}

setupFrontendAndListen().catch((err) => {
  console.error('[InfraCare] Failed to start server:', err);
  process.exit(1);
});

const handleShutdown = async () => {
  try {
    await closeDbConnection();
  } catch {
    // Ignore close errors during shutdown
  }
  process.exit(0);
};

process.on('SIGINT', handleShutdown);
process.on('SIGTERM', handleShutdown);
