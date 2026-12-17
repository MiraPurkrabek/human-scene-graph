#!/usr/bin/env python3
"""Add the agent's tool calls (ablation A6: ground-truth geometry) to the viewer scenes.

Usage: python3 -I tools/build_traces.py <A6-run.jsonl.gz> assets/data/scenes.json

For every viewer example with a saved A6 run, stores a compact trace: one entry per
agent turn, each with the tool calls of that turn, short arguments, a one-line
summary of the result, and the object IDs involved (which match the viewer's IDs).
"""
import gzip
import json
import re
import sys

FPS = 30.0
SKIP_ARGS = {'available_only', 'limit', 'offset'}


def parse(v):
    if isinstance(v, (dict, list)):
        return v
    return eval(v, {'__builtins__': {}, 'True': True, 'False': False, 'None': None})


def r2(v):
    return f'{v:.2f}'.rstrip('0').rstrip('.') if isinstance(v, float) else str(v)


def fmt_args(name, a):
    parts, objs = [], []
    if 'person_id' in a:
        p = a['person_id']
        parts.append(f'virtual {p}' if isinstance(p, str) else f'person {p}')
    if 'parent_person_id' in a:
        parts.append(f"person {a['parent_person_id']}")
    if 'object_id' in a:
        parts.append(f"object #{a['object_id']}")
        objs.append(a['object_id'])
    if 'joint' in a:
        parts.append(a['joint'].replace('_', ' '))
    if 'mode' in a:
        parts.append(a['mode'])
    if 'clock_hour' in a:
        parts.append(f"turn to {a['clock_hour']} o'clock")
    if 'timestamp_sec' in a:
        parts.append(f"t = {r2(float(a['timestamp_sec']))} s")
    if 'start_time_sec' in a:
        parts.append(f"{r2(float(a['start_time_sec']))}–{r2(float(a['end_time_sec']))} s")
    for k, v in a.items():
        if k not in SKIP_ARGS and k not in {'person_id', 'parent_person_id', 'object_id', 'joint', 'mode', 'clock_hour',
                                            'timestamp_sec', 'start_time_sec', 'end_time_sec'}:
            parts.append(f'{k} {v}')
    if a.get('offset'):
        parts.append(f"from {a['offset']}")
    return ', '.join(parts), objs


def summary(name, d):
    if name == 'kg_inspect_graph':
        return f"{d['represented_object_count']} objects, {len(d['people'])} person, {len(d['joint_names'])} joints"
    if name in ('kg_list_object_visual_profiles', 'kg_list_person_visual_profiles'):
        what = 'object' if 'object' in name else 'person'
        n = d['returned_count']
        more = ', more on the next page' if d.get('next_offset') else ''
        return f"{n} {what} description{'s' if n != 1 else ''}{more}"
    if name == 'kg_object_visual_profile':
        p = d['profile']
        t = p.get('general_description') or p.get('identifying_description') or ''
        return t if t else 'no clear description'
    if name == 'kg_person_object_distance_summary':
        s = d['summary']
        return f"closest {s['minimum_m']:.2f} m at {s['minimum_frame'] / FPS:.2f} s"
    if name == 'kg_person_object_at_time':
        return f"{d['distance_m']:.2f} m"
    if name == 'kg_list_virtual_human_catalog':
        return f"{d['total_matching_count']} existing virtual humans"
    if name == 'kg_create_virtual_human':
        return f"created virtual human {d['node']['node_id']}"
    if name == 'kg_closest_joint_at_time':
        j = d['closest_joint']
        return f"{j['joint_name'].replace('_', ' ')}, {j['distance_m']:.2f} m"
    if name == 'kg_joint_at_time':
        return f"{d['distance_to_object_m']:.2f} m to the object"
    return 'ok'


def main():
    scenes_path = sys.argv[2]
    S = json.load(open(scenes_path))
    by_id = {it['instance']: it for it in S['items']}
    for line in gzip.open(sys.argv[1], 'rt'):
        r = json.loads(line)
        it = by_id.get(r['question_id'])
        if not it:
            continue
        chain = r['chain']
        prompt = next(c['content'] for c in chain if c['role'] == 'user')
        letters = dict(re.findall(r'^\s*([A-H])[\).:]\s*(.+?)\s*$', prompt, re.M))
        results = {c['tool_call_id']: parse(c['content']) for c in chain if c['role'] == 'tool'}
        steps = []
        for c in chain:
            calls = parse(c.get('tool_calls') or '[]') if c['role'] == 'assistant' else []
            if not calls:
                continue
            step = []
            for t in calls:
                args, objs = fmt_args(t['name'], json.loads(t['arguments'] or '{}'))
                res = results[t['id']]
                out = summary(t['name'], res['data']) if res.get('ok') else 'error'
                if t['name'] == 'kg_object_visual_profile':
                    out = out[:90] + ('…' if len(out) > 90 else '')
                step.append(dict(tool=t['name'].removeprefix('kg_').replace('_', ' '), args=args, out=out, objs=objs))
            steps.append(step)
        a = r['answer']
        if 'selected_labels' in a:
            texts = [letters[x].strip().replace('_', ' ') for x in a['selected_labels']]
            correct = {o[0].lower().replace('_', ' ') for o in it['options'] if o[1]} == {t.lower() for t in texts}
            answer = ', '.join(texts)
        else:
            answer = r2(float(a['answer']))
            ref = float(re.sub(r'[^0-9.]', '', it['reference']))
            correct = abs(float(a['answer']) - ref) <= max(0.5, 0.05 * abs(ref)) if it['reference'].endswith('s') \
                else abs(float(a['answer']) - ref) <= max(0.05, 0.05 * abs(ref))
        measured = {o['id'] for o in it['objects'] if o['measured']}
        used = {i for st in steps for c in st for i in c['objs']}
        note = ''
        if measured and used and not (measured & used):
            ids = lambda xs: ', '.join(f'#{x}' for x in sorted(xs))
            note = f'The agent matched the description to {ids(used)}, not the intended {ids(measured)}.'
        it['trace'] = dict(run='A6', answer=answer, correct=bool(correct), justification=a['justification'],
                           calls=sum(len(s) for s in steps), steps=steps, note=note)
    # examples with a trace first, shortest trace first
    S['items'].sort(key=lambda it: ('trace' not in it, it.get('trace', {}).get('calls', 0)))
    json.dump(S, open(scenes_path, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(sum('trace' in it for it in S['items']), 'traces')


if __name__ == '__main__':
    main()
