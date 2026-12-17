import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import {
  DEFAULT_MCP_USER_CONFIG,
  MCP_PROTOCOL_VERSION,
  MCP_SERVER_NAME,
  MCP_SERVER_VERSION,
  MCP_STUDIO_TOOLS,
  checkMcpToolPermission,
  type McpBridgeResult,
  type McpUserConfig,
} from './src/engine/mcpProtocol';

const PORT = Number(process.env.PORT) || 3000;

function writeFileAtomic(filePath: string, content: string): void {
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, content, 'utf-8');
  fs.renameSync(tmpPath, filePath);
}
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
const COLLAB_COLORS = [
  '#31A8FF',
  '#FF6B6B',
  '#2ECC71',
  '#F59E0B',
  '#A855F7',
  '#EC4899',
  '#14B8A6',
  '#F97316',
  '#38BDF8',
  '#84CC16',
  '#E879F9',
  '#FB7185',
  '#22D3EE',
  '#FACC15',
  '#818CF8',
  '#34D399',
];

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
  writeFileAtomic(filePath, JSON.stringify(ws));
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
  writeFileAtomic(filePath, JSON.stringify(project));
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
  isAlive: boolean;
  clientId: string;
  name: string;
  color: string;
  tool: string;
  cursor: { x: number; y: number } | null;
  isDrawing: boolean;
  brushSize: number;
  activeLayerId: string | null;
  uiCursor: { normX: number; normY: number; target?: string; panel?: string } | null;
  lastClick: { normX: number; normY: number; target?: string; label?: string; ts: number } | null;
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
  events: Array<{ id: string; type: string; senderId: string; senderName: string; payload: unknown; ts: number }>;
  eventIds: Set<string>;
  chat: CollabChatMessage[];
  latestSnapshot: Record<string, unknown> | null;
  snapshotUpdatedAt: number;
  snapshotRev: number;
}

const rooms = new Map<string, CollabRoom>();

function getOrCreateRoom(roomId: string): CollabRoom {
  let room = rooms.get(roomId);
  if (!room) {
    const stored = readWorkspace(roomId);
    room = {
      id: roomId,
      clients: new Map(),
      events: [],
      eventIds: new Set(),
      chat: [],
      latestSnapshot: stored?.payload ?? null,
      snapshotUpdatedAt: stored ? Date.parse(stored.updatedAt) || 0 : 0,
      snapshotRev: stored ? 1 : 0,
    };
    rooms.set(roomId, room);
  }
  return room;
}

const EPHEMERAL_BACKPRESSURE_LIMIT_BYTES = 2 * 1024 * 1024;

