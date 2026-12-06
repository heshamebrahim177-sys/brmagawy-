#!/usr/bin/env python3
"""Synthesized sound design: bed + whooshes on transitions + hits on big words."""
import math
import numpy as np
import wave

SR = 48000
DUR = 32.0
N = int(SR * DUR)
t = np.arange(N) / SR
rng = np.random.default_rng(5)

TRANS = [4.0, 12.0, 22.0]
HITS = [0.55, 4.35, 12.35, 22.5]

L = np.zeros(N)
R = np.zeros(N)


def add(sig, at, gain=1.0, pan=0.0):
    i0 = int(at * SR)
    if i0 >= N:
        return
    seg = sig[: N - i0] * gain
    gl = math.sqrt(0.5 * (1.0 - pan))
    gr = math.sqrt(0.5 * (1.0 + pan))
    L[i0:i0 + len(seg)] += seg * gl
    R[i0:i0 + len(seg)] += seg * gr


# ---- 1. bed: low drone + pad, slowly breathing, fades at both ends
lfo = 0.78 + 0.22 * np.sin(2 * math.pi * 0.08 * t - 1.1)
drone = (0.075 * np.sin(2 * math.pi * 55.0 * t) +
         0.045 * np.sin(2 * math.pi * 82.5 * t + 0.7) +
         0.028 * np.sin(2 * math.pi * 110.0 * t + 2.1) +
         0.016 * np.sin(2 * math.pi * 164.8 * t + 0.3))
drone *= lfo

pad_n = rng.normal(0, 1, N)
k = 900
pad = np.convolve(pad_n, np.ones(k) / k, mode='same') * 9.0
pad *= 0.55 + 0.45 * np.sin(2 * math.pi * 0.045 * t + 0.9)

fade = np.ones(N)
fi = int(1.6 * SR)
fo = int(2.2 * SR)
fade[:fi] = np.linspace(0, 1, fi) ** 1.5
fade[-fo:] = np.linspace(1, 0, fo) ** 1.4
bed = (drone * 0.9 + pad * 0.16) * fade
L += bed
R += bed * 0.98


# ---- 2. soft pluck motif so the bed has movement
notes = [220.0, 261.63, 329.63, 392.0, 440.0, 329.63, 261.63, 392.0]
seq = [0, 2, 4, 3, 1, 4, 5, 3]
t0 = 1.0
step = 0.75
i = 0
while t0 < DUR - 2.0:
    f0 = notes[seq[i % len(seq)]]
    ln = 0.9
    n = int(ln * SR)
    tt = np.arange(n) / SR
    e = np.exp(-tt / 0.22)
    tone = (np.sin(2 * math.pi * f0 * tt) * 0.6 +
            np.sin(2 * math.pi * f0 * 2 * tt) * 0.18) * e
    add(tone, t0, 0.055, pan=(-0.35 if i % 2 else 0.35))
    t0 += step
    i += 1


# ---- 3. whooshes on the transitions (band-swept noise)
def whoosh(dur=1.0, lo=0.012, hi=0.32, peak=0.34):
    n = int(dur * SR)
    x = rng.normal(0, 1, n)
    y = np.empty(n)
    acc = 0.0
    for j in range(n):
        a = lo + (hi - lo) * (j / n) ** 1.6
        acc += a * (x[j] - acc)
        y[j] = acc
    y /= max(1e-6, np.max(np.abs(y)))
    p = np.linspace(0, 1, n)
    e = np.where(p < 0.45, (p / 0.45) ** 2.0, np.exp(-(p - 0.45) / 0.16))
    return y * e * peak


for T in TRANS:
    add(whoosh(1.05), T - 0.62, 1.0, pan=0.0)
    add(whoosh(0.85, 0.02, 0.4, 0.22), T - 0.55, 1.0, pan=-0.45)
    add(whoosh(0.85, 0.02, 0.4, 0.22), T - 0.58, 1.0, pan=0.45)


# ---- 4. hits on the big words: sub thump + short click
def thump(dur=0.55, f_hi=135.0, f_lo=44.0, gain=0.5):
    n = int(dur * SR)
    tt = np.arange(n) / SR
    f = f_lo + (f_hi - f_lo) * np.exp(-tt / 0.055)
    ph = 2 * math.pi * np.cumsum(f) / SR
    body = np.sin(ph) * np.exp(-tt / 0.16)
    click_n = int(0.012 * SR)
    click = rng.normal(0, 1, click_n) * np.linspace(1, 0, click_n) ** 2 * 0.5
    out = body
    out[:click_n] += click
    return out * gain


for H in HITS:
    add(thump(), H, 1.0, pan=0.0)
    add(thump(0.4, 200.0, 90.0, 0.16), H, 1.0, pan=0.2)


# ---- 5. riser into each cut
for T in TRANS:
    n = int(0.55 * SR)
    tt = np.arange(n) / SR
    f = 260 * (1 + 3.2 * (tt / 0.55) ** 2)
    ph = 2 * math.pi * np.cumsum(f) / SR
    e = np.linspace(0, 1, n) ** 2.2
    add(np.sin(ph) * e * 0.075, T - 0.55, 1.0, pan=0.0)


# ---- master: gentle soft clip, peak normalize
mix = np.stack([L, R], axis=1)
peak = np.max(np.abs(mix))
mix /= peak
mix = np.tanh(mix * 1.12) / math.tanh(1.12)
_r = float(np.sqrt(np.mean(mix ** 2)))
mix *= (0.135 / _r)
mix = np.tanh(mix * 1.05) / math.tanh(1.05)
_p = float(np.max(np.abs(mix)))
mix *= min(0.80 / _p, 1.6)
mix = np.stack([mix[:, 0], np.roll(mix[:, 1], 0)], axis=1)

pcm = np.clip(mix * 32767.0, -32768, 32767).astype('<i2')
with wave.open('/tmp/audio.wav', 'wb') as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())

rms = float(np.sqrt(np.mean(mix ** 2)))
print('peak %.3f (%.2f dBFS)  rms %.3f (%.2f dBFS)  clipped %d' % (
    np.max(np.abs(mix)), 20 * math.log10(np.max(np.abs(mix)) + 1e-9),
    rms, 20 * math.log10(rms + 1e-9),
    int(np.sum(np.abs(mix) > 0.999))))
