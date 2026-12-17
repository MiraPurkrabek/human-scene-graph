#!/usr/bin/env python3
"""Collect every number behind the website's result charts.

Usage: python3 -I tools/build_results.py <paper-source-dir> <out-dir>
Table values are transcribed from the paper; series come from the paper's
pgfplots/TikZ sources so the charts use the same raw points as the PDF.
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from pgf import parse  # noqa: E402

SRC = Path(sys.argv[1])
OUT = Path(sys.argv[2])
F = SRC / 'figures'


def series(path):
    return parse(str(path))


def xy(s, cast=float):
    return [[cast(p[0]), round(float(p[1]), 4)] for p in s['pts']]


def band(s):
    """A closed band polygon -> {x: [lo, hi]}."""
    pts = [(float(a), float(b)) for a, b in s['pts']]
    half = len(pts) // 2
    up, lo = pts[:half], pts[half:][::-1]
    return [[u[0], round(l[1], 3), round(u[1], 3)] for u, l in zip(up, lo)]


R = {}

# ---------------- Table 2: main comparison on 5K (GPT-5.6 Luna)
R['main'] = dict(
    cols=['acc', 'abst', 'answ', 'cost', 'static', 'dynamic', 'virtual'],
    rows=[
        dict(name='Chance', acc=7.2, abst=None, answ=None, cost=None, static=4.1, dynamic=6.7, virtual=9.6),
        dict(name='Questions only', acc=0.7, abst=98.4, answ=41.3, cost=0.9, static=1.6, dynamic=0.4, virtual=0.5),
        dict(name='Fixed frames', acc=16.0, abst=36.2, answ=25.0, cost=53.0, static=13.6, dynamic=19.0, virtual=13.5),
        dict(name='Frame-retrieval agent', acc=20.2, abst=25.1, answ=26.9, cost=37.2, static=14.0, dynamic=25.4, virtual=17.0),
        dict(name='HSG agent', acc=30.0, abst=35.5, answ=46.6, cost=16.0, static=16.8, dynamic=41.2, virtual=23.1),
    ])

# ---------------- Table 3 + S9: model comparison on 1K
def m(name, hsg, acc, abst, answ, cost, st=None, dy=None, vi=None, text_only=False, tier=None):
    return dict(model=name, hsg=hsg, acc=acc, abst=abst, answ=answ, cost=cost, static=st, dynamic=dy, virtual=vi,
                text_only=text_only, tier=tier)


R['models'] = [
    m('DeepSeek V4 Flash', True, 20.4, 50.6, 41.3, 22.5, 9.5, 32.0, 11.7, True),
    m('Qwen3-235B-A22B', True, 23.3, 38.5, 37.9, 26.0, 14.5, 34.7, 13.7, True),
    m('GPT-5.6 Luna', False, 20.3, 24.4, 26.9, 7.6, 12.0, 26.0, 17.7),
    m('GPT-5.6 Luna', True, 28.2, 34.9, 43.3, 3.2, 16.5, 38.7, 21.4),
    m('Gemma 4-31B-IT', False, 15.6, 42.6, 27.2, 1.3, 7.0, 22.2, 12.0),
    m('Gemma 4-31B-IT', True, 29.1, 28.8, 40.9, 8.0, 15.0, 40.2, 22.9),
    m('GLM 5.3 Flash', False, 22.1, 5.1, 23.3, 38.8, 16.5, 31.1, 13.7),
    m('GLM 5.3 Flash', True, 31.9, 13.6, 36.9, 17.9, 18.0, 42.9, 25.7),
    m('Gemini 3.8 Flash', False, 12.6, 43.1, 22.1, 46.3, 17.0, 12.0, 10.9),
    m('Gemini 3.8 Flash', True, 32.8, 28.8, 46.1, 51.6, 20.0, 44.0, 25.7),
]
R['scaling_models'] = [  # Table S9
    dict(family='GPT', model='GPT-5.6 Luna', size='smaller', retr=[20.3, 24.4, 26.9, 7.6], hsg=[28.2, 34.9, 43.3, 3.2]),
    dict(family='GPT', model='GPT-5.6 Terra', size='larger', retr=[22.8, 17.0, 27.5, 72.1], hsg=[30.6, 28.4, 42.7, 29.5]),
    dict(family='Gemini', model='Gemini 3.1 Lite', size='smaller', retr=[12.6, 43.2, 22.2, 7.2], hsg=[26.1, 23.9, 34.3, 9.3]),
    dict(family='Gemini', model='Gemini 3.1 Pro', size='larger', retr=[9.3, 49.8, 18.5, 98.6], hsg=[31.4, 29.6, 44.6, 85.4]),
    dict(family='Gemini', model='Gemini 3.8 Flash', size='', retr=[12.6, 43.1, 22.1, 46.3], hsg=[32.8, 28.8, 46.1, 51.6]),
]

# ---------------- Table 4: ablations on 1K
R['ablation'] = dict(
    subs=['2D obj', '3D obj', 'H-S align.', '2D hum', 'Hum pose', 'Obj IDs'],
    sub_long=['GT 2D object boxes', 'GT 3D object boxes', 'GT human–scene alignment', 'GT human detections',
              'GT human poses', 'Direct object IDs (no description grounding)'],
    rows=[
        dict(id='HSG', gt=[0, 0, 0, 0, 0, 0], acc=28.2, abst=34.9, answ=43.3, static=16.5, dynamic=38.7, virtual=21.4),
        dict(id='A1', gt=[0, 0, 1, 0, 0, 0], acc=29.7, abst=37.8, answ=47.7, static=16.0, dynamic=43.6, virtual=19.7),
        dict(id='A2', gt=[0, 0, 1, 0, 1, 0], acc=36.3, abst=33.7, answ=54.8, static=15.5, dynamic=51.8, virtual=28.3),
        dict(id='A3', gt=[0, 0, 1, 1, 1, 0], acc=41.5, abst=26.3, answ=56.3, static=14.5, dynamic=58.4, virtual=35.1),
        dict(id='A4', gt=[1, 0, 0, 0, 0, 0], acc=35.1, abst=25.8, answ=47.3, static=26.0, dynamic=43.6, virtual=29.4),
        dict(id='A5', gt=[1, 1, 0, 0, 0, 0], acc=48.4, abst=15.4, answ=57.5, static=52.5, dynamic=55.8, virtual=36.6),
        dict(id='A6', gt=[1, 1, 1, 1, 1, 0], acc=72.9, abst=6.9, answ=78.3, static=53.5, dynamic=84.2, virtual=69.4),
        dict(id='A7', gt=[1, 1, 1, 1, 1, 1], acc=92.6, abst=1.1, answ=93.6, static=94.0, dynamic=94.4, virtual=89.4),
    ])

# ---------------- Table 5 + Fig. 7: compression
R['compression_table'] = [
    dict(name='Naive', acc=28.4, p50=1.1, p90=3.8),
    dict(name='Sparse links', acc=28.2, p50=1.1, p90=28.3),
    dict(name='Quantization + thresholding', acc=27.1, p50=1.1, p90=36.2),
]
names = ['naive', 'sparse links', 'quantization + thresholding']
s = series(F / 'results/compression_duration.tex')
R['compression_duration'] = [dict(name=names[i], median=xy(s[3 + i]), iqr=band(s[i])) for i in range(3)]
s = series(F / 'results/compression_objects.tex')
R['compression_objects'] = [dict(name=names[i], mean=xy(s[6 + i], int), range=band(s[i]),
                                 natural=xy(s[3 + i], int)) for i in range(3)]

# ---------------- Fig. 6: evaluation stability
s = series(F / 'results/scaling_sequences.tex')
R['stability_sequences'] = dict(retrieval=dict(mean=xy(s[2], int), band=band(s[0])),
                                hsg=dict(mean=xy(s[3], int), band=band(s[1])))
s = series(F / 'results/scaling_questions.tex')
R['stability_questions'] = dict(retrieval=dict(mean=xy(s[2], int), band=band(s[0])),
                                hsg=dict(mean=xy(s[3], int), band=band(s[1])))

# ---------------- Fig. S14: per-sequence results
s = series(F / 'supplementary/sequence_pairs.tex')
R['per_sequence_5k'] = dict(retrieval=[round(float(p[1]), 2) for p in s[0]['pts']],
                            hsg=[round(float(p[1]), 2) for p in s[1]['pts']])
s = series(F / 'supplementary/sequence_permutations.tex')
perm = {}
for a in s:
    if a['legend']:
        perm[a['legend']] = xy(a, int)
bands = [band(a) for a in s if not a['legend']]
# band order in the source: Luna, Luna(retrieval), Gemini, Gemini(retr), GLM, GLM(retr)
keys = ['Luna HSG', 'Luna retrieval', 'Gemini HSG', 'Gemini retrieval', 'GLM HSG', 'GLM retrieval']
R['stability_models_1k'] = {k: dict(mean=perm[k], band=bands[i]) for i, k in enumerate(keys)}

# ---------------- Table S10 / S11 / S12
R['no_links'] = [dict(name='Frame retrieval', acc=20.3, abst=24.4, answ=26.9, storage='32.4 GB'),
                 dict(name='No-links (coordinates only)', acc=25.4, abst=36.9, answ=40.3, storage='17.2 MB'),
                 dict(name='HSG', acc=28.2, abst=34.9, answ=43.3, storage='17.2 MB')]
R['tolerance'] = dict(levels=['1 cm / 1%', '3 cm / 3%', '5 cm / 5%', '10 cm / 10%', '15 cm / 15%', '20 cm / 20%'],
                      pct=[1, 3, 5, 10, 15, 20],
                      retrieval=[18.5, 19.6, 20.3, 26.2, 27.0, 31.0], hsg=[20.1, 25.0, 28.2, 36.1, 39.0, 41.3],
                      a6=[51.7, 64.3, 72.9, 74.9, 75.2, 76.4])
R['cameras'] = [dict(name='Frame retrieval', ego=1, exo=1, acc=20.3, human=10.4, obj=12.0),
                dict(name='HSG (both cameras)', ego=1, exo=1, acc=28.2, human=31.1, obj=16.5),
                dict(name='HSG (exo only)', ego=0, exo=1, acc=24.3, human=34.8, obj=11.0),
                dict(name='HSG (ego only)', ego=1, exo=0, acc=5.7, human=0.0, obj=14.0)]

# ---------------- Table S? per-schema results on 5K
txt = (SRC / 'sections/supplementary_data/schema_results.tex').read_text()
schema_rows = []
for line in txt.splitlines():
    mm = re.match(r'^([A-Z][^&]+?) & (\d+)/(\d+) & ([\d.]+) & (\d+) & ([\d.]+|--) & (\d+)/\d+ & ([\d.]+) & (\d+) & ([\d.]+|--) & (\d+)/\d+ & ([\d.]+) & (\d+) & ([\d.]+|--)', line)
    if not mm:
        continue
    g = mm.groups()
    num = lambda v: None if v == '--' else float(v)
    schema_rows.append(dict(name=g[0].strip(), n=int(g[2]),
                            fixed=dict(acc=float(g[3]), abst=int(g[4]), answ=num(g[5])),
                            retrieval=dict(acc=float(g[7]), abst=int(g[8]), answ=num(g[9])),
                            hsg=dict(acc=float(g[11]), abst=int(g[12]), answ=num(g[13]))))
assert len(schema_rows) == 24, len(schema_rows)
R['per_schema_5k'] = schema_rows

# ---------------- Figs. S12 / S13: per-family radar values (decoded from polar radii)
AXES = ['Object layout', 'Object properties', 'Human kinematics', 'Human–object', 'Virtual pose',
        'Virtual body shape', 'Virtual orientation', 'Virtual location']


def radar(path, extent, labels):
    t = path.read_text()
    out = {}
    for lab, mm in zip(labels, re.finditer(r'\\draw\[color=HSGcolor\w+,line width=\.9pt,\w+\] (.*?) -- cycle;', t)):
        radii = [float(x) for x in re.findall(r'\(-?\d+:([\d.]+)\)', mm.group(1))]
        out[lab] = [round(r / 1.43 * extent, 1) for r in radii]
    return out


R['family_axes'] = AXES
R['family_models'] = radar(F / 'supplementary/radar_models.tex', 50.6349206349,
                           ['Luna retrieval', 'Luna HSG', 'Gemini retrieval', 'Gemini HSG'])
R['family_ablation'] = radar(F / 'supplementary/radar_ablation.tex', 97.96875,
                             ['Luna retrieval', 'Luna HSG', 'A3', 'A5', 'A6'])

# ---------------- perception (Figs. S1, S8, S10)
s = series(F / 'supplementary/object_selection.tex')
R['object_selection'] = {a['legend']: [int(p[1]) for p in a['pts']] for a in s}
s = series(F / 'supplementary/object_quality.tex')
R['object_detection'] = dict(median_rms=[round(float(p[1]), 4) for p in s[0]['pts']],
                             recall=[round(float(p[1]), 2) for p in s[1]['pts']])
s = series(F / 'supplementary/human_quality.tex')
R['human_pose'] = dict(mpjpe_depth=[round(float(p[1]), 1) for p in s[0]['pts']],
                       mpjpe_camera=[round(float(p[1]), 1) for p in s[1]['pts']],
                       pa_mpjpe=[round(float(p[1]), 1) for p in s[2]['pts']],
                       coverage=[round(float(p[1]), 2) for p in s[3]['pts']])
s = series(F / 'supplementary/object_mentions.tex')
mentions = []
for a in s:
    mentions += [int(p[1]) for p in a['pts']]
R['object_mentions'] = mentions
s = series(F / 'supplementary/frozen_gate.tex')
R['threshold_example'] = [float(p[0]) for p in s[0]['pts']]

(OUT / 'results.json').write_text(json.dumps(R, ensure_ascii=False, indent=1))
print({k: (len(v) if hasattr(v, '__len__') else v) for k, v in R.items()})
print(R['family_models'])
print(len(R['object_mentions']), R['object_selection'].keys())
