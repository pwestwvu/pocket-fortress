export type SoundKey =
  | 'tap'
  | 'confirm'
  | 'cancel'
  | 'dig'
  | 'zstep'
  | 'build'
  | 'chop'
  | 'combat'
  | 'alert'
  | 'trade'
  | 'ambient';

export type SfxKey = Exclude<SoundKey, 'ambient'>;

const SOUND_FILES: Record<SoundKey, string> = {
  tap: 'assets/audio/sfx_tap.wav',
  confirm: 'assets/audio/sfx_confirm.wav',
  cancel: 'assets/audio/sfx_cancel.wav',
  dig: 'assets/audio/sfx_dig.wav',
  zstep: 'assets/audio/sfx_zstep.wav',
  build: 'assets/audio/sfx_build.wav',
  chop: 'assets/audio/sfx_chop.wav',
  combat: 'assets/audio/sfx_combat.wav',
  alert: 'assets/audio/sfx_alert.wav',
  trade: 'assets/audio/sfx_trade.wav',
  ambient: 'assets/audio/ambient_fortress.wav',
};

const SFX_KEYS: readonly SfxKey[] = [
  'tap',
  'confirm',
  'cancel',
  'dig',
  'zstep',
  'build',
  'chop',
  'combat',
  'alert',
  'trade',
];

const MASTER_VOLUME = 0.68;
const SFX_VOLUME = 0.58;
const AMBIENT_VOLUME = 0.18;

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private buffers = new Map<SoundKey, AudioBuffer>();
  private loading = new Map<SoundKey, Promise<AudioBuffer | null>>();
  private ambientSource: AudioBufferSourceNode | null = null;
  private muted = false;
  private unlocked = false;
  private preloaded = false;
  private boundUnlock = () => this.unlockFromGesture();
  private boundVisibility = () => this.handleVisibilityChange();
  private boundResumeRecovery = () => this.recoverFromInterruption();
  private fetchAbort = new AbortController();
  private boundAbortFetches = () => {
    this.fetchAbort.abort();
  };

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('pointerup', this.boundUnlock, { passive: true });
      window.addEventListener('touchend', this.boundUnlock, { passive: true });
      window.addEventListener('keydown', this.boundUnlock, { passive: true });
      window.addEventListener('pageshow', this.boundResumeRecovery);
      window.addEventListener('focus', this.boundResumeRecovery);
      window.addEventListener('pagehide', this.boundAbortFetches);
      window.addEventListener('beforeunload', this.boundAbortFetches);
      document.addEventListener('visibilitychange', this.boundVisibility);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(
        muted ? 0 : MASTER_VOLUME,
        this.ctx.currentTime
      );
    }
    if (!muted && this.unlocked && !this.ambientSource) {
      void this.startAmbient();
    }
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : MASTER_VOLUME;
      this.masterGain.connect(this.ctx.destination);
      this.ctx.onstatechange = () => {
        if (!this.ctx) return;
        const state = this.ctx.state as string;
        if (state === 'interrupted' || state === 'suspended') {
          this.unlocked = false;
        } else if (state === 'running') {
          this.unlocked = true;
          this.preloadSfx();
          if (!this.muted && !this.ambientSource) {
            void this.startAmbient();
          }
        }
      };
    }
    return this.ctx;
  }

  preloadSfx(): void {
    if (this.preloaded || this.fetchAbort.signal.aborted) return;
    this.preloaded = true;
    for (const key of SFX_KEYS) {
      void this.loadBuffer(key);
    }
  }

  unlockFromGesture(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (ctx.state !== 'running') {
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') {
            this.unlocked = true;
            this.preloadSfx();
            if (!this.muted && !this.ambientSource) {
              void this.startAmbient();
            }
          }
        })
        .catch(() => {
          // Ignore unlock failure until next user gesture
        });
    } else {
      this.unlocked = true;
      this.preloadSfx();
      if (!this.muted && !this.ambientSource) {
        void this.startAmbient();
      }
    }
  }

  private recoverFromInterruption(): void {
    const ctx = this.ctx;
    if (!ctx || document.hidden) return;
    const state = ctx.state as string;
    if (state === 'suspended' || state === 'interrupted') {
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === 'running') {
            this.unlocked = true;
            if (!this.muted && !this.ambientSource) {
              void this.startAmbient();
            }
          }
        })
        .catch(() => {});
    }
  }

  handleVisibilityChange(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const state = ctx.state as string;
    if (document.hidden) {
      if (state === 'running') {
        void ctx.suspend().catch(() => {});
      }
      // Never call suspend() when state === 'interrupted' (throws in WebKit)
    } else if (state === 'suspended' || state === 'interrupted') {
      this.recoverFromInterruption();
    }
  }

  private async loadBuffer(key: SoundKey): Promise<AudioBuffer | null> {
    const existing = this.buffers.get(key);
    if (existing) return existing;
    const pending = this.loading.get(key);
    if (pending) return pending;

    const ctx = this.ensureContext();
    if (!ctx) return null;

    const url = `${import.meta.env.BASE_URL}${SOUND_FILES[key]}`;
    const promise = fetch(url, { signal: this.fetchAbort.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`Audio fetch failed: ${res.status}`);
        return res.arrayBuffer();
      })
      .then((ab) => ctx.decodeAudioData(ab))
      .then((decoded) => {
        this.buffers.set(key, decoded);
        return decoded;
      })
      .catch(() => null);

    this.loading.set(key, promise);
    return promise;
  }

  async play(key: SfxKey): Promise<void> {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;
    const buf = await this.loadBuffer(key);
    if (!buf || this.muted || ctx.state !== 'running') return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const gain = ctx.createGain();
    gain.gain.value = key === 'alert' ? SFX_VOLUME * 0.92 : SFX_VOLUME;
    src.connect(gain);
    gain.connect(this.masterGain);
    src.start(0);
  }

  async startAmbient(): Promise<void> {
    if (this.muted || this.ambientSource) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;
    const buf = await this.loadBuffer('ambient');
    if (!buf || this.muted || this.ambientSource || ctx.state !== 'running') return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = AMBIENT_VOLUME;
    src.connect(gain);
    gain.connect(this.masterGain);
    src.onended = () => {
      if (this.ambientSource === src) {
        this.ambientSource = null;
      }
    };
    src.start(0);
    this.ambientSource = src;
  }

  dispose(): void {
    this.fetchAbort.abort();
    if (typeof window !== 'undefined') {
      window.removeEventListener('pointerup', this.boundUnlock);
      window.removeEventListener('touchend', this.boundUnlock);
      window.removeEventListener('keydown', this.boundUnlock);
      window.removeEventListener('pageshow', this.boundResumeRecovery);
      window.removeEventListener('focus', this.boundResumeRecovery);
      window.removeEventListener('pagehide', this.boundAbortFetches);
      window.removeEventListener('beforeunload', this.boundAbortFetches);
      document.removeEventListener('visibilitychange', this.boundVisibility);
    }
    try {
      this.ambientSource?.stop();
    } catch {
      // Ignore if already stopped
    }
    this.ambientSource = null;
    void this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
