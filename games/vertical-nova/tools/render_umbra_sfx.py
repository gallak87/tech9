"""Bake Umbra's lensing and time-dilation voice with NumPy and SciPy."""
from pathlib import Path

import numpy as np
from numpy import cos, exp, pi, sin, tanh
from scipy.interpolate import CubicSpline
from scipy.io.wavfile import write
from scipy.signal import butter, fftconvolve, sosfilt

RATE = 44100
DEST = Path(__file__).resolve().parents[1] / "assets/audio/sfx/circuits/umbra-lensing.wav"
rng = np.random.default_rng(73465)
t = np.arange(4 * RATE) / RATE


def smooth(x):
    z = np.clip(x, 0, 1)
    return z * z * (3 - 2 * z)


def norm(x):
    return x / np.std(x)


def phase(hz):
    return np.cumsum(hz) * (2 * pi / RATE)


def wind(low, high):
    band = butter(2, (low, high), "bandpass", fs=RATE, output="sos")
    return norm(sosfilt(band, rng.normal(size=t.size)))


def resonant(hz, width):
    angle = phase(hz)
    return 0.74 * (wind(2, width) * sin(angle) + wind(2, width) * cos(angle))


def jitter(hz):
    grid = np.arange(0, t[-1] + 2 / hz, 1 / hz)
    return CubicSpline(grid, rng.normal(size=grid.size))(t)


def delay(x, seconds):
    return np.interp(t - seconds, t, x, left=0, right=0)


def diffuse(x, decay):
    dt = np.arange(round(5 * decay * RATE)) / RATE
    impulse = rng.normal(size=dt.size) * smooth((dt - 0.013) / 0.034) * exp(-dt / decay)
    band = butter(2, (245, 3900), "bandpass", fs=RATE, output="sos")
    return fftconvolve(sosfilt(band, x), impulse / np.linalg.norm(impulse))[:t.size]


# One acquisition, then a held field. The live acceleration supplies the
# envelope, release and reversal so the ship can linger in either lobe.
load = smooth(t / 0.73) * (0.93 + 0.06 * sin(t * 2.6))
rise = np.maximum(0, np.gradient(load) * RATE) / 1.95


def lens():
    kick = smooth(t / 0.086) * exp(-np.maximum(0, t - 0.086) / 0.21)
    pitch = 142 - 46 * load + 19 * rise - 12 * kick + 1.35 * jitter(2.7)
    p = phase(pitch)
    fm = phase(pitch * (1.005 + 0.035 * load) + 0.3)
    bow = 0.4 + 0.55 * load + 0.17 * sin(phase(2.5 + 2 * load))
    core = 0.45 * sin(p + bow * sin(fm)) + 0.28 * sin(2 * p + 0.28 * sin(0.97 * p))
    core += 0.22 * sin(0.5 * p) + 0.21 * sin(p * 1.011 + 0.8 * sin(p * 1.503))
    core += 0.28 * resonant(1.5 * pitch, 15) + 0.25 * resonant(2.05 * pitch, 24)
    body = tanh(1.45 * (core + 0.22 * wind(82, 312)))
    sweep = phase(96 + 201 * exp(-t * 9))
    onset = kick * (0.64 * sin(sweep + 0.2 * sin(2 * sweep)) + 0.21 * wind(158, 820))

    # A delayed copy stretches against the original. The fine overtones
    # separate from one another as the ship's silhouette stretches.
    rush = wind(195, 1420)
    arc = 0.22 * rush - 0.17 * delay(rush, 0.00061 + 0.0015 * load)
    arc += 0.2 * resonant(940 - 565 * load + 67 * rise, 72)
    arc += 0.125 * resonant(380 + 610 * load + 26 * jitter(5), 39)
    glint = np.zeros_like(t)
    for ratio, volume in [(3.02, 0.074), (4.03, 0.062), (5.97, 0.044),
                          (8.06, 0.031), (10.91, 0.018)]:
        hz = ratio * (125 - 40 * load + 5 * rise + 2.1 * jitter(4))
        q = phase(hz + 27 * load * (ratio - 5))
        pair = sin(q + 0.34 * sin(p)) + 0.7 * sin(q + phase(3 + ratio * 0.63 + 1.2 * jitter(1.7)))
        glint += volume * pair * (0.68 + 0.21 * jitter(5))
    out = 0.8 * body + 0.66 * onset + arc * (0.53 + 0.54 * rise) + 1.55 * glint
    return out + 0.19 * diffuse(out, 0.123)


