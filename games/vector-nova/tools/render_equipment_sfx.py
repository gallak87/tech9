"""Bake original equipment and Aegis one-shots with the Python standard library."""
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
    # The rail cracks first. The next pressure front blooms behind it, with
    # a falling octave pair to carry the punch on speakers without a sub.
    voice('lance-fire', 1.84, .64, 411, [
        (0, .16, 15, .60, 5400, 1660, 9, .95),
        (0, .32, 33, .57, 2460, 610, 15, 1.1),
        (0, .45, 23, .31, 1670, 218, 9),
        (0, .65, 51, .58, 485, 133, 13),
        (1, 1, 77, 1.26, 169, 49, 16),
        (2, 1.2, 94, .78, 830, 184, 38, .85),
        (9, .4, 26, .36, 3980, 1140, 16, 1.35),
        (22, 5, 148, .36, 2110, 349, 96, 1.1),
        (46, 9, 205, 1.06, 81, 37, 131),
        (46, 9, 169, .41, 162, 74, 131),
        (54, 4, 125, .54, 555, 123, 76, 1.3),
        # Stagger broad bands of turbulent air into a rolling thunder tail.
        # Let the rumble recede before Interceptor fires again at 800 ms.
        (72, 29, 268, .56, 241, 83, 199, 1.2),
        (103, 19, 183, .18, 1740, 417, 173, 1.05),
        (164, 51, 285, .38, 103, 55, 221, 1.7),
        (231, 34, 234, .23, 618, 165, 236, 1.25),
        (386, 79, 298, .22, 181, 71, 313, 1.35),
        (393, 48, 197, .095, 950, 312, 201, 1.15),
    ], [(23, 31, .16), (83, 67, .12), (154, 183, .085), (283, 241, .06)])

    # Follow the hull detonation with a second crunch of buckling metal
    # that cuts through the launch even on a point-blank hit.
    voice('lance-hit', 1.52, .58, 818, [
        (0, .17, 16, .61, 4630, 1310, 12, 1.15),
        (0, .38, 58, .81, 1290, 311, 22, .95),
        (0, .5, 56, .61, 333, 114, 10),
        (2, 1.4, 169, 1.28, 135, 41, 23),
        (4, 3, 132, .73, 415, 99, 71, 1.2),
        (9, .4, 53, .27, 1280, 1160, 25),
        (21, 1, 67, .24, 819, 767, 33),
        (31, .4, 38, .31, 4780, 1500, 21, 2.2),
        (78, 1, 61, .41, 2840, 670, 37, 1.45),
        (81, 2, 89, .54, 653, 204, 53, 1.25),
        (83, 7, 138, .64, 112, 59, 62),
        (94, 23, 232, .51, 178, 61, 116, 1.4),
        (162, 2, 70, .18, 2380, 690, 61, 2.1),
        (208, 33, 207, .26, 536, 119, 168, 1.1),
        (301, 63, 253, .25, 126, 66, 186, 1.65),
        (317, 21, 154, .13, 849, 294, 158, 1.5),
    ], [(27, 20, .15), (67, 82, .11), (146, 125, .075), (203, 249, .05)])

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

    # Aegis locks in two stages. A low induction thump and rising stereo
    # wash close into a closely spaced set of glass partials (D, A, E).
    glass = [(18, 25, .14), (54, 46, .11), (93, 109, .065), (148, 131, .04)]
    voice('aegis-activate', .84, .49, 607, [
        (0, .8, 22, .26, 2100, 465, 12, 1.35),
        (0, 2, 80, .68, 183, 73.4, 21),
        (2, 6, 72, .20, 477, 170, 52, .93),
        (8, 29, 110, .17, 177, 1820, 101, 2.8),
        (6, 11, 90, .26, 93, 293.66, 40),
        (57, 4, 136, .16, 389, 440, 9),
        (99, 2, 140, .12, 678, 659.25, 7),
        (102, 7, 135, .07, 887, 879.5, 33),
        (142, 1, 18, .15, 3150, 760, 10, 1.4),
        (143, 3, 92, .46, 146.8, 73.4, 19),
        (146, 18, 155, .09, 1172, 1174.6, 42),
        (150, 12, 112, .065, 4600, 1740, 98, 1.8),
    ], glass)

    # A pressure stop followed by individual shards peeling off the hull.
    voice('aegis-hit', .64, .61, 990, [
        (0, .4, 15, .30, 4160, 1700, 10, .93),
        (0, 1.2, 58, .42, 1390, 188, 23, 1.6),
        (1, 1.1, 103, .92, 186, 55, 12),
        (3, 2, 87, .30, 341, 97, 34),
        (8, 3, 91, .21, 331, 125, 59, 1.0),
        (5, .8, 77, .18, 922, 880, 19),
        (21, .6, 55, .11, 1510, 1480, 27),
        (37, 1, 96, .12, 599, 587, 10),
        (58, .5, 22, .10, 4200, 2400, 16, 3.2),
        (82, 2, 67, .08, 1770, 1741, 15),
        (100, 16, 88, .095, 2350, 520, 55, 1.65),
    ], glass)

    # Timed release inverts the lock interval, leaving just the air valve.
    voice('aegis-expire', .58, .35, 716, [
        (0, 7, 79, .25, 671, 659.25, 10),
        (0, 12, 90, .22, 1990, 390, 78, 1.45),
        (4, 13, 68, .19, 244, 147, 34),
        (64, 8, 98, .30, 454, 440, 9),
        (112, 12, 85, .25, 308, 293.66, 10),
        (116, 3, 70, .39, 134, 73.4, 35),
        (122, 2, 58, .17, 883, 200, 40, 1.2),
    ], glass)

    # Deflector. A short reverse draw seats the two forward vanes, then
    # staggered catches lock the shoulders down over a warm octave.
    alloy = [(14, 21, .16), (42, 33, .12), (65, 74, .075), (121, 99, .04)]
    voice('deflector-activate', .71, .53, 2801, [
        (0, 1.1, 34, .20, 1920, 490, 24, .95),
        (1, 3, 67, .46, 158, 69.3, 25),
        (2, 17, 76, .22, 261, 2300, 69, 2.45),
        (9, 18, 73, .28, 93, 277.18, 38),
        (62, .7, 21, .19, 3100, 992, 13, 1.05),
        (64, 2, 72, .17, 962, 831.6, 12),
        (99, .7, 23, .23, 2200, 780, 11, 1.3),
        (101, 3, 111, .18, 635, 554.36, 11),
        (132, .6, 38, .26, 940, 250, 11, 1.35),
        (133, 1.2, 109, .61, 173, 69.3, 15),
        (137, 4, 123, .14, 304, 277.18, 15),
        (146, 13, 86, .07, 2167, 1397, 54, 3.3),
    ], alloy)

    # The strike stops dead. A steel partial kicks back up over the short
    # reflected spray, with the heavy part of the impact kept in the centre.
    voice('deflector-block', .58, .64, 2802, [
        (0, .35, 14, .34, 3980, 1050, 6, 1.2),
        (0, .75, 40, .49, 960, 225, 18, 1.2),
        (0, .7, 74, .98, 243, 58, 12),
        (2, 2, 67, .29, 540, 153, 24),
        (4, 1.5, 92, .25, 299, 107, 46, 1.25),
        (8, .8, 111, .16, 738, 697, 7),
        (13, .65, 62, .14, 1605, 1570, 18),
        (24, 5, 63, .14, 389, 1220, 62),
        (29, 11, 64, .15, 804, 4000, 93, 4.2),
        (51, 1, 31, .10, 4280, 2240, 20, 1.45),
        (76, 9, 70, .07, 2760, 775, 42, 2.65),
    ], alloy)

    voice('deflector-expire', .41, .37, 2803, [
        (0, 2, 62, .21, 564, 277, 38),
        (0, 6, 74, .20, 1640, 248, 46, 1.9),
        (6, 8, 69, .18, 277, 138.6, 55),
        (78, 1, 27, .14, 1125, 345, 12, 1.3),
        (83, 2, 69, .38, 139, 69.3, 11),
    ], alloy)

    # Stabilizer. The two magnetic rotors converge on a common speed.
    # Short compressed-air puffs seat the gimbals, leaving room for thrust.
    voice('stabilizer-activate', .96, .45, 3101, [
        (0, 1, 28, .23, 1150, 330, 13, 1.1),
        (0, 2, 66, .57, 186, 81, 18),
        (6, 28, 154, .21, 62, 196, 74),
        (17, 28, 161, .155, 106, 196, 95),
        (6, 28, 154, .19, 156, 824, 137, 3.8),
        (42, 42, 121, .09, 310, 1188, 161, 6),
        (53, 6, 72, .17, 660, 2930, 53, .82),
        (133, 6, 82, .145, 1280, 2840, 49, .94),
        (196, 4, 95, .25, 284, 98, 28),
        (202, 17, 109, .112, 2910, 520, 97, 1.15),
        (216, 11, 133, .091, 611, 588, 23),
    ], [(16, 23, .15), (54, 43, .08), (102, 118, .04)])

    # A soft valve closure on the equipment clock, independent of landing.
    voice('stabilizer-expire', .39, .30, 3102, [
        (0, 7, 65, .26, 1170, 276, 43, 1.7),
        (1, 7, 62, .36, 198, 98, 41),
        (13, 3, 52, .12, 2900, 765, 28, .95),
        (66, .85, 26, .125, 951, 360, 14, 1.45),
        (68, 2, 62, .26, 148, 78, 16),
    ])

    # Arc. The first bolt leaves 150 ms after acquisition. Bring two
    # charging windings into tune just before the first discharge.
    chamber = [(9, 14, .17), (26, 19, .12), (53, 67, .07), (97, 83, .04)]
    voice('arc-activate', .32, .43, 3701, [
        (0, .8, 19, .25, 1920, 520, 14, 1.1),
        (0, 1, 47, .55, 196, 73.4, 11),
        (4, 23, 55, .41, 83, 588, 57),
        (12, 26, 50, .20, 216, 1175, 49),
        (2, 36, 62, .24, 390, 2980, 86, 2.9),
        (49, .8, 13, .14, 1890, 620, 7, 1.4),
        (91, .6, 10, .18, 2600, 1230, 8, 1.2),
        (104, 4, 39, .11, 1318, 1175, 9),
    ], chamber)

    # A bright leader and two tiny re-strikes over a falling bass pulse.
    # Keep each shot short enough for clean gaps in the 450 ms volley.
    voice('arc-fire', .37, .64, 3702, [
        (0, .28, 8, .42, 4810, 1040, 5, 1.25),
        (0, .65, 23, .41, 1330, 340, 12, 1.15),
        (1, .55, 27, .34, 1590, 147, 11),
        (1, .8, 47, .48, 460, 98, 9),
        (2, 2, 81, .86, 153, 48, 24),
        (7, .2, 7, .23, 3560, 1260, 9, 1.85),
        (9, 3, 52, .25, 1450, 137, 26, 2.3),
        (21, .35, 13, .16, 4010, 1080, 8, 1.05),
        (25, 7, 39, .135, 813, 196, 24),
        (32, 8, 56, .11, 1700, 500, 35, 1.15),
    ], chamber)

    # Contact is a dry, pitched metal knock with an irregular short circuit.
    # Its midrange cuts through the source pulse even at point-blank range.
    voice('arc-hit', .44, .62, 3703, [
        (0, .25, 13, .37, 2930, 910, 6, 1.1),
        (0, .56, 28, .53, 823, 245, 13, .86),
        (1, .7, 64, .82, 255, 73, 13),
        (2, .85, 67, .30, 654, 330, 8),
        (3, 1, 45, .17, 948, 853, 8),
        (8, .6, 17, .18, 2980, 880, 7, 1.6),
        (16, 3, 80, .164, 326, 110, 41, 1.85),
        (22, .42, 12, .24, 3780, 630, 9, 1.3),
        (31, 3, 68, .11, 1250, 967, 20),
        (61, .4, 18, .15, 2420, 410, 16, 1.4),
        (89, .7, 19, .08, 3440, 1460, 10, 1.35),
    ], chamber)
