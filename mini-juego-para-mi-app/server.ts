import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  completeOfficialMatch,
  getLeaderboard,
  getOrCreateUser,
  getUserDashboard,
  startOfficialMatch,
  updateUserDisplayName,
} from './src/db/repository.ts';
import { getArgentinaDateKey, getNextArgentinaMidnightMs } from './src/game/constants.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const app = express();

app.use(express.json({ limit: '128kb' }));

// Public daily challenge metadata (UTC-3 Argentina)
app.get('/api/daily/info', (_req, res) => {
  const now = new Date();
  res.json({
    challengeDate: getArgentinaDateKey(now),
    nextResetMs: getNextArgentinaMidnightMs(now),
    serverTimeMs: now.getTime(),
    timezone: 'UTC-3',
  });
});

// Public competitive leaderboards (daily / weekly / all)
app.get('/api/leaderboard', optionalAuth, async (req: AuthRequest, res) => {
  const rawPeriod = String(req.query['period'] ?? 'daily');
  const period: 'daily' | 'weekly' | 'all' =
    rawPeriod === 'weekly' || rawPeriod === 'all' ? rawPeriod : 'daily';
  try {
    const entries = await getLeaderboard(period, req.user?.uid);
    res.json({
      period,
      challengeDate: getArgentinaDateKey(),
      entries,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'No se pudo cargar el ranking.';
    res.status(500).json({ error: message });
  }
});

// Authenticated player dashboard, profile, history & today's status
app.get('/api/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.user!;
    await getOrCreateUser(
      user.uid,
      user.email ?? '',
      user.name ?? null,
      user.picture ?? null,
    );
    const dashboard = await getUserDashboard(user.uid);
    res.json(dashboard);
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Error al obtener tu perfil.';
    res.status(500).json({ error: message });
  }
});

// Update player display name
app.patch('/api/me/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rawName = String((req.body as { displayName?: unknown })?.displayName ?? '');
    const updated = await updateUserDisplayName(req.user!.uid, rawName);
    if (!updated) {
      res.status(404).json({ error: 'Perfil no encontrado.' });
      return;
    }
    res.json({ displayName: updated.displayName });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'No se pudo actualizar el perfil.';
    res.status(400).json({ error: message });
  }
});

// Lock in and start today's single official match
app.post('/api/match/start', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.user!;
    await getOrCreateUser(
      user.uid,
      user.email ?? '',
      user.name ?? null,
      user.picture ?? null,
    );
    const started = await startOfficialMatch(user.uid);
    if (started.alreadyExists) {
      res.status(409).json({
        error:
          started.status === 'COMPLETED'
            ? 'Ya completaste el desafío oficial de hoy.'
            : 'Ya iniciaste tu desafío oficial de hoy y no puede reiniciarse.',
        status: started.status,
      });
      return;
    }
    res.status(201).json({
      matchId: started.matchId,
      challengeDate: started.challengeDate,
      startedAtMs: started.startedAtMs,
    });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'No se pudo iniciar la partida.';
    res.status(500).json({ error: message });
  }
});

// Authoritative completion & server replay verification
app.post('/api/match/complete', requireAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body as {
      matchId?: unknown;
      events?: unknown;
      clientDurationMs?: unknown;
      extraLifeUsed?: unknown;
    };
    const matchId = Number(body?.matchId);
    if (!Number.isInteger(matchId) || matchId <= 0) {
      res.status(400).json({ error: 'Identificador de partida inválido.' });
      return;
    }
    const clientDurationMs = Number(body?.clientDurationMs ?? 0);
    const outcome = await completeOfficialMatch(
      req.user!.uid,
      matchId,
      body?.events,
      Number.isFinite(clientDurationMs) ? clientDurationMs : 0,
      Boolean(body?.extraLifeUsed),
    );
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }
    res.json(outcome.result);
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Error al validar la partida.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Pesca en Golfo San Matías server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
