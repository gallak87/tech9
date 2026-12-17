"""Bake the four original Lance and Jump Drive one-shots. Python standard library."""
from array import array
from math import cos, exp, sin, sqrt, tanh, tau
from pathlib import Path
from random import Random
import sys
import wave

RATE = 44100
DEST = Path(__file__).resolve().parents[1] / "assets/audio/sfx"


def voice(name, duration, peak, seed, layers, reflections=()):
    """Mix phase-locked oscillators and independent bands of air into stereo.

    Layers specify milliseconds of delay, attack and decay, then amplitude,
    start/end frequencies, pitch settling time and optional noise filter Q.
    """
    n = round(duration * RATE)
    channels = []
    for side in (-1, 1):
        rng = Random(seed + side)
        samples = [0.] * n
        for delay, attack, decay, level, start, end, settle, *noise in layers:
            phase = prev = older = 0.
            offset = round(RATE * delay / 1000)
            for j in range(offset, n):
                ms = (j - offset) * 1000 / RATE
                hz = end + (start - end) * exp(-ms / settle)
                w = tau * hz / RATE
                if noise:
                    # A swept resonator with energy compensation as its bandwidth
                    # changes. The low end stays centred under the stereo air.
                    r = exp(-0.5 * w / noise[0])
                    drive = sqrt(6 * (1 - r*r)) * sin(w) * rng.uniform(-1, 1)
                    v = drive + 2*r*cos(w)*prev - r*r*older
                    older, prev = prev, v
                else:
                    phase += w
                    v = sin(phase) + 0.16 * sin(2 * phase)
                samples[j] += level * v * (1 - exp(-ms / attack)) * exp(-ms / decay)
        # Feed-forward early reflections, with no feedback or repeated attacks.
        dry = samples.copy()
        for left, right, level in reflections:
            offset = round(RATE * (left if side < 0 else right) / 1000)
            room = 0.
            for i in range(offset, n):
                room += 0.16 * (dry[i - offset] - room)
                samples[i] += level * room
        for j, value in enumerate(samples):
            fade = min(1, (n - 1 - j) / (0.045 * RATE))
            samples[j] = tanh(value) * (0.5 - 0.5 * cos(tau * 0.5 * fade))
        channels.append(samples)
    scale = 32767 * peak / max(abs(v) for ch in channels for v in ch)
    pcm = array('h', (round(v * scale) for pair in zip(*channels) for v in pair))
    if sys.byteorder != 'little':
        pcm.byteswap()
    with wave.open(str(DEST / (name + '.wav')), 'wb') as output:
        output.setparams((2, 2, RATE, n, 'NONE', 'PCM'))
        output.writeframes(pcm.tobytes())


if __name__ == '__main__':
    # The conductive snap and sliding upper partials leave space for the hit
    # even at the inspector's 50 ms firing distance.
    voice('lance-fire', .62, .66, 411, [
        (0, .32, 11, .28, 4600, 1800, 8, 1.1),
        (0, .42, 32, .39, 1780, 390, 15, 1.4),
        (1, .6, 34, .24, 2250, 231, 8),
        (3, 1.3, 44, .30, 672, 103, 13),
        (3, 2, 75, .85, 195, 61, 14),
        (7, 3, 58, .40, 470, 127, 32, 1.0),
        (17, 1, 16, .13, 3390, 880, 11, 2.4),
        (14, 10, 93, .13, 2900, 460, 46, 2.1),
        (39, 27, 103, .1, 515, 162, 49, 4.2),
    ], [(35, 42, .16), (71, 63, .09), (104, 125, .055)])

    # Fast alloy fracture followed by a lower, heavier, asymmetric body.
    voice('lance-hit', .53, .62, 818, [
        (0, .3, 12, .35, 3260, 840, 10, 1.1),
        (1, .8, 46, .48, 890, 176, 26, .85),
        (0, .8, 38, .35, 328, 124, 10),
        (4, 2, 94, .91, 128, 49, 17),
        (10, 4, 85, .28, 207, 94, 57, 1.4),
        (9, .5, 31, .16, 1570, 1490, 25),
        (18, 1, 46, .11, 970, 931, 28),
        (32, 1, 17, .11, 5300, 1900, 17, 2.6),
        (57, 2, 31, .08, 3300, 1150, 24, 1.7),
    ], [(27, 20, .13), (67, 82, .09)])

    # A short piston stroke under a broad upward rush. No sustained whistle.
    voice('jump-activate', .57, .36, 127, [
        (0, 1.8, 33, .26, 710, 296, 26, .88),
        (0, 1.6, 61, .52, 143, 69, 18),
        (8, 7, 62, .25, 195, 450, 101, 1.25),
        (8, 19, 82, .24, 86, 168, 127),
        (10, 32, 83, .17, 488, 2450, 131, 1.08),
        (25, 19, 78, .07, 1840, 3850, 102, .84),
    ])

    # Compression and a quieter magnetic latch on the rebound.
    voice('jump-land', .34, .29, 991, [
        (0, 1.5, 43, .60, 153, 63, 12),
        (0, .8, 34, .26, 604, 190, 15, 1.15),
        (5, 4, 54, .13, 323, 110, 20, .92),
        (49, 1, 13, .13, 1540, 570, 9, 1.65),
        (49, 2, 32, .15, 238, 120, 12),
        (47, 8, 41, .06, 1200, 390, 40, 1.3),
    ])
