import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { PROJECT_ROOT, refreshOverdueBills } from './db.js';
import { seedDatabase } from './seed.js';

import authRoutes from './routes/auth.js';
import usersRoutes from './routes/users.js';
import roomsRoutes from './routes/rooms.js';
import applicationsRoutes from './routes/applications.js';
import occupancyRoutes from './routes/occupancy.js';
import billingRoutes from './routes/billing.js';
import maintenanceRoutes from './routes/maintenance.js';
import campusRoutes from './routes/campus.js';
import reportsRoutes from './routes/reports.js';
import dashboardRoutes from './routes/dashboard.js';

// Initialize schema and seed database on first launch
seedDatabase(false);
refreshOverdueBills();

// Periodic check every 6 hours for overdue bills (FR-36)
setInterval(() => {
  try {
    refreshOverdueBills();
  } catch {
    // non-fatal
  }
}, 1000 * 60 * 60 * 6);

const app = express();
const PORT = Number(process.env.PORT || 3001);

app.use(
  cors({
    origin: ['http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'DORMLINK API', time: new Date().toISOString() });
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/rooms', roomsRoutes);
app.use('/api/applications', applicationsRoutes);
app.use('/api/occupancy', occupancyRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/maintenance', maintenanceRoutes);
app.use('/api/campus', campusRoutes);
app.use('/api/reports', reportsRoutes);
app.use('/api/dashboard', dashboardRoutes);

// Serve production frontend build if present
const distDir = path.join(PROJECT_ROOT, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Global error handler
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[API ERROR]', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`DORMLINK API running on http://localhost:${PORT}`);
});
