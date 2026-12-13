# ChromaStudio Pro — System Architecture

## 1. Module Overview

- `server.ts`: Express HTTP + WebSocket (`/ws`) backend serving Vite middleware in development and `dist/` in production. Handles `scrypt`-salted authentication, HMAC-SHA256 Bearer tokens, confined project file storage (`data/projects/`), structured logging (`/api/logs`), and room-scoped real-time collaboration.
- `src/engine/`: Pure, UI-independent image processing modules covered by `node:test` unit tests:
  - `filters.ts`: Separable two-pass Gaussian blur, Motion blur, Unsharp mask, Sobel edge detection, Pixelate, Levels, Hue/Saturation, Color Balance, Histogram.
  - `color.ts`: RGB, HSL, HSB, CMYK, Hex conversions and Photoshop swatches/gradients.
  - `vector.ts`: Cubic Bezier evaluation, polyline sampling, bounding boxes, SVG serialization, scanline flood fill.
  - `brush.ts`: Stamp-based brush dab renderer with hardness radial falloff, calligraphy transform, scatter, and jitter.
  - `compositor.ts`: Multi-layer Canvas2D compositor, layer effects renderer, RGB channel isolation, thumbnail generator, and project serializer.
  - `psd.ts`: Binary Adobe `.psd` reader/writer built on `ag-psd`.
  - `shortcuts.ts`: Customizable shortcut registry, key matcher, and collision checker.
- `src/components/`: Modular Photoshop UI (`MenuBar`, `OptionsBar`, `Toolbar`, `CanvasViewport`, `RightPanels`, `FilterModal`, `StudioModals`, `ErrorBoundary`).
- `src/hooks/`: `useCollaboration` (WebSocket client with auto-reconnect and idempotent event deduplication), `usePWAInstall`, `useOnlineStatus`.
- `src/utils/`: IndexedDB offline vault (`offlineStorage.ts`) and structured diagnostic logger (`logger.ts`).

## 2. Security Safeguards

1. **Password Hashing**: Passwords are hashed server-side using `crypto.scryptSync` with per-user 16-byte random salts and verified via `crypto.timingSafeEqual`.
2. **Session Tokens**: Signed with HMAC-SHA256 using `process.env.SESSION_SECRET` (or an ephemeral 32-byte cryptographic secret in memory). Held strictly in client React memory and sent via `Authorization: Bearer`.
3. **Filesystem Confinement**: Project IDs are validated against `^[a-zA-Z0-9_-]{1,64}$` and resolved paths are verified to remain strictly inside `PROJECTS_DIR + path.sep`.
4. **Access Control**: Every `/api/projects*` endpoint verifies authentication and checks `project.ownerId === req.user.uid` (or collaborator membership).
5. **Safe Rendering**: No `innerHTML` or `dangerouslySetInnerHTML`; SVG exports escape attribute values.

## 3. Real-Time WebSocket Protocol (`/ws`)

- `room:join` -> Server responds with `room:joined` containing active presence, recent events, and room chat, and broadcasts `user:joined`.
- `cursor:move` -> Throttled at ~22fps on the client; server relays `cursor:moved` to room peers.
- `canvas:event` -> Carries unique `eventId` (deduplicated server- and client-side for idempotency) for `stroke:commit`, `layer:update`, and `vector:add`.
- `chat:send` -> Broadcasts `chat:message` to all connected room clients.
