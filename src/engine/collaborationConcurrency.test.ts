import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket, WebSocketServer } from 'ws';
import {
  PendingLayerEventBuffer,
  computeSharedUndoPatch,
  diagnoseSettingConflict,
  isPointInsideSelectionBounds,
  mergeRemoteSnapshotLayers,
} from './collabSync';

interface MockLayer {
  id: string;
  name: string;
  ownerId?: string;
  version: number;
}

test('mergeRemoteSnapshotLayers preserves unsynced local layers and active mid-stroke layer', () => {
  const localLayers: MockLayer[] = [
    { id: 'lyr_local_new', name: 'Alice New', ownerId: 'user_alice', version: 1 },
    { id: 'lyr_alice_1', name: 'Alice Active Stroke', ownerId: 'user_alice', version: 99 },
    { id: 'lyr_bg', name: 'Background', version: 1 },
  ];

  const remoteLayers: MockLayer[] = [
    { id: 'lyr_bob_1', name: 'Bob Layer', ownerId: 'user_bob', version: 2 },
    { id: 'lyr_alice_1', name: 'Alice Stale Snapshot', ownerId: 'user_alice', version: 1 },
    { id: 'lyr_bg', name: 'Background', version: 2 },
  ];

  const merged = mergeRemoteSnapshotLayers(localLayers, remoteLayers, {
    localClientId: 'user_alice',
    activeStrokeLayerId: 'lyr_alice_1',
    forceReplace: false,
  });

  // Alice's unsynced new layer survives
  assert.equal(merged[0].id, 'lyr_local_new');
  // Bob's remote layer is included
  assert.ok(merged.some((l) => l.id === 'lyr_bob_1'));
  // Alice's active mid-stroke canvas object (version 99) is NOT clobbered by stale version 1
  const alice1 = merged.find((l) => l.id === 'lyr_alice_1');
  assert.equal(alice1?.version, 99);
  // Background updates to remote version 2
  const bg = merged.find((l) => l.id === 'lyr_bg');
  assert.equal(bg?.version, 2);
});

test('mergeRemoteSnapshotLayers respects forceReplace (e.g. Flatten Image)', () => {
  const localLayers: MockLayer[] = [
    { id: 'lyr_local_new', name: 'Alice New', ownerId: 'user_alice', version: 1 },
  ];
  const remoteLayers: MockLayer[] = [{ id: 'lyr_flat', name: 'Flattened', version: 5 }];
  const replaced = mergeRemoteSnapshotLayers(localLayers, remoteLayers, {
    localClientId: 'user_alice',
    activeStrokeLayerId: 'lyr_local_new',
    forceReplace: true,
  });
  assert.deepEqual(
    replaced.map((l) => l.id),
    ['lyr_flat'],
  );
});

test('computeSharedUndoPatch reverts only local user edits while preserving 10 concurrent collaborators', () => {
  const collaborators: MockLayer[] = Array.from({ length: 10 }, (_, i) => ({
    id: `lyr_peer_${i}`,
    name: `Peer ${i} Layer`,
    ownerId: `peer_${i}`,
    version: 10 + i,
  }));

  const currentLayers: MockLayer[] = [
    { id: 'lyr_alice_extra', name: 'Alice Extra Layer', ownerId: 'user_alice', version: 2 },
    { id: 'lyr_alice_main', name: 'Alice Main (after stroke)', ownerId: 'user_alice', version: 2 },
    ...collaborators,
    { id: 'lyr_bg', name: 'Background', version: 1 },
  ];

  const beforeSnap: MockLayer[] = [
    { id: 'lyr_alice_extra', name: 'Alice Extra Layer', ownerId: 'user_alice', version: 2 },
    { id: 'lyr_alice_main', name: 'Alice Main (after stroke)', ownerId: 'user_alice', version: 2 },
    { id: 'lyr_bg', name: 'Background', version: 1 },
  ];

  const targetSnap: MockLayer[] = [
    { id: 'lyr_alice_main', name: 'Alice Main (before stroke)', ownerId: 'user_alice', version: 1 },
    { id: 'lyr_bg', name: 'Background', version: 1 },
  ];

  const patch = computeSharedUndoPatch(
    currentLayers,
    beforeSnap,
    targetSnap,
    'user_alice',
    'lyr_alice_main',
  );

  // Alice's extra layer was deleted by undo
  assert.deepEqual(patch.deletedLayerIds, ['lyr_alice_extra']);
  // Alice's main layer reverted to version 1
  const aliceMain = patch.mergedLayers.find((l) => l.id === 'lyr_alice_main');
  assert.equal(aliceMain?.version, 1);
  // ALL 10 other users' concurrent layers are 100% preserved with exact live versions!
  for (let i = 0; i < 10; i++) {
    const peerLayer = patch.mergedLayers.find((l) => l.id === `lyr_peer_${i}`);
    assert.ok(peerLayer, `Peer ${i} layer must survive Alice's undo`);
    assert.equal(peerLayer.version, 10 + i);
  }
});

