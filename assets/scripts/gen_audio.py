#!/usr/bin/env python3
"""
Pocket Fortress — iOS-Safe Audio Pipeline & Procedural Gapless Loop Generator.

Stages the 5 verified CC0 16-bit PCM .wav SFX from assets/raw/oga_512_retro_sfx/
into public/assets/audio/ (with deterministic procedural fallbacks if raw files
are absent), and synthesizes ambient_fortress.wav as a mathematically gapless
integer-cycle 16-bit PCM loop.
"""

from __future__ import annotations

import math
import random
import shutil
import struct
import wave
from pathlib import Path
from typing import Callable

REPO_ROOT = Path(__file__).resolve().parents[2]
RAW_AUDIO_DIR = REPO_ROOT / "assets" / "raw" / "oga_512_retro_sfx"
OUT_AUDIO_DIR = REPO_ROOT / "public" / "assets" / "audio"

SAMPLE_RATE = 22050
MAX_AMP = 27850  # <= 0.85 * 32767 to prevent clipping


def write_wav_mono_16(path: Path, samples: list[int], framerate: int = SAMPLE_RATE) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(framerate)
        frames = struct.pack(f"<{len(samples)}h", *[max(-32768, min(32767, s)) for s in samples])
        wf.writeframes(frames)


def synth_tap() -> list[int]:
    n = int(0.045 * SAMPLE_RATE)
    phase = 0.0
    out: list[int] = []
    for i in range(n):
        t = i / SAMPLE_RATE
        freq = 880.0 - (440.0 * (i / n))
        phase += 2.0 * math.pi * freq / SAMPLE_RATE
        env = min(1.0, t / 0.003) * math.exp(-t * 65.0)
        val = 0.8 * math.sin(phase) + 0.25 * math.sin(2.0 * phase)
        out.append(int(round(val * env * MAX_AMP * 0.7)))
    return out


def synth_confirm() -> list[int]:
    n = int(0.160 * SAMPLE_RATE)
    out: list[int] = []
    for i in range(n):
        t = i / SAMPLE_RATE
        if t < 0.070:
            val = math.sin(2.0 * math.pi * 523.25 * t)
            env = min(1.0, t / 0.004)
        else:
            dt = t - 0.070
            val = 0.75 * math.sin(2.0 * math.pi * 783.99 * t) + 0.35 * math.sin(2.0 * math.pi * 392.00 * t)
            env = min(1.0, dt / 0.004) * math.exp(-dt * 18.0)
        out.append(int(round(val * env * MAX_AMP * 0.75)))
    return out


def synth_cancel() -> list[int]:
    n = int(0.150 * SAMPLE_RATE)
    phase = 0.0
    out: list[int] = []
    for i in range(n):
        t = i / SAMPLE_RATE
        freq = 310.0 - (125.0 * (i / n))
        phase += (freq / SAMPLE_RATE)
        tri = 4.0 * abs((phase % 1.0) - 0.5) - 1.0
        val = math.tanh(2.5 * tri)
        env = min(1.0, t / 0.005) * math.exp(-t * 20.0)
        out.append(int(round(val * env * MAX_AMP * 0.65)))
    return out


def synth_dig() -> list[int]:
    rng = random.Random(0x5046_4155)
    n = int(0.140 * SAMPLE_RATE)
    phase_thud = 0.0
    out: list[int] = []
    for i in range(n):
        t = i / SAMPLE_RATE
        freq_thud = 160.0 - (85.0 * (i / n))
        phase_thud += 2.0 * math.pi * freq_thud / SAMPLE_RATE
        noise = (rng.random() * 2.0 - 1.0) * math.exp(-t * 45.0)
        thud = math.sin(phase_thud) * math.exp(-t * 30.0)
        ring = 0.2 * math.sin(2.0 * math.pi * 1180.0 * t) * math.exp(-t * 28.0)
        val = 0.45 * noise + 0.55 * thud + ring
        out.append(int(round(val * MAX_AMP * 0.8)))
    return out


def synth_zstep() -> list[int]:
    rng = random.Random(0x5046_4155 + 1)
    n = int(0.060 * SAMPLE_RATE)
    phase = 0.0
    out: list[int] = []
    for i in range(n):
        t = i / SAMPLE_RATE
        freq = 560.0 - (140.0 * (i / n))
        phase += 2.0 * math.pi * freq / SAMPLE_RATE
        transient = (rng.random() * 2.0 - 1.0) if t < 0.002 else 0.0
        val = (0.8 * math.sin(phase) + 0.3 * transient) * math.exp(-t * 55.0)
        out.append(int(round(val * MAX_AMP * 0.7)))
    return out


