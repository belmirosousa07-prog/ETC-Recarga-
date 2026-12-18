import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const PRIMARY_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'belmiro.sousa.07@gmail.com')
  .trim()
  .toLowerCase();

const SESSION_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours
const RATE_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILED_ATTEMPTS = 5;

interface ClaimedCredentials {
  passwordSalt: string;
  passwordHash: string;
  codeSalt: string;
  codeHash: string;
  claimedAt: string;
}

interface AdminSession {
  id: string;
  tokenHash: string;
  email: string;
  ip: string;
  userAgent: string;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: number;
  revoked: boolean;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

// In-memory store (env secrets always take priority over one-time claimed credentials)
let claimedCredentials: ClaimedCredentials | null = null;
const sessions = new Map<string, AdminSession>();
const rateBuckets = new Map<string, RateBucket>();

function hasEnvCredentials(): boolean {
  return Boolean(
    process.env.ADMIN_PASSWORD &&
      process.env.ADMIN_PASSWORD.trim().length >= 6 &&
      process.env.ADMIN_ACCESS_CODE &&
      process.env.ADMIN_ACCESS_CODE.trim().length >= 4
  );
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function safeEqualText(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const hashB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashSecret(secret: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(secret, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyScrypt(secret: string, salt: string, storedHex: string): boolean {
  const derived = crypto.scryptSync(secret, salt, 64);
  const stored = Buffer.from(storedHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim().slice(0, 64);
  }
  return (req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

function getRateKey(ip: string, email: string): string {
  return `${ip}::${email.toLowerCase().slice(0, 120)}`;
}

function checkRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (bucket.count >= MAX_FAILED_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((bucket.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfterSec: 0 };
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    bucket.count += 1;
    rateBuckets.set(key, bucket);
  }
}

function clearRateLimit(key: string): void {
  rateBuckets.delete(key);
}

function pruneExpiredSessions(): void {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (session.expiresAt <= now) {
      sessions.delete(id);
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length >= 20 ? token : null;
}

interface AuthedRequest extends Request {
  adminSession?: AdminSession;
}

function requireMasterSession(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): void {
  pruneExpiredSessions();
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Sessão administrativa ausente ou inválida.' });
    return;
  }
  const tokenHash = sha256Hex(token);
  let found: AdminSession | undefined;
  for (const session of sessions.values()) {
    if (
      !session.revoked &&
      session.expiresAt > Date.now() &&
      safeEqualText(session.tokenHash, tokenHash)
    ) {
      found = session;
      break;
    }
  }
  if (!found) {
    res.status(401).json({ error: 'Sessão administrativa expirada ou encerrada remotamente.' });
    return;
  }
  found.lastSeenAt = new Date().toISOString();
  req.adminSession = found;
  next();
}

function issueSession(email: string, req: Request): { token: string; session: AdminSession } {
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const id = crypto.randomBytes(12).toString('hex');
  const nowIso = new Date().toISOString();
  const session: AdminSession = {
    id,
    tokenHash: sha256Hex(rawToken),
    email,
    ip: getClientIp(req),
    userAgent: String(req.headers['user-agent'] || 'Navegador desconhecido').slice(0, 180),
    createdAt: nowIso,
    lastSeenAt: nowIso,
    expiresAt: Date.now() + SESSION_TTL_MS,
    revoked: false,
  };
  sessions.set(id, session);
  return { token: rawToken, session };
}

function serializeSession(session: AdminSession, currentId?: string) {
  return {
    id: session.id,
    email: session.email,
    ip: session.ip,
    userAgent: session.userAgent,
    createdAt: session.createdAt,
    lastSeenAt: session.lastSeenAt,
    revoked: session.revoked,
    isCurrent: currentId === session.id,
  };
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Public status check (never leaks secrets)
  app.get('/api/master/status', (_req, res) => {
    const envConfigured = hasEnvCredentials();
    res.json({
      configured: envConfigured || Boolean(claimedCredentials),
      source: envConfigured ? 'env' : claimedCredentials ? 'claimed' : 'unconfigured',
      needsSetup: !envConfigured && !claimedCredentials,
      authorizedEmailHint: PRIMARY_ADMIN_EMAIL,
    });
  });

  // One-time secure first-run claim when env secrets are not yet configured
  app.post('/api/master/setup', (req, res) => {
    if (hasEnvCredentials()) {
      res.status(403).json({
        error: 'As credenciais administrativas já estão definidas nas variáveis de ambiente do servidor.',
      });
      return;
    }
    if (claimedCredentials) {
      res.status(403).json({
        error: 'A configuração inicial do administrador principal já foi concluída.',
      });
      return;
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const accessCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';

    if (!safeEqualText(email, PRIMARY_ADMIN_EMAIL)) {
      res.status(403).json({ error: 'Apenas o email autorizado do administrador principal pode configurar o acesso.' });
      return;
    }
    if (password.length < 8) {
      res.status(400).json({ error: 'A palavra-passe administrativa deve ter pelo menos 8 caracteres.' });
      return;
    }
    if (accessCode.length < 4 || accessCode.length > 64) {
      res.status(400).json({ error: 'O código de acesso administrativo deve ter entre 4 e 64 caracteres.' });
      return;
    }

    const pw = hashSecret(password);
    const code = hashSecret(accessCode);
    claimedCredentials = {
      passwordSalt: pw.salt,
      passwordHash: pw.hash,
      codeSalt: code.salt,
      codeHash: code.hash,
      claimedAt: new Date().toISOString(),
    };

    const { token, session } = issueSession(PRIMARY_ADMIN_EMAIL, req);
    res.status(201).json({
      token,
      session: serializeSession(session, session.id),
      source: 'claimed',
    });
  });

  // Three-factor server-side Master Admin Login
  app.post('/api/master/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const accessCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';

    const ip = getClientIp(req);
    const rateKey = getRateKey(ip, email || 'unknown');
    const rate = checkRateLimit(rateKey);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Demasiadas tentativas de acesso. Aguarda ${rate.retryAfterSec} segundos antes de tentar novamente.`,
        retryAfterSec: rate.retryAfterSec,
      });
      return;
    }

    const envConfigured = hasEnvCredentials();
    if (!envConfigured && !claimedCredentials) {
      res.status(412).json({
        error: 'Credenciais administrativas ainda não configuradas no servidor.',
        needsSetup: true,
      });
      return;
    }

    const emailOk = safeEqualText(email, PRIMARY_ADMIN_EMAIL);
    let passwordOk = false;
    let codeOk = false;

    if (envConfigured) {
      passwordOk = safeEqualText(password, process.env.ADMIN_PASSWORD || '');
      codeOk = safeEqualText(accessCode, (process.env.ADMIN_ACCESS_CODE || '').trim());
    } else if (claimedCredentials) {
      passwordOk = verifyScrypt(password, claimedCredentials.passwordSalt, claimedCredentials.passwordHash);
      codeOk = verifyScrypt(accessCode, claimedCredentials.codeSalt, claimedCredentials.codeHash);
    }

    if (!emailOk || !passwordOk || !codeOk) {
      recordFailedAttempt(rateKey);
      res.status(401).json({
        error: 'Credenciais administrativas inválidas. Verifica email, palavra-passe e código de acesso.',
      });
      return;
    }

    clearRateLimit(rateKey);
    const { token, session } = issueSession(PRIMARY_ADMIN_EMAIL, req);
    res.json({
      token,
      session: serializeSession(session, session.id),
      source: envConfigured ? 'env' : 'claimed',
    });
  });

  app.get('/api/master/verify', requireMasterSession, (req: AuthedRequest, res) => {
    const s = req.adminSession!;
    res.json({ valid: true, session: serializeSession(s, s.id) });
  });

  app.post('/api/master/logout', requireMasterSession, (req: AuthedRequest, res) => {
    const s = req.adminSession!;
    s.revoked = true;
    res.json({ ok: true });
  });

  app.get('/api/master/sessions', requireMasterSession, (req: AuthedRequest, res) => {
    pruneExpiredSessions();
    const currentId = req.adminSession?.id;
    const list = Array.from(sessions.values())
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .slice(0, 50)
      .map((s) => serializeSession(s, currentId));
    res.json({ sessions: list });
  });

  app.post('/api/master/sessions/:id/revoke', requireMasterSession, (req: AuthedRequest, res) => {
    const targetId = String(req.params.id || '').trim();
    const target = sessions.get(targetId);
    if (!target) {
      res.status(404).json({ error: 'Sessão não encontrada.' });
      return;
    }
    target.revoked = true;
    res.json({ ok: true, revokedId: targetId });
  });

  app.post('/api/master/sessions/revoke-others', requireMasterSession, (req: AuthedRequest, res) => {
    const currentId = req.adminSession?.id;
    let count = 0;
    for (const s of sessions.values()) {
      if (s.id !== currentId && !s.revoked) {
        s.revoked = true;
        count += 1;
      }
    }
    res.json({ ok: true, revokedCount: count });
  });

  // Mount Vite middleware in dev or serve production dist bundle
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ETC RECARGA server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
