#!/usr/bin/env python3
"""Build the compact JSON files the website reads.

Usage: python3 -I tools/build_data.py <paper-source-dir> <out-dir>

<paper-source-dir> is the unpacked paper archive (with data/ and figures/);
nothing from it is copied verbatim except the released benchmark file.
"""
import collections as C
import gzip
import hashlib
import json
import math
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from qa_format import answer_text, tolerance_text  # noqa: E402

SRC = Path(sys.argv[1])
OUT = Path(sys.argv[2])
OUT.mkdir(parents=True, exist_ok=True)
QA_FILE = SRC / 'data' / 'Human-Scene-5000-QA-30seq-v5.3.1.compact.jsonl'

# ---------------------------------------------------------------- sequences (Table S1)
COHORT = """1|Aimee Davis|63lfeb|dance|16:51.3|83|10|234.6|167|33
2|Alan Burns|zch0c7|cooking|18:34.7|190|9|215.9|167|33
3|Alison Riddle|ayav9z|laundry|19:45.9|148|21|224.8|166|33
4|Anthony Perez|bkj751|by my desk|18:24.0|53|7|32.1|167|34
5|Breanna Reese|cfg468|game night|21:51.3|87|4|160.6|167|34
6|Christina Jones|iizndy|relax at home|18:00.0|93|7|152.4|167|34
7|Christy Ramirez|0y2z11|welcome to my place|20:10.3|408|18|370.5|166|33
8|Danielle Ortiz|hjma54|do as i command|18:22.3|119|12|312.0|167|34
9|Danielle Pierce|y2zcso|where is x|17:46.9|284|21|432.8|166|33
10|Danielle Wu|yugj1m|party|19:00.9|96|19|272.5|166|33
11|David Hall|hd5lpz|do as i command|19:13.7|132|13|369.9|167|33
12|Dean Krause|e3myru|where is x|20:00.2|260|37|524.8|167|33
13|Dominique Frye|2vfq4p|body stretch|19:41.0|90|10|213.8|167|33
14|Elizabeth Morgan|nfmn6i|simon says|16:55.6|301|28|331.2|167|33
15|Eric Martin|oeiu1g|laundry|17:11.8|124|3|156.9|166|33
16|Erica Sims|53rawd|workout|18:42.9|57|2|293.5|167|33
17|Frank Hayden|d1pep2|fresh air|19:47.4|287|2|672.0|166|33
18|Frederick Young|q30n7j|dance|18:05.3|97|5|290.6|167|34
19|Jerry Shaffer|295gtc|housekeeping|18:36.4|77|9|305.3|166|33
20|Joanne White|5cv2fd|relax at home|17:51.8|69|11|68.8|167|34
21|Joshua Thompson|as5wpi|body stretch|18:34.2|75|7|221.5|167|34
22|Julie Taylor|qtbv6w|by my desk|22:22.1|95|5|85.1|166|33
23|Justin Jackson|bw0jz0|party|18:03.2|103|4|214.1|167|33
24|Kaylee Johnson|45ge62|cooking|19:37.4|71|9|169.9|166|33
25|Kyle Parker|0t4wnw|making a mess|17:42.5|150|20|279.7|167|33
26|Laura Wilson|4j7o80|charades|18:41.5|44|4|193.9|167|34
27|Michael Griffin|g5u8n8|laundry|21:30.8|103|8|234.5|167|34
28|Mitchell Mcdonald|mq1a2s|workout|19:16.7|64|7|339.7|167|34
29|Rebecca Ward|39a7o2|workout|18:41.4|159|18|549.2|166|33
30|Robert Howard|cusxmk|charades|17:56.9|128|14|152.9|167|33"""
seqs = []
for line in COHORT.splitlines():
    n, name, sid, scen, dur, raw, elig, path, q5, q1 = line.split('|')
    m, s = dur.split(':')
    seqs.append(dict(n=int(n), name=name, sid=sid, scenario=scen, duration_s=round(int(m) * 60 + float(s), 1),
                     raw=int(raw), eligible=int(elig), path_m=float(path), q5k=int(q5), q1k=int(q1)))
seq_by_sid = {s['sid']: i for i, s in enumerate(seqs)}

