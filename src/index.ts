import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { authRouter }   from './routes/auth';
import { imagesRouter } from './routes/images';
import { faviconRouter } from './routes/favicon';

const app  = express();
const PORT = process.env.PORT ?? 3001;

// ── CORS ──────────────────────────────────────────────────────────────────────
const allowedOrigins = [
  process.env.ADMIN_ORIGIN     ?? 'http://localhost:5173',
  process.env.PORTFOLIO_ORIGIN ?? 'http://localhost:3000',
];

app.use(
  cors({
    origin: (origin, cb) => {
      // Allow server-to-server calls (no origin) and listed origins
      if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
      cb(new Error(`CORS: Origin ${origin} not allowed`));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/auth',    authRouter);
app.use('/api/images',  imagesRouter);
app.use('/api/favicon', faviconRouter);

// ── Health ────────────────────────────────────────────────────────────────────
app.get('/health', (_req, res) => res.json({ status: 'ok', ts: new Date().toISOString() }));

// ── Start ─────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`✅  Energetic API running → http://localhost:${PORT}`);
});