def synth_ambient_fortress() -> list[int]:
    """
    4.000 s gapless integer-cycle harmonic drone at 22050 Hz (88200 frames).
    Every harmonic (110, 165, 220, 330 Hz) and LFO (0.5, 0.25 Hz) completes an
    exact integer number of cycles over T = 4.0 s, and sin(0) == 0 at i = 0 and i = N.
    """
    duration = 4.0
    n = int(duration * SAMPLE_RATE)
    out: list[int] = []
    for i in range(n):
        t = i / SAMPLE_RATE
        lfo1 = 0.65 + 0.35 * math.cos(2.0 * math.pi * 0.25 * t)
        lfo2 = 0.75 + 0.25 * math.cos(2.0 * math.pi * 0.50 * t)
        drone = (
            0.48 * math.sin(2.0 * math.pi * 110.0 * t)
            + 0.24 * math.sin(2.0 * math.pi * 165.0 * t) * lfo2
            + 0.18 * math.sin(2.0 * math.pi * 220.0 * t) * lfo1
            + 0.10 * math.sin(2.0 * math.pi * 330.0 * t) * lfo2
        )
        edge = 1.0
        if i < 32:
            edge = 0.5 * (1.0 - math.cos(math.pi * i / 32.0))
        elif i >= n - 32:
            edge = 0.5 * (1.0 - math.cos(math.pi * (n - 1 - i) / 32.0))
        out.append(int(round(drone * lfo1 * edge * (MAX_AMP * 0.32))))
    return out


def synth_build() -> list[int]:
    """Double hammer tap on timber/stone."""
    rng = random.Random(0x5046_4244)
    n = int(0.180 * SAMPLE_RATE)
    out: list[int] = []
    for i in range(n):
        t = i / SAMPLE_RATE
        # Hit 1 at t=0, Hit 2 at t=0.075s
        val = 0.0
        for onset, pitch in ((0.0, 240.0), (0.075, 310.0)):
            dt = t - onset
            if dt >= 0.0:
                thud = math.sin(2.0 * math.pi * pitch * dt) * math.exp(-dt * 42.0)
                crack = (rng.random() * 2.0 - 1.0) * math.exp(-dt * 95.0)
                val += 0.65 * thud + 0.35 * crack
        out.append(int(round(max(-1.0, min(1.0, val)) * MAX_AMP * 0.78)))
    return out


def synth_chop() -> list[int]:
    """Crisp axe bite + wood split."""
    rng = random.Random(0x5046_4348)
    n = int(0.130 * SAMPLE_RATE)
    phase = 0.0
    out: list[int] = []
    for i in range(n):
        t = i / SAMPLE_RATE
        freq = 320.0 - 190.0 * (i / n)
        phase += 2.0 * math.pi * freq / SAMPLE_RATE
        bite = (rng.random() * 2.0 - 1.0) * math.exp(-t * 60.0)
        wood = math.sin(phase) * math.exp(-t * 28.0)
        val = 0.50 * bite + 0.55 * wood
        out.append(int(round(max(-1.0, min(1.0, val)) * MAX_AMP * 0.75)))
    return out


def synth_combat() -> list[int]:
    """Metallic blade clash + impact."""
    rng = random.Random(0x5046_4342)
    n = int(0.170 * SAMPLE_RATE)
    out: list[int] = []
    for i in range(n):
        t = i / SAMPLE_RATE
        clang = (
            0.45 * math.sin(2.0 * math.pi * 1040.0 * t)
            + 0.35 * math.sin(2.0 * math.pi * 1580.0 * t)
            + 0.25 * math.sin(2.0 * math.pi * 2210.0 * t)
        ) * math.exp(-t * 24.0)
        impact = (rng.random() * 2.0 - 1.0) * math.exp(-t * 50.0)
        val = 0.65 * clang + 0.40 * impact
        out.append(int(round(max(-1.0, min(1.0, val)) * MAX_AMP * 0.78)))
    return out


def synth_alert() -> list[int]:
    """Urgent two-tone fortress horn/bell chime."""
    n = int(0.280 * SAMPLE_RATE)
    out: list[int] = []
    for i in range(n):
        t = i / SAMPLE_RATE
        if t < 0.120:
            freq = 587.33  # D5
            dt = t
        else:
            freq = 880.00  # A5
            dt = t - 0.120
        env = min(1.0, dt / 0.005) * math.exp(-dt * 12.0)
        val = 0.7 * math.sin(2.0 * math.pi * freq * t) + 0.3 * math.sin(4.0 * math.pi * freq * t)
        out.append(int(round(val * env * MAX_AMP * 0.75)))
    return out


