#!/usr/bin/env python3
"""Extract the 3D scenes of the GT-KG inspection report into compact JSON.

Usage: python3 -I tools/build_scenes.py <GT-KG_viewer.html> <benchmark.jsonl> <out.json>
"""
import json
import re
import sys

html = open(sys.argv[1]).read()
R = json.loads(re.search(r'<script id="report-data" type="application/json">(.*?)</script>', html, re.S).group(1))
bench = {}
for line in open(sys.argv[2]):
    r = json.loads(line)
    bench[r['instance_id']] = r
sys.path.insert(0, sys.argv[0].rsplit('/', 1)[0])
from qa_format import answer_text, tolerance_text  # noqa: E402  (reuses the site's answer formatting)

r3 = lambda v: [round(x, 3) for x in v]
items = []
for it in R['items']:
    ref = bench[it['instance_id']]
    sc = it['scene']
    want = it['time_window'].get('time_s')
    frames = sc['frames']
    if it['time_window']['kind'] == 'instant' and len(frames) > 1:  # keep only the asked timestamp
        frames = [min(frames, key=lambda f: abs(f['actual_time'] - want))]
    out_frames = []
    for f in frames:
        sk = []
        for s in f['skeletons']:
            sk.append(dict(virtual=bool(s.get('virtual')), mode=s.get('mode'), joints=[r3(j) for j in s['joints']],
                           forward=r3(s['forward']) if s.get('forward') else None))
        ov = []
        for o in f['overlays']:
            d = dict(type=o['type'], label=o.get('label', ''))
            if 'points' in o:
                d['points'] = [r3(p) for p in o['points']]
            if 'center' in o:
                d['center'] = r3(o['center'])
            if o.get('dashed'):
                d['dashed'] = True
            ov.append(d)
        out_frames.append(dict(t=round(f['actual_time'], 2), skeletons=sk, overlays=ov))
    desc = {o['id']: o for o in it['objects_table']}
    objs = []
    for o in sc['objects']:
        d = desc.get(o['id'], {})
        objs.append(dict(id=o['id'], corners=[r3(c) for c in o['corners']], center=r3(o['center']),
                         hl=bool(o['highlight']), measured=bool(d.get('measured')),
                         cls=d.get('fine_grained_class') or o['category'],
                         label=d.get('identifying_description', ''),
                         about=d.get('general_description', ''),
                         anchor=d.get('spatial_anchor', ''),
                         color=', '.join(d.get('color') or []),
                         material=', '.join(d.get('material') or [])))
    opts = sorted(ref['options'], key=lambda o: o['presentation_index'])
    items.append(dict(
        seq=it['person_name'], schema=it['schema_id'], instance=it['instance_id'],
        mode=it['response_mode'], time=it['time_window'],
        question=[[s['role'], s['text']] for s in ref['question_rendering']['render_full']],
        options=[[o['display_text'], bool(o['is_correct'])] for o in opts],
        reference=answer_text(ref), tolerance=tolerance_text(ref),
        a7=dict(answer=it['a7']['answer'], correct=it['a7']['correct'], tools=it['a7']['tool_count'],
                justification=it['a7']['justification']),
        bones=sc['bones'], objects=objs, frames=out_frames))
json.dump(dict(method='GT geometry + GT grounding (ablation A7)', items=items), open(sys.argv[3], 'w'),
          ensure_ascii=False, separators=(',', ':'))
print(len(items), [len(i['frames']) for i in items], [i['reference'] for i in items])