test('PendingLayerEventBuffer queues out-of-order strokes and drains them in exact FIFO order', () => {
  const buf = new PendingLayerEventBuffer<{ seq: number }>(5, 2000);
  const t0 = 10_000;
  buf.enqueue('lyr_remote_1', { seq: 1 }, t0);
  buf.enqueue('lyr_remote_1', { seq: 2 }, t0 + 10);
  buf.enqueue('lyr_remote_1', { seq: 3 }, t0 + 20);
  buf.enqueue('lyr_other', { seq: 99 }, t0 + 25);

  assert.equal(buf.has('lyr_remote_1'), true);
  const drained = buf.drain('lyr_remote_1', t0 + 50);
  assert.deepEqual(
    drained.map((e) => e.seq),
    [1, 2, 3],
  );
  assert.equal(buf.has('lyr_remote_1'), false);
  // Other layer's queue untouched
  assert.equal(buf.has('lyr_other'), true);

  // Expired events are filtered out cleanly
  const expired = buf.drain('lyr_other', t0 + 5000);
  assert.equal(expired.length, 0);
});

test('diagnoseSettingConflict explains every major setting conflict with actionable 1-click fixes', () => {
  const baseLayer = {
    id: 'lyr_1',
    name: 'Ink Layer',
    type: 'raster' as const,
    visible: true,
    locked: false,
    positionLocked: false,
    opacity: 100,
    fillOpacity: 100,
    alphaLock: false,
    maskEnabled: false,
    ownerId: 'user_a',
    ownerName: 'Alice',
  };
  const baseBrush = { opacity: 100, flow: 100 };

  // 1. Valid normal painting -> no conflict
  assert.equal(
    diagnoseSettingConflict({
      tool: 'brush',
      activeLayer: baseLayer,
      brush: baseBrush,
      editingMask: false,
    }),
    null,
  );

  // 2. Locked layer
  const lockedRes = diagnoseSettingConflict({
    tool: 'brush',
    activeLayer: { ...baseLayer, locked: true },
    brush: baseBrush,
    editingMask: false,
  });
  assert.equal(lockedRes?.code, 'layer-locked');
  assert.equal(lockedRes?.actionKind, 'unlock-layer');

  // 3. Position lock on Move tool
  const posLockRes = diagnoseSettingConflict({
    tool: 'move',
    activeLayer: { ...baseLayer, positionLocked: true },
    brush: baseBrush,
    editingMask: false,
  });
  assert.equal(posLockRes?.code, 'position-locked');
  assert.equal(posLockRes?.actionKind, 'unlock-position');

  // 4. Hidden user layers in Shared Workspace
  const hiddenOwnerRes = diagnoseSettingConflict({
    tool: 'brush',
    activeLayer: baseLayer,
    brush: baseBrush,
    editingMask: false,
    hiddenOwnerIds: new Set(['user_a']),
  });
  assert.equal(hiddenOwnerRes?.code, 'owner-hidden');
  assert.equal(hiddenOwnerRes?.actionKind, 'show-owner');

  // 5. Hidden layer
  const hiddenLayerRes = diagnoseSettingConflict({
    tool: 'brush',
    activeLayer: { ...baseLayer, visible: false },
    brush: baseBrush,
    editingMask: false,
  });
  assert.equal(hiddenLayerRes?.code, 'layer-hidden');
  assert.equal(hiddenLayerRes?.actionKind, 'show-layer');

  // 6. Layer 0% opacity
  const zeroLayerOp = diagnoseSettingConflict({
    tool: 'brush',
    activeLayer: { ...baseLayer, opacity: 0 },
    brush: baseBrush,
    editingMask: false,
  });
  assert.equal(zeroLayerOp?.code, 'layer-zero-opacity');
  assert.equal(zeroLayerOp?.actionKind, 'set-layer-opacity-100');

  // 7. Brush 0% opacity
  const zeroBrushOp = diagnoseSettingConflict({
    tool: 'brush',
    activeLayer: baseLayer,
    brush: { opacity: 0, flow: 100 },
    editingMask: false,
  });
  assert.equal(zeroBrushOp?.code, 'brush-zero-opacity');
  assert.equal(zeroBrushOp?.actionKind, 'set-brush-opacity-100');

  // 8. Text/Vector layer without rasterizing
  const textLayerRes = diagnoseSettingConflict({
    tool: 'brush',
    activeLayer: { ...baseLayer, type: 'text' },
    brush: baseBrush,
    editingMask: false,
  });
  assert.equal(textLayerRes?.code, 'non-raster-layer');
  assert.equal(textLayerRes?.actionKind, 'rasterize-layer');

  // 9. Painting outside an active selection
  const outsideSel = diagnoseSettingConflict({
    tool: 'brush',
    activeLayer: baseLayer,
    brush: baseBrush,
    editingMask: false,
    selection: { type: 'rect', x: 100, y: 100, width: 80, height: 80 },
    pointInDoc: { x: 400, y: 400 },
  });
  assert.equal(outsideSel?.code, 'outside-selection');
  assert.equal(outsideSel?.actionKind, 'deselect');
  assert.equal(isPointInsideSelectionBounds({ type: 'rect', x: 100, y: 100, width: 80, height: 80 }, 140, 140), true);

  // 10. Alpha Lock on transparent pixel
  const alphaEmpty = diagnoseSettingConflict({
    tool: 'brush',
    activeLayer: { ...baseLayer, alphaLock: true },
    brush: baseBrush,
    editingMask: false,
    pixelAlphaAtPoint: 0,
  });
  assert.equal(alphaEmpty?.code, 'alpha-lock-empty');
  assert.equal(alphaEmpty?.actionKind, 'disable-alpha-lock');

  // 11. Clone stamp without source
  const noClone = diagnoseSettingConflict({
    tool: 'clone',
    activeLayer: baseLayer,
    brush: baseBrush,
    editingMask: false,
    hasCloneSource: false,
  });
  assert.equal(noClone?.code, 'clone-no-source');
  assert.equal(noClone?.actionKind, 'enable-clone-pick');

  // 12. Mask edit mode while mask disabled
  const maskDisabled = diagnoseSettingConflict({
    tool: 'brush',
    activeLayer: { ...baseLayer, maskEnabled: false },
    brush: baseBrush,
    editingMask: true,
  });
  assert.equal(maskDisabled?.code, 'mask-disabled');
  assert.equal(maskDisabled?.actionKind, 'enable-mask');
});