def synth_trade() -> list[int]:
    """Bright coin clink + warm merchant chord."""
    n = int(0.240 * SAMPLE_RATE)
    out: list[int] = []
    for i in range(n):
        t = i / SAMPLE_RATE
        coin = math.sin(2.0 * math.pi * 1760.0 * t) * math.exp(-t * 36.0)
        dt = max(0.0, t - 0.055)
        chord = (
            0.5 * math.sin(2.0 * math.pi * 523.25 * t)
            + 0.35 * math.sin(2.0 * math.pi * 659.25 * t)
            + 0.3 * math.sin(2.0 * math.pi * 783.99 * t)
        ) * (min(1.0, dt / 0.005) * math.exp(-dt * 14.0) if t >= 0.055 else 0.0)
        val = 0.5 * coin + 0.6 * chord
        out.append(int(round(max(-1.0, min(1.0, val)) * MAX_AMP * 0.72)))
    return out


def verify_wav(path: Path, check_loop: bool = False) -> tuple[int, int, int, int]:
    with wave.open(str(path), "rb") as wf:
        ch = wf.getnchannels()
        sw = wf.getsampwidth()
        sr = wf.getframerate()
        nf = wf.getnframes()
        assert sw == 2, f"{path.name}: expected 16-bit PCM (sampwidth=2), got {sw}"
        assert nf > 0, f"{path.name}: empty WAV"
        assert sr in (22050, 44100), f"{path.name}: unexpected sample rate {sr}"
        if check_loop:
            raw = wf.readframes(nf)
            first = struct.unpack_from("<h", raw, 0)[0]
            last = struct.unpack_from("<h", raw, (nf - 1) * 2 * ch)[0]
            diff = abs(first - last)
            assert diff <= 64, f"{path.name}: loop discontinuity {diff} > 64"
        return ch, sw, sr, nf


def main() -> None:
    OUT_AUDIO_DIR.mkdir(parents=True, exist_ok=True)

    cc0_sfx_map: list[tuple[str, str, Callable[[], list[int]]]] = [
        ("sfx_tap.wav", "sfx_menu_move1.wav", synth_tap),
        ("sfx_confirm.wav", "sfx_menu_select1.wav", synth_confirm),
        ("sfx_cancel.wav", "sfx_sounds_error6.wav", synth_cancel),
        ("sfx_dig.wav", "sfx_sounds_impact3.wav", synth_dig),
        ("sfx_zstep.wav", "sfx_menu_move4.wav", synth_zstep),
    ]

    for dst_name, raw_name, fallback_fn in cc0_sfx_map:
        src_path = RAW_AUDIO_DIR / raw_name
        dst_path = OUT_AUDIO_DIR / dst_name
        if src_path.is_file():
            shutil.copyfile(src_path, dst_path)
            origin = f"CC0 ({raw_name})"
        else:
            write_wav_mono_16(dst_path, fallback_fn())
            origin = "procedural fallback"
        ch, sw, sr, nf = verify_wav(dst_path)
        print(f"OK {dst_name} [{origin}]: {ch}ch, {sw*8}-bit, {sr}Hz, {nf} frames")

    procedural_sfx: list[tuple[str, Callable[[], list[int]]]] = [
        ("sfx_build.wav", synth_build),
        ("sfx_chop.wav", synth_chop),
        ("sfx_combat.wav", synth_combat),
        ("sfx_alert.wav", synth_alert),
        ("sfx_trade.wav", synth_trade),
    ]
    for dst_name, fn in procedural_sfx:
        dst_path = OUT_AUDIO_DIR / dst_name
        write_wav_mono_16(dst_path, fn())
        ch, sw, sr, nf = verify_wav(dst_path)
        print(f"OK {dst_name} [procedural]: {ch}ch, {sw*8}-bit, {sr}Hz, {nf} frames")

    ambient_path = OUT_AUDIO_DIR / "ambient_fortress.wav"
    write_wav_mono_16(ambient_path, synth_ambient_fortress())
    ch, sw, sr, nf = verify_wav(ambient_path, check_loop=True)
    print(f"OK ambient_fortress.wav [procedural gapless]: {ch}ch, {sw*8}-bit, {sr}Hz, {nf} frames")


if __name__ == "__main__":
    main()