# ---------------------------------------------------------------- schema catalog (Tabs. S3, S4, S6)
# id, display name, family, reasoning type, perception, public template
SCHEMAS = [
    ('object.dimension_value', 'Object dimensions', 'Object properties', 'static', 'object', 'What is the <quantity> of <object>?'),
    ('object_pair.distance', 'Object-pair distance', 'Object layout', 'static', 'object', 'How far apart are <object 1> and <object 2>?'),
    ('object_pair.distance_difference', 'Pair-distance difference', 'Object layout', 'static', 'object', 'How much further apart are <object 1> and <object 2> than <object 2> and <object 3>?'),
    ('object.within_threshold', 'Object threshold', 'Object layout', 'static', 'object', 'Which of these objects are within <threshold> of <object>?'),
    ('body.measurement_at_time', 'Body measurement', 'Human kinematics', 'dynamic', 'human', 'At <timestamp>, what was the <quantity> of <person>?'),
    ('joint_pair.distance', 'Joint-pair distance', 'Human kinematics', 'dynamic', 'human', 'At <timestamp>, what was the distance between the <body part 1> and the <body part 2> of <person>?'),
    ('joint.position_or_height_at_time', 'Joint position or height', 'Human–object', 'dynamic', 'both', 'At <timestamp>, how high was the <body part> of <person>?'),
    ('joint_object.distance_at_time', 'Joint-object distance', 'Human–object', 'dynamic', 'both', 'At <timestamp>, how far was the <body part> of <person> from <object>?'),
    ('person_object.closest_time', 'Closest time to object', 'Human–object', 'dynamic', 'both', 'When was <person> closest to <object> <time window>?'),
    ('person_object.within_threshold_at_time', 'Person-object threshold', 'Human–object', 'dynamic', 'both', 'At <timestamp>, which of these objects were within <threshold> of <person>?'),
    ('person_object.closest_joint_at_time', 'Closest joint to object', 'Human–object', 'dynamic', 'both', 'At <timestamp>, which body part of <person> was closest to <object>?'),
    ('person_object.closest_object_at_time', 'Closest object to person', 'Human–object', 'dynamic', 'both', 'At <timestamp>, which of these objects was closest to <person>?'),
    ('person_object.direction_at_time', 'Head-relative direction', 'Human–object', 'dynamic', 'both', 'At <timestamp>, where was <object> relative to the head direction of <person>? Answer using the clock method.'),
    ('virtual_body_shape.joint_object.minimum_distance_in_window', 'Virtual body-shape minimum distance', 'Virtual body shape', 'virtual', 'both', 'What would be the minimum distance between the <body part> of <person> and <object> <time window> if they <virtual shape description> and performed the same motion?'),
    ('virtual_body_shape.joint_object.distance_at_time', 'Virtual body-shape distance', 'Virtual body shape', 'virtual', 'both', 'At <timestamp>, what would be the distance between the <body part> of <person> and <object> if they <virtual shape description> while keeping the same pose?'),
    ('virtual_location.person_object.closest_object_at_time', 'Virtual-location closest object', 'Virtual location', 'virtual', 'both', 'At <timestamp>, which of these objects would be closest to <person> if they moved <quantity> away from <object> without changing pose or facing direction?'),
    ('virtual_location.person_object.distance_at_time', 'Virtual-location distance', 'Virtual location', 'virtual', 'both', 'At <timestamp>, what would be the distance between <person> and <object 1> if they moved <quantity> away from <object 2> without changing pose or facing direction?'),
    ('virtual_location.person_object.within_threshold_at_time', 'Virtual-location threshold', 'Virtual location', 'virtual', 'both', 'At <timestamp>, which of these objects would be within <threshold> of <person> if they moved <quantity> towards <object> without changing pose or facing direction?'),
    ('virtual_orientation.person_object.closest_joint_at_time', 'Virtual-orientation closest joint', 'Virtual orientation', 'virtual', 'both', 'At <timestamp>, which body part of <person> would be closest to <object> if they turned toward <quantity> while keeping the same pose?'),
    ('virtual_orientation.person_object.direction_at_time', 'Virtual-orientation direction', 'Virtual orientation', 'virtual', 'both', 'At <timestamp>, where would <object> be relative to the head direction of <person> if they turned toward <quantity> while keeping the same pose? Answer using the clock method.'),
    ('virtual_pose.person_object.closest_joint_at_time', 'Virtual-pose closest joint', 'Virtual pose', 'virtual', 'both', 'At <timestamp>, which body part of <person> would be closest to <object> if they adopted <named virtual pose>?'),
    ('virtual_pose.person_object.closest_object_at_time', 'Virtual-pose closest object', 'Virtual pose', 'virtual', 'both', 'At <timestamp>, which of these objects would be closest to <person> if they adopted <named virtual pose>?'),
    ('virtual_pose.person_object.direction_at_time', 'Virtual-pose direction', 'Virtual pose', 'virtual', 'both', 'At <timestamp>, where would <object> be relative to the head direction of <person> if they adopted <named virtual pose>? Answer using the clock method.'),
    ('virtual_pose.person_object.rank_by_distance_at_time', 'Virtual-pose distance rank', 'Virtual pose', 'virtual', 'both', 'At <timestamp>, rank these objects from closest to farthest from <person> if they adopted <named virtual pose>.'),
]
schema_idx = {s[0]: i for i, s in enumerate(SCHEMAS)}
FAMILIES = ['Object layout', 'Object properties', 'Human kinematics', 'Human–object',
            'Virtual body shape', 'Virtual location', 'Virtual orientation', 'Virtual pose']

