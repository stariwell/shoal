import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const SESSION_SECRET = process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
  ? process.env.SESSION_SECRET
  : crypto.randomBytes(32).toString('hex');

// Persistent local storage directory (confined with path.resolve)
const DATA_DIR = path.resolve(process.cwd(), 'data');
const USERS_FILE = path.resolve(DATA_DIR, 'users.json');
const PROJECTS_DIR = path.resolve(DATA_DIR, 'projects');
const WORKSPACES_DIR = path.resolve(DATA_DIR, 'workspaces');

fs.mkdirSync(PROJECTS_DIR, { recursive: true });
fs.mkdirSync(WORKSPACES_DIR, { recursive: true });

interface StoredUser {
  id: string;
  email: string;
  name: string;
  color: string;
  passwordSalt: string;
  passwordHash: string;
  createdAt: string;
}

interface CloudProjectMeta {
  id: string;
  name: string;
  ownerId: string;
  ownerName: string;
  collaborators: string[];
  width: number;
  height: number;
  layerCount: number;
  thumbnail: string;
  updatedAt: string;
  createdAt: string;
  version: number;
}

interface CloudProjectFull extends CloudProjectMeta {
  payload: Record<string, unknown>;
}

interface StoredWorkspace {
  code: string;
  name: string;
  ownerId: string | null;
  ownerName: string;
  createdAt: string;
  updatedAt: string;
  payload: Record<string, unknown> | null;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const VALID_WORKSPACE_CODE_RE = /^[A-Z0-9-]{4,24}$/;
const SHARE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COLLAB_COLORS = ['#31A8FF', '#FF6B6B', '#2ECC71', '#F59E0B', '#A855F7', '#EC4899', '#14B8A6'];

function generateWorkspaceCode(): string {
  const bytes = crypto.randomBytes(8);
  let raw = '';
  for (let i = 0; i < 8; i++) {
    raw += SHARE_ALPHABET[bytes[i] % SHARE_ALPHABET.length];
  }
  return `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
}

function resolveWorkspaceFile(code: string): string | null {
  const normalized = code.trim().toUpperCase();
  if (!VALID_WORKSPACE_CODE_RE.test(normalized)) return null;
  const candidate = path.resolve(WORKSPACES_DIR, `${normalized}.json`);
  if (!candidate.startsWith(WORKSPACES_DIR + path.sep)) return null;
  return candidate;
}

function readWorkspace(code: string): StoredWorkspace | null {
  const filePath = resolveWorkspaceFile(code);
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as StoredWorkspace;
  } catch {
    return null;
  }
}

function writeWorkspace(ws: StoredWorkspace): boolean {
  const filePath = resolveWorkspaceFile(ws.code);
  if (!filePath) return false;
  fs.writeFileSync(filePath, JSON.stringify(ws), 'utf-8');
  return true;
}

function readUsers(): StoredUser[] {
  try {
    if (!fs.existsSync(USERS_FILE)) return [];
    const raw = fs.readFileSync(USERS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeUsers(users: StoredUser[]): void {
  fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf-8');
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(storedHash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

interface TokenPayload {
  uid: string;
  email: string;
  name: string;
  color: string;
  exp: number;
}

function signToken(payload: Omit<TokenPayload, 'exp'>): string {
  const full: TokenPayload = { ...payload, exp: Date.now() + 7 * 24 * 60 * 60 * 1000 };
  const body = Buffer.from(JSON.stringify(full)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as TokenPayload;
    if (!parsed.uid || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function resolveProjectFile(projectId: string): string | null {
  if (!VALID_ID_RE.test(projectId)) return null;
  const candidate = path.resolve(PROJECTS_DIR, `${projectId}.json`);
  if (!candidate.startsWith(PROJECTS_DIR + path.sep)) return null;
  return candidate;
}

function readProject(projectId: string): CloudProjectFull | null {
  const filePath = resolveProjectFile(projectId);
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as CloudProjectFull;
  } catch {
    return null;
  }
}

function writeProject(project: CloudProjectFull): boolean {
  const filePath = resolveProjectFile(project.id);
  if (!filePath) return false;
  fs.writeFileSync(filePath, JSON.stringify(project), 'utf-8');
  return true;
}

function stripProjectPayload(proj: CloudProjectFull): CloudProjectMeta {
  return {
    id: proj.id,
    name: proj.name,
    ownerId: proj.ownerId,
    ownerName: proj.ownerName,
    collaborators: proj.collaborators,
    width: proj.width,
    height: proj.height,
    layerCount: proj.layerCount,
    thumbnail: proj.thumbnail,
    createdAt: proj.createdAt,
    updatedAt: proj.updatedAt,
    version: proj.version,
  };
}

function listProjectsForUser(userId: string): CloudProjectMeta[] {
  const files = fs.readdirSync(PROJECTS_DIR).filter((f) => f.endsWith('.json'));
  const result: CloudProjectMeta[] = [];
  for (const file of files) {
    const id = file.slice(0, -5);
    const proj = readProject(id);
    if (!proj) continue;
    if (proj.ownerId === userId || proj.collaborators.includes(userId)) {
      result.push(stripProjectPayload(proj));
    }
  }
  return result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

interface AuthedRequest extends express.Request {
  user?: TokenPayload;
}

function requireAuth(req: AuthedRequest, res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = authHeader.slice(7).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired session token' });
    return;
  }
  req.user = payload;
  next();
}

function optionalAuth(req: AuthedRequest, _res: express.Response, next: express.NextFunction) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const payload = verifyToken(authHeader.slice(7).trim());
    if (payload) req.user = payload;
  }
  next();
}

// Structured logger
function logEvent(level: 'INFO' | 'WARN' | 'ERROR', event: string, meta?: Record<string, unknown>) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ?? {}),
  };
  if (level === 'ERROR') {
    console.error(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(entry));
  }
}

// Real-time WebSocket Collaboration Rooms
interface RoomClient {
  ws: WebSocket;
  clientId: string;
  name: string;
  color: string;
  tool: string;
  cursor: { x: number; y: number } | null;
  activeLayerId: string | null;
}

interface CollabChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderColor: string;
  text: string;
  ts: string;
}

interface CollabRoom {
  id: string;
  clients: Map<string, RoomClient>;
  events: Array<{ id: string; type: string; senderId: string; payload: unknown; ts: number }>;
  chat: CollabChatMessage[];
}

const rooms = new Map<string, CollabRoom>();

function getOrCreateRoom(roomId: string): CollabRoom {
  let room = rooms.get(roomId);
  if (!room) {
    room = { id: roomId, clients: new Map(), events: [], chat: [] };
    rooms.set(roomId, room);
  }
  return room;
}

function broadcastRoom(room: CollabRoom, message: Record<string, unknown>, excludeClientId?: string) {
  const encoded = JSON.stringify(message);
  for (const [cid, client] of room.clients.entries()) {
    if (cid === excludeClientId) continue;
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(encoded);
    }
  }
}

function getRoomPresence(room: CollabRoom) {
  return Array.from(room.clients.values()).map((c) => ({
    clientId: c.clientId,
    name: c.name,
    color: c.color,
    tool: c.tool,
    cursor: c.cursor,
    activeLayerId: c.activeLayerId,
  }));
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '25mb' }));

  // Health & diagnostics endpoint
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      activeRooms: rooms.size,
      timestamp: new Date().toISOString(),
    });
  });

  // Auth routes
  app.post('/api/auth/register', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 64) : '';

    if (!EMAIL_RE.test(email)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }
    if (!name) {
      res.status(400).json({ error: 'Display name is required.' });
      return;
    }

    const users = readUsers();
    if (users.some((u) => u.email === email)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const salt = crypto.randomBytes(16).toString('hex');
    const hash = hashPassword(password, salt);
    const user: StoredUser = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      email,
      name,
      color: COLLAB_COLORS[users.length % COLLAB_COLORS.length],
      passwordSalt: salt,
      passwordHash: hash,
      createdAt: new Date().toISOString(),
    };
    users.push(user);
    writeUsers(users);

    const token = signToken({ uid: user.id, email: user.email, name: user.name, color: user.color });
    logEvent('INFO', 'auth.register', { userId: user.id });
    res.status(201).json({
      token,
      user: { id: user.id, email: user.email, name: user.name, color: user.color },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!EMAIL_RE.test(email) || !password) {
      res.status(400).json({ error: 'Valid email and password are required.' });
      return;
    }

    const users = readUsers();
    const user = users.find((u) => u.email === email);
    if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const token = signToken({ uid: user.id, email: user.email, name: user.name, color: user.color });
    logEvent('INFO', 'auth.login', { userId: user.id });
    res.json({
      token,
      user: { id: user.id, email: user.email, name: user.name, color: user.color },
    });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({
      user: {
        id: req.user!.uid,
        email: req.user!.email,
        name: req.user!.name,
        color: req.user!.color,
      },
    });
  });

  // Cloud Projects routes (protected)
  app.get('/api/projects', requireAuth, (req: AuthedRequest, res) => {
    const projects = listProjectsForUser(req.user!.uid);
    res.json({ projects });
  });

  app.post('/api/projects', requireAuth, (req: AuthedRequest, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 120) : 'Untitled Document';
    const width = Number(req.body?.width);
    const height = Number(req.body?.height);
    const layerCount = Number(req.body?.layerCount) || 1;
    const thumbnail = typeof req.body?.thumbnail === 'string' ? req.body.thumbnail.slice(0, 500_000) : '';
    const payload = req.body?.payload && typeof req.body.payload === 'object' ? req.body.payload : null;

    if (!payload || !Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1 || width > 16384 || height > 16384) {
      res.status(400).json({ error: 'Invalid project payload or dimensions.' });
      return;
    }

    const requestedId = typeof req.body?.id === 'string' && VALID_ID_RE.test(req.body.id) ? req.body.id : `prj_${crypto.randomBytes(8).toString('hex')}`;
    const existing = readProject(requestedId);
    const now = new Date().toISOString();

    if (existing) {
      if (existing.ownerId !== req.user!.uid && !existing.collaborators.includes(req.user!.uid)) {
        res.status(403).json({ error: 'You do not have permission to update this project.' });
        return;
      }
      const updated: CloudProjectFull = {
        ...existing,
        name: name || existing.name,
        width,
        height,
        layerCount,
        thumbnail,
        payload,
        updatedAt: now,
        version: existing.version + 1,
      };
      writeProject(updated);
      const meta = stripProjectPayload(updated);
      logEvent('INFO', 'project.updated', { projectId: updated.id, userId: req.user!.uid, version: updated.version });
      res.json({ project: meta });
      return;
    }

    const created: CloudProjectFull = {
      id: requestedId,
      name: name || 'Untitled Document',
      ownerId: req.user!.uid,
      ownerName: req.user!.name,
      collaborators: [],
      width,
      height,
      layerCount,
      thumbnail,
      payload,
      createdAt: now,
      updatedAt: now,
      version: 1,
    };
    writeProject(created);
    const meta = stripProjectPayload(created);
    logEvent('INFO', 'project.created', { projectId: created.id, userId: req.user!.uid });
    res.status(201).json({ project: meta });
  });

  app.get('/api/projects/:id', requireAuth, (req: AuthedRequest, res) => {
    const projectId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const project = readProject(projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (project.ownerId !== req.user!.uid && !project.collaborators.includes(req.user!.uid)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    res.json({ project });
  });

  app.delete('/api/projects/:id', requireAuth, (req: AuthedRequest, res) => {
    const projectId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const project = readProject(projectId);
    if (!project) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    if (project.ownerId !== req.user!.uid) {
      res.status(403).json({ error: 'Only the project owner can delete this project.' });
      return;
    }
    const filePath = resolveProjectFile(project.id);
    if (filePath && fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    logEvent('INFO', 'project.deleted', { projectId: project.id, userId: req.user!.uid });
    res.json({ deleted: true });
  });

  // Shared Collaboration Workspaces (sign-in optional; access granted by high-entropy share code)
  app.post('/api/workspaces', optionalAuth, (req: AuthedRequest, res) => {
    const name = typeof req.body?.name === 'string' && req.body.name.trim()
      ? req.body.name.trim().slice(0, 80)
      : 'Shared Studio Workspace';
    const ownerName = req.user?.name
      || (typeof req.body?.ownerName === 'string' && req.body.ownerName.trim()
        ? req.body.ownerName.trim().slice(0, 48)
        : 'Guest Designer');
    const payload = req.body?.payload && typeof req.body.payload === 'object'
      ? (req.body.payload as Record<string, unknown>)
      : null;

    let code = generateWorkspaceCode();
    let tries = 0;
    while (readWorkspace(code) && tries < 5) {
      code = generateWorkspaceCode();
      tries++;
    }

    const now = new Date().toISOString();
    const workspace: StoredWorkspace = {
      code,
      name,
      ownerId: req.user?.uid ?? null,
      ownerName,
      createdAt: now,
      updatedAt: now,
      payload,
    };
    writeWorkspace(workspace);
    logEvent('INFO', 'workspace.created', { code, authed: Boolean(req.user) });
    res.status(201).json({
      workspace: {
        code: workspace.code,
        name: workspace.name,
        ownerName: workspace.ownerName,
        updatedAt: workspace.updatedAt,
      },
    });
  });

  app.get('/api/workspaces/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!VALID_WORKSPACE_CODE_RE.test(code)) {
      res.status(400).json({ error: 'Invalid workspace share code format.' });
      return;
    }
    const workspace = readWorkspace(code);
    if (!workspace) {
      res.status(404).json({ error: 'Workspace not found. Check the share code and try again.' });
      return;
    }
    const activeRoom = rooms.get(code);
    res.json({
      workspace: {
        code: workspace.code,
        name: workspace.name,
        ownerName: workspace.ownerName,
        updatedAt: workspace.updatedAt,
        activePeers: activeRoom ? activeRoom.clients.size : 0,
      },
      payload: workspace.payload,
    });
  });

  app.put('/api/workspaces/:code/snapshot', optionalAuth, (req: AuthedRequest, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!VALID_WORKSPACE_CODE_RE.test(code)) {
      res.status(400).json({ error: 'Invalid workspace code.' });
      return;
    }
    const existing = readWorkspace(code);
    if (!existing) {
      res.status(404).json({ error: 'Workspace not found.' });
      return;
    }
    const payload = req.body?.payload && typeof req.body.payload === 'object'
      ? (req.body.payload as Record<string, unknown>)
      : null;
    if (!payload) {
      res.status(400).json({ error: 'Valid project snapshot payload is required.' });
      return;
    }
    const updated: StoredWorkspace = {
      ...existing,
      name: typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim().slice(0, 80) : existing.name,
      updatedAt: new Date().toISOString(),
      payload,
    };
    writeWorkspace(updated);
    res.json({
      workspace: {
        code: updated.code,
        name: updated.name,
        ownerName: updated.ownerName,
        updatedAt: updated.updatedAt,
      },
    });
  });

  // Client telemetry error sink (structured server logging)
  app.post('/api/logs', (req, res) => {
    const level = req.body?.level === 'ERROR' || req.body?.level === 'WARN' ? req.body.level : 'INFO';
    const message = typeof req.body?.message === 'string' ? req.body.message.slice(0, 500) : 'client_event';
    logEvent(level, 'client.log', { message });
    res.status(204).end();
  });

  const server = http.createServer(app);

  // Attach WebSocket server for real-time collaboration
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 12 * 1024 * 1024 });

  wss.on('connection', (ws) => {
    let currentRoom: CollabRoom | null = null;
    let clientId = `cl_${crypto.randomBytes(6).toString('hex')}`;

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf-8')) as Record<string, unknown>;
        const type = typeof msg.type === 'string' ? msg.type : '';

        if (type === 'room:join') {
          const roomId = typeof msg.roomId === 'string' && VALID_ID_RE.test(msg.roomId) ? msg.roomId : 'studio-lobby';
          const name = typeof msg.name === 'string' && msg.name.trim() ? msg.name.trim().slice(0, 48) : `Designer ${clientId.slice(-4)}`;
          const color = typeof msg.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.color)
            ? msg.color
            : COLLAB_COLORS[Math.floor(Math.random() * COLLAB_COLORS.length)];
          if (typeof msg.clientId === 'string' && VALID_ID_RE.test(msg.clientId)) {
            clientId = msg.clientId;
          }

          // Leave previous room if any
          if (currentRoom) {
            currentRoom.clients.delete(clientId);
            broadcastRoom(currentRoom, { type: 'user:left', clientId, presence: getRoomPresence(currentRoom) });
          }

          const room = getOrCreateRoom(roomId);
          currentRoom = room;
          room.clients.set(clientId, {
            ws,
            clientId,
            name,
            color,
            tool: 'brush',
            cursor: null,
            activeLayerId: null,
          });

          ws.send(JSON.stringify({
            type: 'room:joined',
            roomId: room.id,
            clientId,
            presence: getRoomPresence(room),
            recentEvents: room.events.slice(-40),
            chat: room.chat.slice(-40),
          }));

          broadcastRoom(room, {
            type: 'user:joined',
            clientId,
            name,
            color,
            presence: getRoomPresence(room),
          }, clientId);
          return;
        }

        if (!currentRoom) return;
        const client = currentRoom.clients.get(clientId);
        if (!client) return;

        if (type === 'cursor:move') {
          const x = Number(msg.x);
          const y = Number(msg.y);
          if (Number.isFinite(x) && Number.isFinite(y)) {
            client.cursor = { x, y };
            if (typeof msg.tool === 'string') client.tool = msg.tool.slice(0, 32);
            if (typeof msg.activeLayerId === 'string') client.activeLayerId = msg.activeLayerId.slice(0, 64);
            broadcastRoom(currentRoom, {
              type: 'cursor:moved',
              clientId,
              name: client.name,
              color: client.color,
              tool: client.tool,
              activeLayerId: client.activeLayerId,
              x,
              y,
            }, clientId);
          }
          return;
        }

        if (type === 'canvas:event') {
          const eventId = typeof msg.eventId === 'string' && VALID_ID_RE.test(msg.eventId)
            ? msg.eventId
            : `ev_${crypto.randomBytes(6).toString('hex')}`;
          const action = typeof msg.action === 'string' ? msg.action.slice(0, 48) : '';
          if (!action) return;
          // Idempotency guard
          if (currentRoom.events.some((e) => e.id === eventId)) return;

          const entry = {
            id: eventId,
            type: action,
            senderId: clientId,
            payload: msg.payload ?? null,
            ts: Date.now(),
          };
          currentRoom.events.push(entry);
          if (currentRoom.events.length > 200) {
            currentRoom.events.shift();
          }

          broadcastRoom(currentRoom, {
            type: 'canvas:event',
            eventId,
            action,
            senderId: clientId,
            senderName: client.name,
            payload: msg.payload ?? null,
          }, clientId);
          return;
        }

        if (type === 'chat:send') {
          const text = typeof msg.text === 'string' ? msg.text.trim().slice(0, 500) : '';
          if (!text) return;
          const chatMsg: CollabChatMessage = {
            id: `msg_${crypto.randomBytes(6).toString('hex')}`,
            senderId: clientId,
            senderName: client.name,
            senderColor: client.color,
            text,
            ts: new Date().toISOString(),
          };
          currentRoom.chat.push(chatMsg);
          if (currentRoom.chat.length > 100) {
            currentRoom.chat.shift();
          }
          broadcastRoom(currentRoom, { type: 'chat:message', message: chatMsg });
        }
      } catch (err) {
        logEvent('WARN', 'ws.invalid_message', { error: err instanceof Error ? err.message : 'parse error' });
      }
    });

    ws.on('close', () => {
      if (currentRoom) {
        currentRoom.clients.delete(clientId);
        broadcastRoom(currentRoom, {
          type: 'user:left',
          clientId,
          presence: getRoomPresence(currentRoom),
        });
        if (currentRoom.clients.size === 0 && currentRoom.events.length === 0) {
          rooms.delete(currentRoom.id);
        }
      }
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    logEvent('INFO', 'server.started', { port: PORT, mode: IS_PROD ? 'production' : 'development' });
  });
}

startServer().catch((err) => {
  logEvent('ERROR', 'server.fatal', { error: err instanceof Error ? err.message : String(err) });
  process.exit(1);
});
