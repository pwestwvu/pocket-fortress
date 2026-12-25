import { TICK_MS } from '../shared/constants';
import type { SimCommand, WorkerOutMessage } from '../shared/protocol';
import { SimEngine } from './engine';

interface WorkerScopeLike {
  onmessage: ((ev: MessageEvent<SimCommand>) => void) | null;
  postMessage: (msg: WorkerOutMessage, transfer?: Transferable[]) => void;
}

const workerScope = globalThis as unknown as WorkerScopeLike;

let engine: SimEngine | null = null;
let lastSnapshotAt = 0;

function collectTransferables(msg: WorkerOutMessage): Transferable[] {
  const transfers: Transferable[] = [];
  if (msg.type === 'FRAME_DELTA') {
    for (const c of msg.chunks) {
      transfers.push(c.buffer);
    }
    transfers.push(msg.entities.recordsBuffer, msg.entities.removedIdsBuffer);
  } else if (msg.type === 'WORLD_GENERATED') {
    transfers.push(msg.gridBuffer);
  } else if (msg.type === 'SAVE_EXPORT') {
    transfers.push(msg.compressedBuffer);
  }
  return transfers;
}

function emitMessages(messages: WorkerOutMessage[]): void {
  for (const msg of messages) {
    if (msg.type === 'FRAME_DELTA' && msg.snapshot) {
      lastSnapshotAt = performance.now();
    }
    workerScope.postMessage(msg, collectTransferables(msg));
  }
}

workerScope.onmessage = (ev: MessageEvent<SimCommand>) => {
  const cmd = ev.data;
  try {
    if (!engine) {
      if (cmd.type === 'INIT_WORLD') {
        engine = new SimEngine(cmd.seed);
        emitMessages(engine.initWorld(cmd.seed, cmd.scenario));
      } else {
        engine = new SimEngine(1337);
        emitMessages(engine.handleCommand(cmd));
      }
      return;
    }
    emitMessages(engine.handleCommand(cmd));
  } catch (err) {
    workerScope.postMessage({
      type: 'ERROR',
      message: err instanceof Error ? err.message : String(err),
    });
  }
};

setInterval(() => {
  if (!engine) return;
  const msg = engine.tickFrame();
  if (!msg) return;
  const now = performance.now();
  // Throttle UI snapshots to <= 5 Hz (200 ms) unless chunks changed
  if (msg.chunks.length === 0 && now - lastSnapshotAt < 200 && msg.snapshot) {
    msg.snapshot = undefined;
  } else if (msg.snapshot) {
    lastSnapshotAt = now;
  }
  emitMessages([msg]);
}, TICK_MS);
