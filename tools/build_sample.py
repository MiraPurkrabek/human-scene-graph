#!/usr/bin/env python3
"""Pick a small, schema-balanced sample of questions for the home page.

Usage: python3 -I tools/build_sample.py assets/data/questions.json assets/data/sample.json
"""
import json
import random
import sys

D = json.load(open(sys.argv[1]))
rng = random.Random(7)
by_schema = {}
for q in D['questions']:
    by_schema.setdefault(q['c'], []).append(q)
sample = []
for c in sorted(by_schema):
    sample += rng.sample(by_schema[c], min(3, len(by_schema[c])))
out = {k: v for k, v in D.items() if k != 'questions'}
out['questions'] = sample
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(sample), 'questions')