test('10 concurrent WebSocket collaborators simultaneously upsert layers and broadcast strokes with zero drops', async () => {
  // Spin up an isolated WS room broker matching server.ts fanout semantics to stress-test 10 simultaneous peers
  const server = http.createServer();
  const wss = new WebSocketServer({ server, path: '/ws/collab' });

  interface PeerConn {
    id: string;
    ws: WebSocket;
  }
  const peers = new Map<string, PeerConn>();
  const seenEventIds = new Set<string>();

  wss.on('connection', (ws) => {
    const id = `c_${Math.random().toString(36).slice(2, 9)}`;
    peers.set(id, { id, ws });
    ws.send(JSON.stringify({ type: 'room:joined', clientId: id }));

    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString()) as { type: string; eventId?: string; action?: string; payload?: unknown };
      if (msg.type === 'canvas:event') {
        if (msg.eventId && seenEventIds.has(msg.eventId)) return;
        if (msg.eventId) seenEventIds.add(msg.eventId);
        const out = JSON.stringify({
          type: 'canvas:event',
          eventId: msg.eventId,
          senderId: id,
          action: msg.action,
          payload: msg.payload,
        });
        for (const [peerId, peer] of peers.entries()) {
          if (peerId !== id && peer.ws.readyState === WebSocket.OPEN) {
            peer.ws.send(out);
          }
        }
      }
    });

    ws.on('close', () => {
      peers.delete(id);
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  const CLIENT_COUNT = 10;
  const receivedPerClient: Array<Array<{ action: string; layerId: string }>> = Array.from(
    { length: CLIENT_COUNT },
    () => [],
  );

  const sockets: WebSocket[] = [];
  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, idx) => {
      return new Promise<void>((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/collab`);
        sockets.push(ws);
        ws.on('error', reject);
        ws.on('message', (raw) => {
          const msg = JSON.parse(raw.toString()) as { type: string; action?: string; payload?: { layerId?: string } };
          if (msg.type === 'room:joined') {
            resolve();
          } else if (msg.type === 'canvas:event' && msg.action && msg.payload?.layerId) {
            receivedPerClient[idx].push({ action: msg.action, layerId: msg.payload.layerId });
          }
        });
      });
    }),
  );

  // Every client simultaneously creates a personal layer + sends a stroke commit + sends a duplicate eventId (should dedupe)
  for (let i = 0; i < CLIENT_COUNT; i++) {
    const layerId = `lyr_user_${i}`;
    sockets[i].send(
      JSON.stringify({
        type: 'canvas:event',
        eventId: `ev_upsert_${i}`,
        action: 'layer:upsert',
        payload: { layerId },
      }),
    );
    sockets[i].send(
      JSON.stringify({
        type: 'canvas:event',
        eventId: `ev_stroke_${i}`,
        action: 'stroke:commit',
        payload: { layerId },
      }),
    );
    // Intentional duplicate eventId to verify dedupe
    sockets[i].send(
      JSON.stringify({
        type: 'canvas:event',
        eventId: `ev_stroke_${i}`,
        action: 'stroke:commit',
        payload: { layerId },
      }),
    );
  }

  // Wait briefly for all fanout deliveries
  const expectedPerClient = (CLIENT_COUNT - 1) * 2;
  const deadline = Date.now() + 2000;
  while (
    Date.now() < deadline &&
    receivedPerClient.some((list) => list.length < expectedPerClient)
  ) {
    await new Promise((r) => setTimeout(r, 20));
  }

  for (let i = 0; i < CLIENT_COUNT; i++) {
    assert.equal(
      receivedPerClient[i].length,
      expectedPerClient,
      `Client ${i} should receive all ${expectedPerClient} unique remote events`,
    );
  }

  for (const ws of sockets) ws.close();
  await new Promise<void>((resolve) => wss.close(() => server.close(() => resolve())));
});
