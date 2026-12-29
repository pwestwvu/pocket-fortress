import { describe, expect, it } from 'vitest';
import {
  DesignationType,
  ENTITY_RECORD_BYTES,
  FULL_CHUNK_BYTES,
  MAP_DEPTH,
  MaterialId,
  TileFlag,
  TileShape,
  packVisualTileCode,
  unpackVisualMaterial,
  unpackVisualShape,
} from '../../src/shared/constants';
import { readEntityRecord, writeEntityRecord } from '../../src/shared/protocol';
import { SimEngine } from '../../src/sim/engine';
import { decodeSimSave } from '../../src/sim/serialization';

describe('Shared Binary Codecs', () => {
  it('packs and unpacks visualTileCode accurately', () => {
    const code = packVisualTileCode(TileShape.WALL, MaterialId.SPECKLE_GRANITE);
    expect(unpackVisualShape(code)).toBe(TileShape.WALL);
    expect(unpackVisualMaterial(code)).toBe(MaterialId.SPECKLE_GRANITE);
  });

  it('encodes and decodes 16-byte EntityDelta records', () => {
    const buf = new ArrayBuffer(ENTITY_RECORD_BYTES);
    const view = new DataView(buf);
    writeEntityRecord(view, 0, {
      id: 7,
      sprite: 52,
      xFp: 48 * 256 + 128,
      yFp: 47 * 256,
      z: 3,
      kind: 1,
      facing: 2,
      selected: true,
      hostile: false,
      hpPct: 95,
      status: 1,
      badge: 57,
    });

    const out = readEntityRecord(view, 0);
    expect(out.id).toBe(7);
    expect(out.sprite).toBe(52);
    expect(out.xFp).toBe(48 * 256 + 128);
    expect(out.yFp).toBe(47 * 256);
    expect(out.z).toBe(3);
    expect(out.facing).toBe(2);
    expect(out.selected).toBe(true);
    expect(out.hostile).toBe(false);
    expect(out.hpPct).toBe(95);
    expect(out.badge).toBe(57);
  });
});

describe('SimEngine Determinism & Performance', () => {
  it('produces identical state and EntityDelta buffers for the same seed', () => {
    const a = new SimEngine(4242);
    const b = new SimEngine(4242);

    a.handleCommand({ type: 'STEP_TICKS', count: 50 });
    b.handleCommand({ type: 'STEP_TICKS', count: 50 });

    const deltaA = a.flushFrameDelta(true);
    const deltaB = b.flushFrameDelta(true);

    expect(deltaA.tick).toBe(50);
    expect(deltaB.tick).toBe(50);
    expect(deltaA.entities.count).toBe(7);
    expect(deltaA.entities.recordsBuffer.byteLength).toBe(7 * ENTITY_RECORD_BYTES);
    expect(new Uint8Array(deltaA.entities.recordsBuffer)).toEqual(
      new Uint8Array(deltaB.entities.recordsBuffer)
    );
    expect(deltaA.snapshot?.calendarLabel).toBe(deltaB.snapshot?.calendarLabel);
    expect(deltaA.snapshot?.surfaceZ).toBe(3);
  });

  it('emits 5,120-byte FullChunk diffs and completes ticks within < 8 ms budget', () => {
    const engine = new SimEngine(1337);
    const initMsgs = engine.initWorld(1337, 'm0_diorama');
    const ready = initMsgs[0];
    const delta = initMsgs[1];
    expect(ready.type).toBe('READY');
    expect(delta.type).toBe('FRAME_DELTA');
    if (delta.type === 'FRAME_DELTA') {
      expect(delta.chunks.length).toBeGreaterThanOrEqual(9);
      expect(delta.chunks[0].buffer.byteLength).toBe(FULL_CHUNK_BYTES);
    }

    const t0 = performance.now();
    engine.handleCommand({ type: 'STEP_TICKS', count: 50 });
    const elapsedPerTick = (performance.now() - t0) / 50;
    expect(elapsedPerTick).toBeLessThan(8);
  });

  it('supports live dig designations and miner completion', () => {
    const engine = new SimEngine(1337);
    // Z=1 has a carved room (40..56, 42..54) surrounded by Specklegranite walls at x=39
    engine.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'dig',
      rect: { x0: 39, y0: 47, x1: 39, y1: 48 },
      z: 1,
    });
    const before = engine.flushFrameDelta(true);
    expect(before.snapshot?.designatedDigCount).toBe(2);

    // Step enough ticks for a miner on Z=1 to reach (39, 47) and mine it
    engine.handleCommand({ type: 'STEP_TICKS', count: 80 });
    const after = engine.flushFrameDelta(true);
    expect(after.snapshot?.designatedDigCount).toBeLessThan(2);
  });
});

