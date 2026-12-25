import { describe, expect, it } from 'vitest';
import {
  ENTITY_RECORD_BYTES,
  FULL_CHUNK_BYTES,
  MaterialId,
  TileShape,
  packVisualTileCode,
  unpackVisualMaterial,
  unpackVisualShape,
} from '../../src/shared/constants';
import { readEntityRecord, writeEntityRecord } from '../../src/shared/protocol';
import { SimEngine } from '../../src/sim/engine';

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
