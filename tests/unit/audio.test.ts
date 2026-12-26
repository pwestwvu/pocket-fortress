import { afterEach, describe, expect, it, vi } from 'vitest';
import { AudioManager } from '../../src/audio/AudioManager';

describe('AudioManager', () => {
  const originalFetch = globalThis.fetch;
  const originalWindow = (globalThis as unknown as { window?: unknown }).window;
  const originalDocument = (globalThis as unknown as { document?: unknown }).document;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) {
      delete (globalThis as unknown as { window?: unknown }).window;
    } else {
      (globalThis as unknown as { window?: unknown }).window = originalWindow;
    }
    if (originalDocument === undefined) {
      delete (globalThis as unknown as { document?: unknown }).document;
    } else {
      (globalThis as unknown as { document?: unknown }).document = originalDocument;
    }
    vi.restoreAllMocks();
  });

  it('passes fetchAbort.signal to fetch() in loadBuffer() and aborts on dispose()', async () => {
    const fetchCalls: Array<{ input: unknown; init?: RequestInit }> = [];
    globalThis.fetch = vi.fn((input: unknown, init?: RequestInit) => {
      fetchCalls.push({ input, init });
      return new Promise<Response>(() => {
        // Keep in-flight so we can verify signal state before and after dispose()
      });
    }) as unknown as typeof fetch;

    class MockAudioContext {
      state: AudioContextState = 'running';
      currentTime = 0;
      destination = {} as AudioDestinationNode;
      onstatechange: (() => void) | null = null;
      createGain() {
        return {
          gain: { value: 1, setValueAtTime: vi.fn() },
          connect: vi.fn(),
        } as unknown as GainNode;
      }
      createBufferSource() {
        return {
          buffer: null,
          loop: false,
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        } as unknown as AudioBufferSourceNode;
      }
      decodeAudioData = vi.fn(async () => ({}) as AudioBuffer);
      resume = vi.fn(async () => {});
      suspend = vi.fn(async () => {});
      close = vi.fn(async () => {});
    }

    (globalThis as unknown as { window: unknown }).window = {
      AudioContext: MockAudioContext,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    (globalThis as unknown as { document: unknown }).document = {
      hidden: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };

    const manager = new AudioManager();
    manager.unlockFromGesture();
    void manager.play('tap');

    expect(fetchCalls.length).toBeGreaterThanOrEqual(1);
    const tapCall = fetchCalls.find((c) => String(c.input).includes('sfx_tap'));
    expect(tapCall).toBeDefined();
    const signal = tapCall?.init?.signal;
    expect(signal).toBeInstanceOf(AbortSignal);
    expect(signal?.aborted).toBe(false);

    manager.dispose();
    expect(signal?.aborted).toBe(true);
  });
});