# answer kinds shown to users (Fig. S5, with time split out of distance)
ANSWER_KIND = {'metres': 'Distance', 'number': 'Distance', 'timestamp': 'Time', 'clock_hour': 'Orientation',
               'numeric': 'Body measurement', 'joint': 'Single choice', 'object': 'Single choice',
               'object_set': 'Select all', 'ordered_objects': 'Ranking'}
KINDS = ['Distance', 'Time', 'Orientation', 'Body measurement', 'Single choice', 'Select all', 'Ranking']
ROLES = ['plain', 'object', 'person', 'body_landmark', 'timestamp', 'time_window', 'quantity', 'threshold',
         'virtual_shape', 'named_virtual_pose', 'reference_virtual_pose']


rows = [json.loads(l) for l in open(QA_FILE)]
assert len(rows) == 5000
qs = []
for r in rows:
    sid = r['sequence_id'].rsplit('_', 1)[1]
    segs = [[ROLES.index(s['role']), s['text']] for s in r['question_rendering']['render_full']]
    opts = sorted(r['options'], key=lambda o: o['presentation_index'])
    correct_ids = r['answer_option_ids']
    options = [[o['display_text'], 1 if o['is_correct'] else 0] for o in opts]
    order = None
    if r['answer']['answer_type'] == 'ordered_objects':
        pos = {o['option_id']: i + 1 for i, o in enumerate(opts)}
        order = [pos[i] for i in correct_ids]
    ts = r['time_scope']
    if ts['kind'] == 'instant':
        time = [round(ts['time_s'], 2)]
    elif ts['kind'] == 'window':
        time = [round(ts['start_time_s'], 2), round(ts['end_time_s_exclusive'], 2)]
    else:
        time = []
    q = dict(i=r['instance_id'], s=seq_by_sid[sid], c=schema_idx[r['schema_id']],
             k=KINDS.index(ANSWER_KIND[r['answer']['answer_type']]), g=segs, t=time,
             tol=tolerance_text(r))
    if options:
        q['o'] = options
    if order:
        q['ord'] = order
    at = answer_text(r)
    if at:
        q['a'] = at
    qs.append(q)

# deterministic order: sequence, schema, time
qs.sort(key=lambda q: (q['s'], q['c'], q['t'][0] if q['t'] else -1, q['i']))
explorer = dict(version='5.3.1', roles=ROLES, kinds=KINDS, families=FAMILIES,
                schemas=[dict(id=s[0], name=s[1], family=s[2], type=s[3], perception=s[4], template=s[5]) for s in SCHEMAS],
                sequences=seqs, questions=qs)
(OUT / 'questions.json').write_text(json.dumps(explorer, ensure_ascii=False, separators=(',', ':')))

# ---------------------------------------------------------------- dataset statistics
cnt_schema = C.Counter(r['schema_id'] for r in rows)
cnt_kind = C.Counter(ANSWER_KIND[r['answer']['answer_type']] for r in rows)
cnt_opts = C.Counter(len(r['options']) for r in rows if r['options'])
cnt_mode = C.Counter(r['response_mode'] for r in rows)
cnt_seq = C.Counter(seq_by_sid[r['sequence_id'].rsplit('_', 1)[1]] for r in rows)
roles = C.Counter(s['role'] for r in rows for s in r['question_rendering']['render_full'])
words = [len(r['question_text'].split()) for r in rows]

# object class weights for the word cloud (Fig. 3b)
weights = json.loads((SRC / 'figures/benchmark/object_class_weights.json').read_text())
stats = dict(
    total=len(rows),
    schemas=[dict(id=s[0], name=s[1], family=s[2], type=s[3], perception=s[4], n=cnt_schema[s[0]]) for s in SCHEMAS],
    answer_kinds=[dict(kind=k, n=cnt_kind[k]) for k in KINDS],
    response_modes=dict(cnt_mode),
    options_5k={str(k): cnt_opts[k] for k in sorted(cnt_opts)},
    # Fig. S6 reports the fixed 1K subset as percentages of all questions.
    options_1k_pct={'4': 19.5, '5': 9.7, '6': 4.8, '7': 2.4, '8': 1.2},
    per_sequence=[cnt_seq[i] for i in range(30)],
    roles=dict(roles),
    question_words=dict(mean=round(sum(words) / len(words), 1), min=min(words), max=max(words)),
    object_classes=weights["classes"],
)
(OUT / 'stats.json').write_text(json.dumps(stats, ensure_ascii=False, indent=1))

sha = hashlib.sha256(QA_FILE.read_bytes()).hexdigest()
print('questions:', len(qs), 'sha256', sha)
print('explorer json bytes', (OUT / 'questions.json').stat().st_size)
print(json.dumps({k: v for k, v in stats.items() if k not in ('object_classes',)})[:1500])
