import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { connectDB, getDbStatus } from './backend/config/db.ts';
import adminRoutes from './backend/routes/adminRoutes.ts';
import aiRoutes from './backend/routes/aiRoutes.ts';
import authRoutes from './backend/routes/authRoutes.ts';
import bookingRoutes from './backend/routes/bookingRoutes.ts';
import hotelRoutes from './backend/routes/hotelRoutes.ts';
import loyaltyRoutes from './backend/routes/loyaltyRoutes.ts';
import staffRoutes from './backend/routes/staffRoutes.ts';

async function bootstrap() {
  const dbInfo = await connectDB();
  console.log(`[InnReservaa] Database mode: ${dbInfo.mode} — ${dbInfo.message}`);

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Ensure uploads folder exists and serve safely without directory traversal
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/uploads', express.static(uploadsDir, { fallthrough: false, index: false }));

  // Health & platform info
  app.get('/api/health', (_req, res) => {
    res.json({
      app: 'InnReservaa',
      status: 'ok',
      database: getDbStatus(),
      timestamp: new Date().toISOString(),
    });
  });

  // Mount modular REST APIs
  app.use('/api/auth', authRoutes);
  app.use('/api/hotels', hotelRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/loyalty', loyaltyRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/ai', aiRoutes);

  // Unknown API route handler
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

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

  // Centralized error handler (including Multer file upload validation errors)
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[InnReservaa Server Error]', err.message);
    res.status(400).json({ error: err.message || 'Unexpected server error.' });
  });

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`[InnReservaa] Server running at http://localhost:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[InnReservaa] Failed to start server:', err);
  process.exit(1);
});