def dilation():
    # Slowing ripples over a continuous descending tone.
    rate = 12.7 - 10.1 * load ** 0.82 + 0.26 * jitter(2)
    q = phase(rate)
    wash = wind(117, 1250)
    current = 0.03 * wind(720, 1750) + 0.15 * (
        wash + delay(wash, 0.0015 + 0.00122 * sin(q * 0.4))
        - 0.65 * delay(wash, 0.0033 + 0.0023 * sin(q * 0.29))
    )
    tone = (75 + 187 * exp(-t * 1.39)) * (1 + 0.013 * jitter(5))
    z = phase(tone)
    motion = (1 - cos(q)) * 0.5
    depth = 0.16 + 0.78 * motion ** 1.4
    slow = phase(tone * (1.5 + 0.008 * sin(q * 0.22)))
    ripple = sin(z + 0.4 * sin(2 * z + q) + 0.75 * sin(q)) + 0.45 * sin(slow + 0.52 * sin(z))
    current += (0.35 * ripple + 0.24 * resonant(tone * 2.06, 13)) * (0.67 + 0.33 * motion)
    current += 0.18 * sin(2 * z + 1.1 * sin(q * 0.7) + depth * sin(slow))
    bubbles = np.zeros_like(t)
    at = 0.134
    while at < t[-1]:
        i = int(at * RATE)
        age = np.maximum(0, t - at)
        hz = (172 + 142 * (1 - load[i])) * rng.uniform(0.92, 1.08)
        duration = 0.065 + 0.13 * load[i]
        attack = 0.016 + 0.019 * load[i]
        rev = phase(hz * (1 + 0.86 * exp(-age / (duration * 0.5))))
        env = smooth(age / attack) * exp(-np.maximum(0, age - attack) / (duration * 0.51))
        bubbles += env * (0.59 * sin(rev + 0.42 * sin(2.03 * rev)) + 0.28 * wind(160, 820))
        at += 1 / rate[i]
    echo = delay(bubbles, 0.075 + 0.108 * load) + 0.54 * delay(bubbles, 0.159 + 0.219 * load)
    edge = sosfilt(butter(2, 290, "highpass", fs=RATE, output="sos"), bubbles)
    out = 0.76 * current + 0.78 * bubbles + 0.34 * echo + 0.36 * edge
    out += 0.21 * resonant(770 - 410 * load, 44)
    return out + 0.26 * diffuse(out, 0.19)


def render():
    mix = 0.84 * norm(lens()) + (0.31 + 0.18 * load) * norm(dilation())
    clean = sosfilt(butter(2, 36, "highpass", fs=RATE, output="sos"), mix)
    out = tanh(norm(clean) * 0.235) * smooth(t / 0.018)
    # Return to 1 s, immediately after the attack. Overlap the preceding
    # 160 ms at the end of the loop so both value and slope are continuous.
    count = round(0.16 * RATE)
    angle = smooth(np.linspace(0, 1, count)) * pi / 2
    out[-count:] = out[-count:] * cos(angle) + out[RATE-count:RATE] * sin(angle)
    out *= 10 ** (-18 / 20) / np.std(out[RATE:])
    assert np.max(np.abs(out)) < 0.99
    write(DEST, RATE, np.round(32767 * out).astype("<i2"))


if __name__ == "__main__":
    render()