function broadcastRoom(
  room: CollabRoom,
  message: Record<string, unknown>,
  excludeClientId?: string,
  ephemeral = false,
) {
  const encoded = JSON.stringify(message);
  for (const [cid, client] of room.clients.entries()) {
    if (cid === excludeClientId) continue;
    if (client.ws.readyState !== WebSocket.OPEN) continue;
    // Under heavy concurrent load (10+ active artists), shed only ephemeral cursor/preview frames for congested sockets
    if (ephemeral && client.ws.bufferedAmount > EPHEMERAL_BACKPRESSURE_LIMIT_BYTES) {
      continue;
    }
    try {
      client.ws.send(encoded);
    } catch {
      // Socket closed mid-broadcast; heartbeat/close handler will clean up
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
    isDrawing: c.isDrawing,
    brushSize: c.brushSize,
    activeLayerId: c.activeLayerId,
    uiCursor: c.uiCursor,
    lastClick: c.lastClick,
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
    const room = getOrCreateRoom(code);
    if (payload) {
      room.latestSnapshot = payload;
      room.snapshotUpdatedAt = Date.now();
    }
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
    const latestPayload = activeRoom?.latestSnapshot ?? workspace.payload;
    res.json({
      workspace: {
        code: workspace.code,
        name: workspace.name,
        ownerName: workspace.ownerName,
        updatedAt: workspace.updatedAt,
        activePeers: activeRoom ? activeRoom.clients.size : 0,
      },
      payload: latestPayload,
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
    const snapW = Number(payload?.width);
    const snapH = Number(payload?.height);
    if (
      !payload ||
      !Array.isArray(payload.layers) ||
      payload.layers.length === 0 ||
      payload.layers.length > 200 ||
      !Number.isFinite(snapW) ||
      !Number.isFinite(snapH) ||
      snapW < 1 ||
      snapH < 1 ||
      snapW > 16384 ||
      snapH > 16384
    ) {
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
    const activeRoom = rooms.get(code);
    if (activeRoom) {
      activeRoom.latestSnapshot = payload;
      activeRoom.snapshotUpdatedAt = Date.now();
    }
    res.json({
      workspace: {
        code: updated.code,
        name: updated.name,
        ownerName: updated.ownerName,
        updatedAt: updated.updatedAt,
      },
    });
  });

  // ============================================================================
  // Per-User Isolated MCP (Model Context Protocol, JSON-RPC 2.0) Server
  // - Disabled by default for every user/visitor
  // - Each owner mints their own private sessionId + high-entropy Bearer token
  // - Zero cross-user visibility, zero shared-room leakage, constant-time token checks
  // ============================================================================
  interface McpPendingCall {
    resolve: (res: McpBridgeResult) => void;
    reject: (err: Error) => void;
    timer: NodeJS.Timeout;
  }

  interface McpSessionRecord {
    sessionId: string;
    tokenHash: string;
    config: McpUserConfig;
    bridgeWs: WebSocket | null;
    pendingCalls: Map<string, McpPendingCall>;
    createdAt: number;
    lastActiveAt: number;
  }

  const mcpSessions = new Map<string, McpSessionRecord>();
  const VALID_MCP_SESSION_RE = /^mcp_[a-f0-9]{16,32}$/;

  function hashMcpToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  function verifyMcpTokenHash(expectedHash: string, candidateToken: string): boolean {
    if (!candidateToken || candidateToken.length < 16 || candidateToken.length > 256) return false;
    const candidateHash = hashMcpToken(candidateToken);
    const a = Buffer.from(expectedHash, 'hex');
    const b = Buffer.from(candidateHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  function extractBearerTokenFromReq(req: express.Request): string {
    const auth = req.headers.authorization;
    if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
      return auth.slice(7).trim();
    }
    return '';
  }

  function sanitizeMcpConfig(raw: unknown, base: McpUserConfig = DEFAULT_MCP_USER_CONFIG): McpUserConfig {
    if (!raw || typeof raw !== 'object') return { ...base, ownerOnlyIsolation: true };
    const r = raw as Record<string, unknown>;
    return {
      enabled: typeof r.enabled === 'boolean' ? r.enabled : base.enabled,
      serverLabel:
        typeof r.serverLabel === 'string' && r.serverLabel.trim()
          ? r.serverLabel.trim().slice(0, 48)
          : base.serverLabel,
      allowVirtualCursor: typeof r.allowVirtualCursor === 'boolean' ? r.allowVirtualCursor : base.allowVirtualCursor,
      showVirtualCursorOverlay:
        typeof r.showVirtualCursorOverlay === 'boolean' ? r.showVirtualCursorOverlay : base.showVirtualCursorOverlay,
      allowCanvasMutations:
        typeof r.allowCanvasMutations === 'boolean' ? r.allowCanvasMutations : base.allowCanvasMutations,
      allowLayerManagement:
        typeof r.allowLayerManagement === 'boolean' ? r.allowLayerManagement : base.allowLayerManagement,
      allowFilterTools: typeof r.allowFilterTools === 'boolean' ? r.allowFilterTools : base.allowFilterTools,
      ownerOnlyIsolation: true,
    };
  }

  function rejectPendingMcpCalls(session: McpSessionRecord, reason: string): void {
    for (const [reqId, pending] of session.pendingCalls.entries()) {
      clearTimeout(pending.timer);
      pending.reject(new Error(reason));
      session.pendingCalls.delete(reqId);
    }
  }

  function dispatchMcpCommandToOwner(
    session: McpSessionRecord,
    tool: string,
    args: Record<string, unknown>,
    timeoutMs = 20_000,
  ): Promise<McpBridgeResult> {
    return new Promise((resolve, reject) => {
      if (!session.bridgeWs || session.bridgeWs.readyState !== WebSocket.OPEN) {
        reject(new Error('Owner studio tab is not currently connected to this private MCP bridge.'));
        return;
      }
      const requestId = `req_${crypto.randomBytes(8).toString('hex')}`;
      const timer = setTimeout(() => {
        session.pendingCalls.delete(requestId);
        reject(new Error(`MCP tool "${tool}" timed out waiting for the studio tab.`));
      }, timeoutMs);
      session.pendingCalls.set(requestId, { resolve, reject, timer });
      session.lastActiveAt = Date.now();
      session.bridgeWs.send(
        JSON.stringify({
          type: 'mcp:command',
          requestId,
          tool,
          args,
        }),
      );
    });
  }

  // Register a brand-new private owner-only MCP session (never shared with any other visitor)
  app.post('/api/mcp/session/register', (req, res) => {
    const config = sanitizeMcpConfig(req.body?.config, DEFAULT_MCP_USER_CONFIG);
    const sessionId = `mcp_${crypto.randomBytes(10).toString('hex')}`;
    const token = `sk_mcp_${crypto.randomBytes(24).toString('hex')}`;
    const record: McpSessionRecord = {
      sessionId,
      tokenHash: hashMcpToken(token),
      config,
      bridgeWs: null,
      pendingCalls: new Map(),
      createdAt: Date.now(),
      lastActiveAt: Date.now(),
    };
    mcpSessions.set(sessionId, record);
    logEvent('INFO', 'mcp.session.registered', { sessionId, enabled: config.enabled });
    res.status(201).json({
      sessionId,
      token,
      endpointPath: `/api/mcp/${sessionId}`,
      config: record.config,
    });
  });

  // Update owner's private MCP settings (strictly authenticated with owner's Bearer token)
  app.post('/api/mcp/session/update', (req, res) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const token = extractBearerTokenFromReq(req);
    if (!VALID_MCP_SESSION_RE.test(sessionId)) {
      res.status(400).json({ error: 'Invalid MCP session ID.' });
      return;
    }
    const session = mcpSessions.get(sessionId);
    if (!session || !verifyMcpTokenHash(session.tokenHash, token)) {
      res.status(401).json({ error: 'Unauthorized MCP session token.' });
      return;
    }
    const prevEnabled = session.config.enabled;
    session.config = sanitizeMcpConfig(req.body?.config, session.config);
    session.lastActiveAt = Date.now();
    if (prevEnabled && !session.config.enabled) {
      rejectPendingMcpCalls(session, 'Owner disabled the MCP server.');
    }
    res.json({
      sessionId: session.sessionId,
      config: session.config,
      bridgeConnected: Boolean(session.bridgeWs && session.bridgeWs.readyState === WebSocket.OPEN),
    });
  });

  // Rotate owner's private Bearer token (immediately invalidates any previously copied client credentials)
  app.post('/api/mcp/session/rotate', (req, res) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const token = extractBearerTokenFromReq(req);
    if (!VALID_MCP_SESSION_RE.test(sessionId)) {
      res.status(400).json({ error: 'Invalid MCP session ID.' });
      return;
    }
    const session = mcpSessions.get(sessionId);
    if (!session || !verifyMcpTokenHash(session.tokenHash, token)) {
      res.status(401).json({ error: 'Unauthorized MCP session token.' });
      return;
    }
    const nextToken = `sk_mcp_${crypto.randomBytes(24).toString('hex')}`;
    session.tokenHash = hashMcpToken(nextToken);
    session.lastActiveAt = Date.now();
    rejectPendingMcpCalls(session, 'MCP access token was rotated by the owner.');
    res.json({
      sessionId: session.sessionId,
      token: nextToken,
      endpointPath: `/api/mcp/${session.sessionId}`,
    });
  });

  // Revoke and permanently delete an owner's private MCP session
  app.post('/api/mcp/session/revoke', (req, res) => {
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    const token = extractBearerTokenFromReq(req);
    if (!VALID_MCP_SESSION_RE.test(sessionId)) {
      res.status(400).json({ error: 'Invalid MCP session ID.' });
      return;
    }
    const session = mcpSessions.get(sessionId);
    if (!session || !verifyMcpTokenHash(session.tokenHash, token)) {
      res.status(401).json({ error: 'Unauthorized MCP session token.' });
      return;
    }
    rejectPendingMcpCalls(session, 'MCP session revoked by owner.');
    try {
      session.bridgeWs?.close(1000, 'Session revoked');
    } catch {
      // ignore
    }
    mcpSessions.delete(sessionId);
    res.json({ revoked: true });
  });

  // Standards-compliant MCP Streamable HTTP JSON-RPC 2.0 Endpoint (owner-token gated)
  app.post('/api/mcp/:sessionId', async (req, res) => {
    const sessionId = req.params.sessionId || '';
    const token = extractBearerTokenFromReq(req);
    if (!VALID_MCP_SESSION_RE.test(sessionId)) {
      res.status(404).json({
        jsonrpc: '2.0',
        id: req.body?.id ?? null,
        error: { code: -32004, message: 'MCP session not found.' },
      });
      return;
    }
    const session = mcpSessions.get(sessionId);
    if (!session || !verifyMcpTokenHash(session.tokenHash, token)) {
      res.status(401).json({
        jsonrpc: '2.0',
        id: req.body?.id ?? null,
        error: { code: -32001, message: 'Unauthorized: invalid or missing MCP Bearer token.' },
      });
      return;
    }
    if (!session.config.enabled) {
      res.status(403).json({
        jsonrpc: '2.0',
        id: req.body?.id ?? null,
        error: { code: -32003, message: 'MCP Server is currently turned OFF by the session owner.' },
      });
      return;
    }

    const body = req.body as { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };
    const id = body?.id ?? null;
    const method = typeof body?.method === 'string' ? body.method : '';
    const params = body?.params && typeof body.params === 'object' ? body.params : {};
    session.lastActiveAt = Date.now();

    if (method === 'notifications/initialized' || method === 'notifications/cancelled') {
      res.status(202).end();
      return;
    }

    if (method === 'initialize') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
          },
          serverInfo: {
            name: MCP_SERVER_NAME,
            version: MCP_SERVER_VERSION,
            title: session.config.serverLabel,
          },
        },
      });
      return;
    }

    if (method === 'ping') {
      res.json({ jsonrpc: '2.0', id, result: {} });
      return;
    }

    if (method === 'tools/list') {
      const enabledTools = MCP_STUDIO_TOOLS.filter((t) => checkMcpToolPermission(t.name, session.config).allowed).map(
        ({ name, description, inputSchema }) => ({
          name,
          description,
          inputSchema,
        }),
      );
      res.json({
        jsonrpc: '2.0',
        id,
        result: { tools: enabledTools },
      });
      return;
    }

    if (method === 'resources/list') {
      res.json({
        jsonrpc: '2.0',
        id,
        result: {
          resources: [
            {
              uri: 'shoal://document/state',
              name: 'Active Canvas State',
              description: 'Live document dimensions, active tool, brush settings, and layer stack',
              mimeType: 'application/json',
            },
            {
              uri: 'shoal://canvas/snapshot',
              name: 'Composited Canvas PNG',
              description: 'Current visual snapshot of the owner canvas',
              mimeType: 'image/png',
            },
          ],
        },
      });
      return;
    }

    if (method === 'resources/read') {
      const uri = typeof params.uri === 'string' ? params.uri : '';
      try {
        if (uri === 'shoal://document/state') {
          const result = await dispatchMcpCommandToOwner(session, 'get_canvas_state', {});
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'application/json',
                  text: JSON.stringify(result.data ?? {}, null, 2),
                },
              ],
            },
          });
          return;
        }
        if (uri === 'shoal://canvas/snapshot') {
          const result = await dispatchMcpCommandToOwner(session, 'capture_canvas_png', { maxDimension: 768 });
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'image/png',
                  blob: result.imageBase64 || '',
                },
              ],
            },
          });
          return;
        }
        res.status(404).json({
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: `Unknown resource URI: ${uri}` },
        });
      } catch (err) {
        res.status(503).json({
          jsonrpc: '2.0',
          id,
          error: { code: -32000, message: err instanceof Error ? err.message : 'Resource read failed.' },
        });
      }
      return;
    }

    if (method === 'tools/call') {
      const toolName = typeof params.name === 'string' ? params.name : '';
      const toolArgs =
        params.arguments && typeof params.arguments === 'object'
          ? (params.arguments as Record<string, unknown>)
          : {};
      const perm = checkMcpToolPermission(toolName, session.config);
      if (!perm.allowed) {
        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [{ type: 'text', text: perm.reason || 'Tool blocked by owner settings.' }],
          },
        });
        return;
      }

      try {
        const result = await dispatchMcpCommandToOwner(session, toolName, toolArgs);
        if (!result.ok) {
          res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: result.error || `Tool ${toolName} failed.` }],
            },
          });
          return;
        }
        const content: Array<Record<string, unknown>> = [];
        if (result.text) {
          content.push({ type: 'text', text: result.text });
        } else if (result.data) {
          content.push({ type: 'text', text: JSON.stringify(result.data) });
        }
        if (result.imageBase64) {
          content.push({
            type: 'image',
            data: result.imageBase64,
            mimeType: result.mimeType || 'image/png',
          });
        }
        if (content.length === 0) {
          content.push({ type: 'text', text: `Executed ${toolName}` });
        }
        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content,
            structuredContent: result.data,
            isError: false,
          },
        });
      } catch (err) {
        res.json({
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [{ type: 'text', text: err instanceof Error ? err.message : 'Bridge execution failed.' }],
          },
        });
      }
      return;
    }

    res.status(400).json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unsupported MCP method: ${method}` },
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

  // Attach dual noServer WebSocket routers: /ws (shared rooms) + /ws/mcp (strictly private owner MCP bridge)
  const wss = new WebSocketServer({ noServer: true, maxPayload: 20 * 1024 * 1024 });
  const mcpWss = new WebSocketServer({ noServer: true, maxPayload: 15 * 1024 * 1024 });

  server.on('upgrade', (request, socket, head) => {
    const rawUrl = request.url || '/';
    const pathname = rawUrl.split('?')[0];
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (pathname === '/ws/mcp') {
      mcpWss.handleUpgrade(request, socket, head, (ws) => {
        mcpWss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  // Private owner-authenticated WebSocket bridge for MCP tool dispatch
  mcpWss.on('connection', (ws) => {
    let authedSession: McpSessionRecord | null = null;
    const authTimeout = setTimeout(() => {
      if (!authedSession) {
        ws.close(4001, 'MCP bridge authentication timeout');
      }
    }, 5000);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf-8')) as Record<string, unknown>;
        if (!authedSession) {
          if (msg.type !== 'mcp:auth') {
            ws.close(4002, 'Authentication required');
            return;
          }
          const sessionId = typeof msg.sessionId === 'string' ? msg.sessionId.trim() : '';
          const token = typeof msg.token === 'string' ? msg.token.trim() : '';
          const session = VALID_MCP_SESSION_RE.test(sessionId) ? mcpSessions.get(sessionId) : undefined;
          if (!session || !verifyMcpTokenHash(session.tokenHash, token)) {
            ws.close(4003, 'Invalid MCP session credentials');
            return;
          }
          clearTimeout(authTimeout);
          if (session.bridgeWs && session.bridgeWs !== ws && session.bridgeWs.readyState === WebSocket.OPEN) {
            try {
              session.bridgeWs.close(1000, 'Replaced by newer owner tab connection');
            } catch {
              // ignore
            }
          }
          session.bridgeWs = ws;
          session.lastActiveAt = Date.now();
          authedSession = session;
          ws.send(JSON.stringify({ type: 'mcp:ready', sessionId: session.sessionId }));
          return;
        }

        if (msg.type === 'mcp:result' && typeof msg.requestId === 'string') {
          const pending = authedSession.pendingCalls.get(msg.requestId);
          if (pending) {
            clearTimeout(pending.timer);
            authedSession.pendingCalls.delete(msg.requestId);
            pending.resolve({
              requestId: msg.requestId,
              ok: Boolean(msg.ok),
              text: typeof msg.text === 'string' ? msg.text : undefined,
              data: msg.data && typeof msg.data === 'object' ? (msg.data as Record<string, unknown>) : undefined,
              imageBase64: typeof msg.imageBase64 === 'string' ? msg.imageBase64 : undefined,
              mimeType: typeof msg.mimeType === 'string' ? msg.mimeType : undefined,
              error: typeof msg.error === 'string' ? msg.error : undefined,
            });
          }
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.on('close', () => {
      clearTimeout(authTimeout);
      if (authedSession && authedSession.bridgeWs === ws) {
        authedSession.bridgeWs = null;
        rejectPendingMcpCalls(authedSession, 'Owner browser tab disconnected from MCP bridge.');
      }
    });
  });

  // Periodic cleanup of expired unattached MCP sessions (> 2 hours idle)
  const mcpCleanupInterval = setInterval(() => {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const [sid, s] of mcpSessions.entries()) {
      if (!s.bridgeWs && s.lastActiveAt < cutoff) {
        mcpSessions.delete(sid);
      }
    }
  }, 10 * 60 * 1000);
  mcpCleanupInterval.unref?.();

  // Heartbeat sweep clears stale/disconnected tabs so ghost pointers never linger
  const heartbeatInterval = setInterval(() => {
    for (const room of rooms.values()) {
      for (const [cid, client] of room.clients.entries()) {
        if (!client.isAlive) {
          room.clients.delete(cid);
          try {
            client.ws.terminate();
          } catch {
            // ignore
          }
          broadcastRoom(room, {
            type: 'user:left',
            clientId: cid,
            presence: getRoomPresence(room),
          });
          continue;
        }
        client.isAlive = false;
        if (client.ws.readyState === WebSocket.OPEN) {
          try {
            client.ws.ping();
          } catch {
            // ignore
          }
        }
      }
      if (room.clients.size === 0 && room.events.length === 0 && !room.latestSnapshot) {
        rooms.delete(room.id);
      }
    }
  }, 25_000);
  heartbeatInterval.unref?.();

  wss.on('connection', (ws) => {
    let currentRoom: CollabRoom | null = null;
    let clientId = `cl_${crypto.randomBytes(6).toString('hex')}`;

    ws.on('pong', () => {
      if (currentRoom) {
        const c = currentRoom.clients.get(clientId);
        if (c) c.isAlive = true;
      }
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf-8')) as Record<string, unknown>;
        const type = typeof msg.type === 'string' ? msg.type : '';

        if (type === 'room:join') {
          const roomId = typeof msg.roomId === 'string' && VALID_ID_RE.test(msg.roomId) ? msg.roomId.toUpperCase() : 'STUDIO-LOBBY';
          const name = typeof msg.name === 'string' && msg.name.trim() ? msg.name.trim().slice(0, 48) : `Designer ${clientId.slice(-4)}`;
          const requestedColor = typeof msg.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.color) ? msg.color : '';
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

          // If another live tab already holds this clientId (e.g. duplicated browser tab), mint a distinct ID
          const existingSameId = room.clients.get(clientId);
          if (existingSameId && existingSameId.ws !== ws && existingSameId.ws.readyState === WebSocket.OPEN) {
            clientId = `cl_${crypto.randomBytes(6).toString('hex')}`;
          }

          // Assign a distinct collaborator color even when 16+ users join the same room
          const usedColors = new Set(
            Array.from(room.clients.values())
              .filter((c) => c.clientId !== clientId)
              .map((c) => c.color.toUpperCase()),
          );
          const fallbackColor = (() => {
            const hue = (room.clients.size * 137.508) % 360;
            const s = 0.78;
            const l = 0.6;
            const c = (1 - Math.abs(2 * l - 1)) * s;
            const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
            const m = l - c / 2;
            const [r1, g1, b1] =
              hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
            const toHex = (v: number) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
            return `#${toHex(r1)}${toHex(g1)}${toHex(b1)}`;
          })();
          const color =
            requestedColor && !usedColors.has(requestedColor.toUpperCase())
              ? requestedColor
              : COLLAB_COLORS.find((c) => !usedColors.has(c.toUpperCase())) ||
                fallbackColor;

          // Pick the healthiest live peer (lowest WS bufferedAmount) for fresh state handoff
          const existingPeer = Array.from(room.clients.values())
            .filter((c) => c.clientId !== clientId && c.ws.readyState === WebSocket.OPEN)
            .sort((a, b) => a.ws.bufferedAmount - b.ws.bufferedAmount)[0];

          room.clients.set(clientId, {
            ws,
            isAlive: true,
            clientId,
            name,
            color,
            tool: typeof msg.tool === 'string' ? msg.tool.slice(0, 32) : 'brush',
            cursor: null,
            isDrawing: false,
            brushSize: 16,
            activeLayerId: typeof msg.activeLayerId === 'string' ? msg.activeLayerId.slice(0, 64) : null,
            uiCursor: null,
            lastClick: null,
          });

          // Send authoritative snapshot + recent events immediately so joiner never stalls if a peer disconnects
          const pendingEvents = room.events
            .filter((e) => e.ts >= room.snapshotUpdatedAt)
            .slice(-120)
            .map((e) => ({
              eventId: e.id,
              action: e.type,
              senderId: e.senderId,
              senderName: e.senderName,
              payload: e.payload,
            }));

          ws.send(JSON.stringify({
            type: 'room:joined',
            roomId: room.id,
            clientId,
            assignedColor: color,
            presence: getRoomPresence(room),
            snapshot: room.latestSnapshot,
            recentEvents: pendingEvents,
            chat: room.chat.slice(-40),
          }));

          // Also ask the healthiest active peer to send their exact live state if there are live edits
          if (existingPeer && (pendingEvents.length > 0 || !room.latestSnapshot)) {
            existingPeer.ws.send(JSON.stringify({
              type: 'state:request',
              targetClientId: clientId,
            }));
          }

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
        client.isAlive = true;

        if (type === 'state:sync') {
          const snapshot = msg.snapshot && typeof msg.snapshot === 'object' ? (msg.snapshot as Record<string, unknown>) : null;
          const sw = Number(snapshot?.width);
          const sh = Number(snapshot?.height);
          if (
            !snapshot ||
            !Array.isArray(snapshot.layers) ||
            snapshot.layers.length === 0 ||
            snapshot.layers.length > 200 ||
            !Number.isFinite(sw) ||
            !Number.isFinite(sh) ||
            sw < 1 ||
            sh < 1 ||
            sw > 16384 ||
            sh > 16384
          ) {
            return;
          }
          currentRoom.latestSnapshot = snapshot;
          currentRoom.snapshotUpdatedAt = Date.now();
          currentRoom.snapshotRev += 1;
          const forceReplace = Boolean(msg.forceReplace);
          // Also persist to workspace file if it exists so page refresh never loses drawings
          const existingWs = readWorkspace(currentRoom.id);
          if (existingWs) {
            writeWorkspace({
              ...existingWs,
              updatedAt: new Date().toISOString(),
              payload: snapshot,
            });
          }
          const targetClientId = typeof msg.targetClientId === 'string' ? msg.targetClientId : null;
          if (targetClientId) {
            const target = currentRoom.clients.get(targetClientId);
            if (target && target.ws.readyState === WebSocket.OPEN) {
              target.ws.send(JSON.stringify({
                type: 'state:sync',
                senderId: clientId,
                snapshot,
                forceReplace,
              }));
            }
          } else {
            broadcastRoom(currentRoom, {
              type: 'state:sync',
              senderId: clientId,
              snapshot,
              forceReplace,
            }, clientId);
          }
          return;
        }

        if (type === 'cursor:move') {
          const x = Number(msg.x);
          const y = Number(msg.y);
          if (Number.isFinite(x) && Number.isFinite(y)) {
            client.cursor = { x, y };
            if (typeof msg.tool === 'string') client.tool = msg.tool.slice(0, 32);
            if (typeof msg.activeLayerId === 'string') client.activeLayerId = msg.activeLayerId.slice(0, 64);
            client.isDrawing = Boolean(msg.isDrawing);
            if (typeof msg.brushSize === 'number' && Number.isFinite(msg.brushSize)) {
              client.brushSize = Math.max(1, Math.min(500, Math.round(msg.brushSize)));
            }
            broadcastRoom(currentRoom, {
              type: 'cursor:moved',
              clientId,
              name: client.name,
              color: client.color,
              tool: client.tool,
              activeLayerId: client.activeLayerId,
              isDrawing: client.isDrawing,
              brushSize: client.brushSize,
              x,
              y,
            }, clientId, true);
          }
          return;
        }

        if (type === 'cursor:leave') {
          client.cursor = null;
          client.isDrawing = false;
          broadcastRoom(currentRoom, {
            type: 'cursor:left',
            clientId,
          }, clientId, true);
          return;
        }

        if (type === 'presence:update') {
          if (typeof msg.tool === 'string') client.tool = msg.tool.slice(0, 32);
          if (typeof msg.activeLayerId === 'string' || msg.activeLayerId === null) {
            client.activeLayerId = typeof msg.activeLayerId === 'string' ? msg.activeLayerId.slice(0, 64) : null;
          }
          if (typeof msg.name === 'string' && msg.name.trim()) {
            client.name = msg.name.trim().slice(0, 48);
          }
          broadcastRoom(currentRoom, {
            type: 'presence:updated',
            clientId,
            name: client.name,
            color: client.color,
            tool: client.tool,
            activeLayerId: client.activeLayerId,
          }, clientId);
          return;
        }

        if (type === 'canvas:event') {
          const eventId = typeof msg.eventId === 'string' && VALID_ID_RE.test(msg.eventId)
            ? msg.eventId
            : `ev_${crypto.randomBytes(6).toString('hex')}`;
          const action = typeof msg.action === 'string' ? msg.action.slice(0, 48) : '';
          if (!action) return;
          const isEphemeral = action === 'stroke:stream';
          // Skip ephemeral live stroke streaming from persistent room history buffer
          if (!isEphemeral) {
            if (currentRoom.eventIds.has(eventId)) return;
            const entry = {
              id: eventId,
              type: action,
              senderId: clientId,
              senderName: client.name,
              payload: msg.payload ?? null,
              ts: Date.now(),
            };
            currentRoom.events.push(entry);
            currentRoom.eventIds.add(eventId);
            if (currentRoom.events.length > 500) {
              const dropped = currentRoom.events.shift();
              if (dropped) currentRoom.eventIds.delete(dropped.id);
            }
          }

          broadcastRoom(currentRoom, {
            type: 'canvas:event',
            eventId,
            action,
            senderId: clientId,
            senderName: client.name,
            payload: msg.payload ?? null,
          }, clientId, isEphemeral);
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
        if (currentRoom.clients.size === 0 && currentRoom.events.length === 0 && !currentRoom.latestSnapshot) {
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