function typedArraysEqual(a: ArrayBufferView, b: ArrayBufferView): boolean {
  const ua = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  const ub = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
  if (ua.byteLength !== ub.byteLength) return false;
  for (let i = 0; i < ua.byteLength; i++) {
    if (ua[i] !== ub[i]) return false;
  }
  return true;
}

describe('M1 Fortress 96x96x40 Engine & Serialization', () => {
  it('generates deterministic 96x96x40 fortress world with proper strata and reveal flags', () => {
    const a = new SimEngine(9001);
    const b = new SimEngine(9001);
    const initA = a.initWorld(9001, 'fortress');
    b.initWorld(9001, 'fortress');

    expect(a.getSurfaceZ()).toBe(24);
    expect(a.getActiveZ()).toBe(24);
    expect(typedArraysEqual(a.grid.shape, b.grid.shape)).toBe(true);
    expect(typedArraysEqual(a.grid.materialId, b.grid.materialId)).toBe(true);
    expect(typedArraysEqual(a.grid.flags, b.grid.flags)).toBe(true);

    // Bedrock at z=0
    expect(a.grid.materialId[a.grid.index(10, 10, 0)]).toBe(MaterialId.BEDROCK);
    // Deep rock away from stairwell starts unrevealed
    expect(a.grid.flags[a.grid.index(10, 10, 10)] & TileFlag.REVEALED).toBe(0);
    // Surface z=24 starts revealed & lit
    const surfFlags = a.grid.flags[a.grid.index(50, 50, 24)];
    expect(surfFlags & TileFlag.REVEALED).toBeTruthy();
    expect(surfFlags & TileFlag.OUTSIDE).toBeTruthy();
    expect(surfFlags & TileFlag.LIGHT_ABOVE_GROUND).toBeTruthy();

    // Initial initWorld emits [activeZ - 1, activeZ] = 18 chunks
    const deltaA = initA[1];
    expect(deltaA.type).toBe('FRAME_DELTA');
    if (deltaA.type === 'FRAME_DELTA') {
      expect(deltaA.chunks.length).toBe(18);
      expect(deltaA.snapshot?.minZ).toBe(0);
      expect(deltaA.snapshot?.maxZ).toBe(MAP_DEPTH - 1);
      expect(deltaA.snapshot?.surfaceZ).toBe(24);
    }
  });

  it('meets < 8 ms single-tick budget on 96x96x40 fortress', () => {
    const engine = new SimEngine(1337);
    engine.initWorld(1337, 'fortress');
    const t0 = performance.now();
    engine.handleCommand({ type: 'STEP_TICKS', count: 50 });
    const elapsedPerTick = (performance.now() - t0) / 50;
    expect(elapsedPerTick).toBeLessThan(8);
  });

  it('emits newly visited z-slices on SET_VIEW_Z across 0..MAP_DEPTH-1 without redundant re-sends', () => {
    const engine = new SimEngine(1337);
    engine.initWorld(1337, 'fortress');

    // Visit z = 10 -> should emit slices 10 and 9 (18 chunks)
    const visit10 = engine.handleCommand({ type: 'SET_VIEW_Z', z: 10 })[0];
    expect(visit10.type).toBe('FRAME_DELTA');
    if (visit10.type === 'FRAME_DELTA') {
      expect(visit10.chunks.length).toBe(18);
      expect(visit10.snapshot?.activeZ).toBe(10);
    }

    // Revisit z = 24 -> already sent on init, 0 full chunks
    const revisit24 = engine.handleCommand({ type: 'SET_VIEW_Z', z: 24 })[0];
    if (revisit24.type === 'FRAME_DELTA') {
      expect(revisit24.chunks.length).toBe(0);
      expect(revisit24.snapshot?.activeZ).toBe(24);
    }

    // Clamping out-of-bounds z
    const clampHigh = engine.handleCommand({ type: 'SET_VIEW_Z', z: 99 })[0];
    if (clampHigh.type === 'FRAME_DELTA') {
      expect(clampHigh.snapshot?.activeZ).toBe(MAP_DEPTH - 1);
    }
    const clampLow = engine.handleCommand({ type: 'SET_VIEW_Z', z: -5 })[0];
    if (clampLow.type === 'FRAME_DELTA') {
      expect(clampLow.snapshot?.activeZ).toBe(0);
    }
  });

  it('handles ISSUE_DESIGNATION subTools and CONTEXT_ACTIONs', () => {
    const engine = new SimEngine(1337);
    engine.initWorld(1337, 'fortress');

    // Designate channel on surface floor (50, 52, 24)
    engine.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'dig',
      subTool: 'channel',
      rect: { x0: 50, y0: 52, x1: 50, y1: 52 },
      z: 24,
    });
    const cIdx = engine.grid.index(50, 52, 24);
    expect(engine.grid.designation[cIdx]).toBe(DesignationType.CHANNEL);

    // Prioritize job & forbid toggle via CONTEXT_ACTION
    engine.handleCommand({
      type: 'CONTEXT_ACTION',
      actionId: 'prioritize_job',
      x: 50,
      y: 52,
      z: 24,
    });
    engine.handleCommand({
      type: 'CONTEXT_ACTION',
      actionId: 'forbid_toggle',
      x: 50,
      y: 52,
      z: 24,
    });
    expect(engine.grid.flags[cIdx] & TileFlag.FORBIDDEN).toBeTruthy();

    // Inspect tile reflects Forbidden + Channel Queued
    engine.handleCommand({ type: 'INSPECT_AT', x: 50, y: 52, z: 24 });
    const snap = engine.flushFrameDelta(true).snapshot;
    expect(snap?.inspected?.kind).toBe('tile');
    if (snap?.inspected?.kind === 'tile') {
      expect(snap.inspected.flagsLabel).toContain('Forbidden');
      expect(snap.inspected.designationLabel).toBe('Channel Queued');
    }

    // Cancel designation via CONTEXT_ACTION
    engine.handleCommand({
      type: 'CONTEXT_ACTION',
      actionId: 'cancel_designation',
      x: 50,
      y: 52,
      z: 24,
    });
    expect(engine.grid.designation[cIdx]).toBe(DesignationType.NONE);

    // Smooth designation on stone wall (40, 46, 22)
    engine.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'dig',
      subTool: 'smooth',
      rect: { x0: 40, y0: 46, x1: 40, y1: 46 },
      z: 22,
    });
    expect(engine.grid.designation[engine.grid.index(40, 46, 22)]).toBe(
      DesignationType.SMOOTH
    );
  });

  it('round-trips full 96x96x40 state through REQUEST_SAVE and LOAD_SAVE and rejects corruption', () => {
    const engineA = new SimEngine(2026);
    engineA.initWorld(2026, 'fortress');
    engineA.handleCommand({ type: 'SET_VIEW_Z', z: 22 });
    engineA.handleCommand({
      type: 'ISSUE_DESIGNATION',
      tool: 'dig',
      subTool: 'mine',
      rect: { x0: 40, y0: 47, x1: 40, y1: 48 },
      z: 22,
    });
    engineA.handleCommand({ type: 'STEP_TICKS', count: 30 });

    const saveMsgs = engineA.handleCommand({ type: 'REQUEST_SAVE', slotId: 'slot-1' });
    expect(saveMsgs[0].type).toBe('SAVE_EXPORT');
    if (saveMsgs[0].type !== 'SAVE_EXPORT') return;

    const buf = saveMsgs[0].compressedBuffer;
    const engineB = new SimEngine(1);
    const loadMsgs = engineB.handleCommand({ type: 'LOAD_SAVE', buffer: buf });
    expect(loadMsgs[0].type).toBe('READY');
    expect(loadMsgs[1].type).toBe('FRAME_DELTA');

    expect(engineB.getTick()).toBe(engineA.getTick());
    expect(engineB.getActiveZ()).toBe(22);
    expect(engineB.getSurfaceZ()).toBe(24);
    expect(typedArraysEqual(engineB.grid.shape, engineA.grid.shape)).toBe(true);
    expect(typedArraysEqual(engineB.grid.materialId, engineA.grid.materialId)).toBe(true);
    expect(typedArraysEqual(engineB.grid.flags, engineA.grid.flags)).toBe(true);
    expect(typedArraysEqual(engineB.grid.designation, engineA.grid.designation)).toBe(true);
    expect(typedArraysEqual(engineB.grid.overlay, engineA.grid.overlay)).toBe(true);

    // Corrupt a byte in the payload -> decodeSimSave must throw CRC32 mismatch
    const corrupt = new Uint8Array(buf.slice(0));
    corrupt[corrupt.byteLength - 10] ^= 0xff;
    expect(() => decodeSimSave(corrupt)).toThrow(/CRC32/i);

    // Bad magic header -> throws
    const badMagic = new Uint8Array(buf.slice(0));
    badMagic[0] = 0x58;
    expect(() => decodeSimSave(badMagic)).toThrow(/magic/i);
  });

  it('tracks SET_SPEED seq in UiSnapshot and resets speedSeq on INIT_WORLD', () => {
    const engine = new SimEngine(1337);
    const initMsgs = engine.initWorld(1337, 'fortress');
    const initDelta = initMsgs[1];
    expect(initDelta.type).toBe('FRAME_DELTA');
    if (initDelta.type === 'FRAME_DELTA') {
      expect(initDelta.snapshot?.speedSeq).toBe(0);
      expect(initDelta.snapshot?.speed).toBe(1);
      expect(initDelta.snapshot?.paused).toBe(false);
    }

    const pauseDelta = engine.handleCommand({ type: 'SET_SPEED', speed: 0, seq: 4 })[0];
    if (pauseDelta.type === 'FRAME_DELTA') {
      expect(pauseDelta.snapshot?.paused).toBe(true);
      expect(pauseDelta.snapshot?.speedSeq).toBe(4);
    }

    const speed4Delta = engine.handleCommand({ type: 'SET_SPEED', speed: 4, seq: 5 })[0];
    if (speed4Delta.type === 'FRAME_DELTA') {
      expect(speed4Delta.snapshot?.paused).toBe(false);
      expect(speed4Delta.snapshot?.speed).toBe(4);
      expect(speed4Delta.snapshot?.speedSeq).toBe(5);
    }
  });

  it('pauses tickFrame() on speed 0 and advances tickCount by 1, 2, 4 for speed 1 | 2 | 4 with INIT_WORLD + SET_SPEED replay', () => {
    const engine = new SimEngine(1337);
    engine.handleCommand({ type: 'INIT_WORLD', seed: 1337, scenario: 'fortress' });
    // Replay pre-init SET_SPEED (paused) immediately after INIT_WORLD
    const replayPause = engine.handleCommand({ type: 'SET_SPEED', speed: 0, seq: 1 })[0];
    expect(replayPause.type).toBe('FRAME_DELTA');
    if (replayPause.type === 'FRAME_DELTA') {
      expect(replayPause.snapshot?.paused).toBe(true);
      expect(replayPause.snapshot?.speed).toBe(1);
      expect(replayPause.snapshot?.speedSeq).toBe(1);
    }

    expect(engine.getTick()).toBe(0);
    expect(engine.tickFrame()).toBeNull();
    expect(engine.getTick()).toBe(0);

    // Speed 1x -> +1 tick per tickFrame()
    engine.handleCommand({ type: 'SET_SPEED', speed: 1, seq: 2 });
    const frame1 = engine.tickFrame();
    expect(frame1).not.toBeNull();
    expect(engine.getTick()).toBe(1);

    // Speed 2x -> +2 ticks per tickFrame()
    engine.handleCommand({ type: 'SET_SPEED', speed: 2, seq: 3 });
    const frame2 = engine.tickFrame();
    expect(frame2).not.toBeNull();
    expect(engine.getTick()).toBe(3);

    // Speed 4x -> +4 ticks per tickFrame()
    engine.handleCommand({ type: 'SET_SPEED', speed: 4, seq: 4 });
    const frame4 = engine.tickFrame();
    expect(frame4).not.toBeNull();
    expect(engine.getTick()).toBe(7);

    // Pause again -> null and tickCount stays 7
    engine.handleCommand({ type: 'SET_SPEED', speed: 0, seq: 5 });
    expect(engine.tickFrame()).toBeNull();
    expect(engine.getTick()).toBe(7);
  });
});
