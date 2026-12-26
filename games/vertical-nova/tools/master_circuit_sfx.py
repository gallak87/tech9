"""Master isolated Small-SFX circuit takes. Use the MLX environment's NumPy."""

import argparse
from pathlib import Path
import wave

import numpy as np

RATE = 44100
DESTINATION = Path(__file__).resolve().parents[1] / "assets/audio/sfx/circuits"
# Start, end and equal-power overlap in seconds. Preserve each loop's
# fluctuations, excluding the model's fades and making the seam mid-take.
CUTS = {
    "fountain": (0.08, 6.14, 0.46),
    "funnel": (1.22, 6.50, 0.78),
    "diesel": (0.08, 5.42, 0.34),
    "roof": (0.115, 2.73, 0),
    "pole": (1.317, 2.34, 0),
}


def master(name, raw):
    start, end, overlap = (round(t * RATE) for t in CUTS[name])
    with wave.open(str(raw)) as take:
        assert (take.getframerate(), take.getnchannels(), take.getsampwidth()) == (RATE, 2, 2)
        take.setpos(start)
        pcm = take.readframes(end - start)
    data = np.frombuffer(pcm, "<i2").reshape(end - start, 2) / 32768
    data -= data.mean(axis=0)
    if overlap:
        angle = np.linspace(0, np.pi / 2, overlap)[:, None]
        data[-overlap:] = data[-overlap:] * np.cos(angle) + data[:overlap] * np.sin(angle)
        data = data[overlap:]
        # Center the source before spatial panning. Ease rare peaks above
        # the knee without flattening the natural swell of the wind.
        data *= 10 ** (-18 / 20) / np.sqrt(np.mean(data**2, axis=0))
        excess = np.maximum(0, np.abs(data) - 0.58)
        data = np.sign(data) * (np.minimum(0.58, np.abs(data)) + 0.18 * np.tanh(excess / 0.18))
    else:
        data[:88] *= np.linspace(0, 1, 88)[:, None]
        data[-4410:] *= np.linspace(1, 0, 4410)[:, None]
        data *= 10 ** (-2 / 20) / np.max(np.abs(data))
    with wave.open(str(DESTINATION / (name + ".wav")), "wb") as out:
        out.setparams((2, 2, RATE, 0, "NONE", "not compressed"))
        out.writeframes(np.round(data * 32767).astype("<i2").tobytes())


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("raw", type=Path, help="Directory of unmastered renders")
    source = parser.parse_args().raw.resolve()
    if source == DESTINATION:
        parser.error("Render into a separate working directory first.")
    for cue in CUTS:
        master(cue, source / (cue + ".wav"))
