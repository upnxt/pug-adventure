#!/usr/bin/env python3
"""Cut the good moments out of recordings/ into public/sounds/ (macOS: uses afconvert).

Each sound gets one small file with its clips end to end, cleaned of low rumble and
evened out in loudness. Where each clip starts goes into src/sound/clips.js.
"""
import array, math, os, subprocess, tempfile, wave

RATE = 22050
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

# sound: (recording, [(start, end)...], remove everything below this many Hz, fade out seconds)
CUTS = {
    'bark': ('woof', [(0.86, 1.38), (1.41, 1.74)], 80, 0.04),
    'sneeze': ('sneeze', [(1.12, 1.95)], 120, 0.12),
    'sniff': ('sniff', [(0.99, 2.36)], 650, 0.04),
    'bigSniff': ('sniff', [(1.41, 2.13)], 450, 0.04),
    'munch': ('eat', [(0.76, 1.0), (1.08, 1.48), (1.6, 1.8)], 150, 0.05),
    'snort': ('grunts', [(38.05, 38.68), (20.3, 21.02), (45.62, 46.42)], 70, 0.08),
    'snoreIn': ('snore', [(0.0, 1.4)], 60, 0.08),
    'snoreOut': ('grunts', [(35.55, 36.95)], 150, 0.35),
    'yip': ('whine', [(44.0, 44.4), (49.14, 49.54)], 250, 0.06),
    'yelp': ('whine', [(47.55, 48.0)], 250, 0.06),
    'whine': ('whine', [(48.6, 49.56)], 250, 0.12),
    'bigBark': ('bigbark', [(0.02, 0.4)], 60, 0.1),
    'hiss': ('grumpy', [(4.66, 5.42)], 500, 0.15),
    'mrrow': ('grumpy', [(0.05, 1.2), (2.65, 3.72)], 200, 0.22),
    'meow': ('meow', [(0.04, 0.64)], 450, 0.08),
    'quack': ('duck', [(0.94, 1.56), (1.26, 2.06)], 200, 0.08),
    'baa': ('ewe', [(0.02, 1.22)], 80, 0.12),
    'coo': ('pigeon', [(0.0, 2.9)], 150, 0.6),
    'wings': ('wings', [(0.0, 2.95)], 80, 0.5),
    'chirp': ('squirrel', [(0.53, 0.88)], 1500, 0.06),
    'peep': ('ducklings', [(0.0, 0.57), (0.62, 1.2), (1.24, 1.8)], 1500, 0.04),
}
# Keeps going: the end is blended back into the start
LOOPS = {'purr': ('purr', (2.3, 8.0), 50, 0.4)}


def load(name):
    with tempfile.TemporaryDirectory() as tmp:
        out = os.path.join(tmp, 'x.wav')
        subprocess.run(['afconvert', '-f', 'WAVE', '-d', f'LEI16@{RATE}', '-c', '1', os.path.join(ROOT, 'recordings', name + '.mp3'), out], check=True)
        with wave.open(out) as w:
            return [s / 32768 for s in array.array('h', w.readframes(w.getnframes()))]


def highpass(x, hz):
    """Two gentle passes, so voices stay whole and rumble goes."""
    w = 2 * math.pi * hz / RATE
    a, c = math.sin(w) / (2 * 0.707), math.cos(w)
    b0, b1, a0, a1, a2 = (1 + c) / 2, -(1 + c), 1 + a, -2 * c, 1 - a
    for _ in range(2):
        out, x1, x2, y1, y2 = [], 0, 0, 0, 0
        for s in x:
            y = (b0 * s + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2) / a0
            x2, x1, y2, y1 = x1, s, y1, y
            out.append(y)
        x = out
    return x


def level(x):
    """Same loudness for every clip: judged by its loud parts, never clipping."""
    n = RATE // 50
    loud = sorted(math.sqrt(sum(s * s for s in x[i:i + n]) / n) for i in range(0, len(x) - n, n))
    body = loud[int(len(loud) * 0.85)]
    g = min(0.22 / max(body, 1e-6), 0.95 / max(abs(s) for s in x))
    return [s * g for s in x]


def edges(x, out):
    a, b = int(0.006 * RATE), int(out * RATE)
    for i in range(a):
        x[i] *= i / a
    for i in range(b):
        x[-1 - i] *= i / b
    return x


def save(name, x):
    with wave.open(os.path.join(ROOT, 'public', 'sounds', name + '.wav'), 'w') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(array.array('h', (int(max(-1, min(1, s)) * 32767) for s in x)).tobytes())


recordings, lines = {}, []
for name, (source, cuts, hz, out) in CUTS.items():
    if source not in recordings:
        recordings[source] = load(source)
    joined, clips = [], []
    for start, end in cuts:
        lead = int(0.1 * RATE)  # let the filter settle before the clip begins
        a, b = int(start * RATE), int(end * RATE)
        piece = highpass(recordings[source][max(0, a - lead):b], hz)[min(a, lead):]
        begin = len(joined) / RATE
        joined += edges(level(piece), out)
        clips.append([round(begin, 3), round(len(joined) / RATE, 3)])
        joined += [0] * int(0.05 * RATE)
    save(name, joined)
    lines.append(f'  {name}: {clips},')

for name, (source, (start, end), hz, blend) in LOOPS.items():
    x = highpass(load(source), hz)
    n, a, b = int(blend * RATE), int(start * RATE), int(end * RATE)
    body = x[a:b]
    for i in range(n):
        u = i / n
        body[i] = body[i] * math.sqrt(u) + x[b + i] * math.sqrt(1 - u)
    save(name, level(body))
    lines.append(f'  {name}: [[0, {round(len(body) / RATE, 3)}]],')

with open(os.path.join(ROOT, 'src', 'sound', 'clips.js'), 'w') as f:
    f.write('// Written by scripts/cut-sounds.py: where each clip starts and ends, in seconds.\nexport const CLIPS = {\n' + '\n'.join(lines) + '\n};\n')
