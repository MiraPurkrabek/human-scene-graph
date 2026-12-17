"""Build the public Human-Scene QA 5K release file from the internal compact JSONL.

Usage: python3 -I tools/build_release.py <internal.jsonl> <out.jsonl>

Keeps every field a user needs to ask, answer and score a question, and drops
`answer.evidence` (solver internals, which include internal file paths and
private body-shape edit specs). Fails if anything path-like survives.
"""
import hashlib
import json
import re
import sys

src, out = sys.argv[1], sys.argv[2]
KEEP = ['instance_id', 'base_instance_id', 'sequence_id', 'schema_id', 'response_mode', 'question_text',
        'question_rendering', 'answer', 'tolerance', 'options', 'answer_option_ids', 'time_scope', 'answer_intervals']
BAD = re.compile(r'/prj/|/home/|/Users/|qualcomm|https?://', re.I)

n = 0
with open(src) as f, open(out, 'w') as g:
    for line in f:
        r = json.loads(line)
        assert set(r) <= set(KEEP), set(r) - set(KEEP)
        r = {k: r[k] for k in KEEP if k in r}
        r['answer'] = {k: v for k, v in r['answer'].items() if k != 'evidence'}
        s = json.dumps(r, ensure_ascii=False, separators=(',', ':'))
        assert not BAD.search(s), BAD.search(s).group(0)
        g.write(s + '\n')
        n += 1
assert n == 5000, n
h = hashlib.sha256(open(out, 'rb').read()).hexdigest()
print(f'{n} questions -> {out}\nsha256 {h}')
