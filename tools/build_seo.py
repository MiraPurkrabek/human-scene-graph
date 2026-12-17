#!/usr/bin/env python3
"""Search-engine and LLM metadata for the site. Changes nothing that is displayed.

Usage: python3 -I tools/build_seo.py        (run from the repository root)

Writes, from the site's own data files:
  * per page, between <!-- seo:head --> markers: description, canonical URL, Open Graph
    and Twitter tags, JSON-LD (ScholarlyArticle on the home page, Dataset on the dataset
    page) and Google Scholar citation_* tags on the home page;
  * per page, between <!-- seo:static --> markers: a <noscript> text version of what the
    page draws with JavaScript (tables, questions), for readers that do not run scripts;
  * llms.txt, llms-full.txt and sitemap.xml.
Running it again replaces the generated parts.
"""
import datetime
import html
import json
import re
from pathlib import Path

BASE = 'https://mirapurkrabek.github.io/human-scene-graph/'
ROOT = Path(__file__).resolve().parent.parent
TODAY = datetime.date.today().isoformat()
PDF = BASE + 'human-scene-graph.pdf'
OG_IMAGE = BASE + 'assets/img/og.jpg'
TITLE = 'Human-Scene Graph: Agentic Body-Aware Spatial Reasoning'
ABSTRACT = (
    'AI-glasses assistants and robots must understand how articulated bodies relate to their surroundings over time. '
    'Existing work studies scene geometry and human motion largely in isolation. '
    'Their joint metric relationships over time remain insufficiently evaluated. '
    'We introduce Human-Scene QA 5K, the first benchmark for body-aware metric spatial reasoning from real long-term videos. '
    'It covers static geometry, dynamic body–scene relations, and specified geometric edits of people and objects. '
    'Reference answers come from ground-truth annotations, and predictions are scored deterministically with numerical '
    'tolerances rather than by an LLM judge. '
    'We propose Human-Scene Graph (HSG), a persistent metric memory of objects and articulated bodies that a frozen '
    'vision-language model (VLM) queries through geometric tools. '
    'HSG substantially improves every evaluated VLM without fine-tuning or adaptation, raising accuracy for GPT-5.6 Luna '
    'from 20.2% with frame retrieval to 30.0%. '
    'Compression keeps HSG compact as recording duration grows, while preserving most of its reasoning accuracy. '
    'Ground-truth ablations identify perception and object grounding as major performance bottlenecks. '
    'The benchmark establishes a testbed for metric human–scene reasoning, and HSG strengthens frozen VLMs\' performance on it.'
)
AFF_Q = {'@type': 'Organization', 'name': 'Qualcomm XR Labs'}
AFF_V = {'@type': 'Organization', 'name': 'Visual Recognition Group, Czech Technical University in Prague',
         'url': 'https://vrg.fel.cvut.cz/'}
AUTHORS = [
    ('Miroslav Purkrabek', 'Purkrabek, Miroslav', 'https://mirapurkrabek.github.io/', [AFF_Q, AFF_V]),
    ('Shihao Wu', 'Wu, Shihao', 'http://shihaowu.net/', [AFF_Q]),
    ('Xuepeng Shi', 'Shi, Xuepeng', 'https://scholar.google.com/citations?user=Opn3TyMAAAAJ', [AFF_Q]),
    ('Marco Manfredi', 'Manfredi, Marco', 'https://scholar.google.com/citations?user=I8yGMAEAAAAJ', [AFF_Q]),
]
KEYWORDS = ['spatial reasoning', 'body-aware reasoning', 'vision-language models', 'VLM agents', 'tool use',
            'scene graph', '3D human pose', '3D object detection', 'egocentric video', 'benchmark',
            'question answering', 'NymeriaPlus']

PAGES = {
    '': dict(title=TITLE, type='website',
             desc='Human-Scene QA 5K: 5,000 metric questions about people and 3D scenes over time, and Human-Scene '
                  'Graph, a 3D memory that frozen VLMs query with geometric tools.'),
    'dataset/': dict(title='Human-Scene QA 5K dataset', type='website',
                     desc='Download Human-Scene QA 5K: 5,000 body-aware metric spatial reasoning questions from 30 '
                          'real NymeriaPlus recordings, with statistics and schemas.'),
    'explorer/': dict(title='Human-Scene QA 5K question explorer', type='website',
                      desc='Browse and filter all 5,000 Human-Scene QA 5K questions by sequence, question type, '
                           'schema and answer type, with reference answers.'),
    'viewer/': dict(title='Human-Scene QA 5K 3D viewer', type='website',
                    desc='Interactive 3D viewer of Human-Scene QA 5K questions: ground-truth objects, people, '
                         'virtual edits, measurements and the agent\'s tool calls.'),
    'results/': dict(title='Human-Scene Graph results', type='website',
                     desc='Human-Scene Graph versus frame retrieval on Human-Scene QA 5K: baselines, six VLMs, '
                          'ground-truth ablations and per-family accuracy.'),
    'perception/': dict(title='Human-Scene Graph perception pipeline', type='website',
                        desc='The off-the-shelf perception pipeline behind Human-Scene Graph: 3D object detection '
                             'and 3D human pose from two moving Aria glasses.'),
}

esc = lambda s: html.escape(str(s), quote=True)
fmt = lambda v: '–' if v is None else (f'{v:.1f}' if isinstance(v, float) else str(v))


def load(p):
    return json.loads((ROOT / p).read_text())


R = load('assets/data/results.json')
ST = load('assets/data/stats.json')
SA = load('assets/data/sample.json')
SC = load('assets/data/scenes.json')
SCHEMA_N = {s['id']: s['n'] for s in ST['schemas']}


def table(head, rows, caption=''):
    cap = f'<caption>{esc(caption)}</caption>' if caption else ''
    th = ''.join(f'<th>{esc(h)}</th>' for h in head)
    tr = ''.join('<tr>' + ''.join(f'<td>{esc(c)}</td>' for c in r) + '</tr>' for r in rows)
    return f'<table>{cap}<thead><tr>{th}</tr></thead><tbody>{tr}</tbody></table>'


def qtext(q):
    return ''.join(t for _, t in q['g'])


def qanswer(q):
    if q.get('ord'):
        return ' → '.join(q['o'][p - 1][0] for p in q['ord'])
    if q.get('o'):
        return '; '.join(t for t, ok in q['o'] if ok)
    return q['a']


# ------------------------------------------------------------------ JSON-LD and Scholar tags
PERSONS = [{'@type': 'Person', 'name': n, 'url': u, 'affiliation': a} for n, _, u, a in AUTHORS]
ARTICLE = {
    '@type': 'ScholarlyArticle', '@id': BASE + '#paper', 'headline': TITLE, 'name': TITLE,
    'abstract': ABSTRACT, 'author': PERSONS, 'url': BASE, 'keywords': KEYWORDS, 'inLanguage': 'en',
    'creativeWorkStatus': 'In review', 'image': OG_IMAGE,
    'encoding': {'@type': 'MediaObject', 'contentUrl': PDF, 'encodingFormat': 'application/pdf',
                 'name': 'Paper with supplementary material'},
    'mentions': {'@id': BASE + 'dataset/#dataset'},
}
DATASET = {
    '@type': 'Dataset', '@id': BASE + 'dataset/#dataset', 'name': 'Human-Scene QA 5K',
    'alternateName': ['HumanSceneQA-5K', 'Human-Scene QA'],
    'description': ('Human-Scene QA 5K is a benchmark of 5,000 questions for body-aware metric spatial reasoning '
                    'from 30 real long NymeriaPlus recordings (9 h 27 min) with synchronized egocentric videos. '
                    'Questions are instantiated from 24 human-designed schemas covering static object geometry, '
                    'dynamic body–scene relations and virtual edits of people (location, orientation, body shape '
                    'and pose). Reference answers are computed from ground-truth 3D annotations and scored '
                    'deterministically with numerical tolerances; no LLM writes questions or judges answers.'),
    'url': BASE + 'dataset/', 'version': '1.0', 'inLanguage': 'en', 'isAccessibleForFree': True,
    'creator': PERSONS, 'keywords': KEYWORDS,
    'isBasedOn': {'@type': 'Dataset', 'name': 'NymeriaPlus', 'url': 'https://arxiv.org/abs/2603.18496'},
    'citation': {'@id': BASE + '#paper'},
    'distribution': [
        {'@type': 'DataDownload', 'name': 'human-scene-qa-5k.jsonl', 'encodingFormat': 'application/jsonl',
         'contentUrl': BASE + 'data/human-scene-qa-5k.jsonl', 'contentSize': '12.7 MB',
         'sha256': '49b291db6584e3b7552a3defc051437ac79b6a27cdaf399da83b66eaf287df07'},
        {'@type': 'DataDownload', 'name': 'human-scene-qa-5k.jsonl.gz', 'encodingFormat': 'application/gzip',
         'contentUrl': BASE + 'data/human-scene-qa-5k.jsonl.gz', 'contentSize': '1.4 MB'},
    ],
    'variableMeasured': ['question_text', 'answer', 'tolerance', 'options', 'time_scope', 'schema_id', 'sequence_id'],
}
SITE = {'@type': 'WebSite', '@id': BASE + '#site', 'name': 'Human-Scene Graph', 'url': BASE}


def jsonld(*nodes):
    g = {'@context': 'https://schema.org', '@graph': list(nodes)}
    return '<script type="application/ld+json">' + json.dumps(g, ensure_ascii=False).replace('</', '<\\/') + '</script>'


def scholar_tags():
    t = [('citation_title', TITLE)]
    for _, last_first, _, affs in AUTHORS:
        t.append(('citation_author', last_first))
        t += [('citation_author_institution', a['name']) for a in affs]
    t += [('citation_publication_date', '2026'), ('citation_pdf_url', PDF), ('citation_abstract', ABSTRACT),
          ('citation_keywords', '; '.join(KEYWORDS))]
    return '\n'.join(f'<meta name="{k}" content="{esc(v)}">' for k, v in t)


def head(path):
    p = PAGES[path]
    url = BASE + path
    title = p['title']
    lines = [
        f'<meta name="description" content="{esc(p["desc"])}">',
        f'<link rel="canonical" href="{url}">',
        f'<meta property="og:type" content="{p["type"]}">',
        '<meta property="og:site_name" content="Human-Scene Graph">',
        f'<meta property="og:title" content="{esc(title)}">',
        f'<meta property="og:description" content="{esc(p["desc"])}">',
        f'<meta property="og:url" content="{url}">',
        f'<meta property="og:image" content="{OG_IMAGE}">',
        '<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">',
        '<meta property="og:image:alt" content="A question about a person and a ceiling light, answered wrongly from '
        'video frames and correctly from the Human-Scene Graph.">',
        '<meta name="twitter:card" content="summary_large_image">',
        f'<meta name="twitter:title" content="{esc(title)}">',
        f'<meta name="twitter:description" content="{esc(p["desc"])}">',
        f'<meta name="twitter:image" content="{OG_IMAGE}">',
        '<meta name="author" content="Miroslav Purkrabek, Shihao Wu, Xuepeng Shi, Marco Manfredi">',
        '<link rel="alternate" type="text/plain" href="' + BASE + 'llms.txt" title="Plain-text summary for LLMs">',
    ]
    if path == '':
        lines += [scholar_tags(), jsonld(SITE, ARTICLE)]
    elif path == 'dataset/':
        lines += [jsonld(DATASET)]
    else:
        lines += [jsonld({'@type': 'WebPage', 'name': title, 'description': p['desc'], 'url': url,
                          'isPartOf': {'@id': BASE + '#site'}, 'about': {'@id': BASE + '#paper'}})]
    return '\n'.join(lines)


# ------------------------------------------------------------------ static text versions
def links_block():
    return (f'<p>Paper with supplementary material: <a href="{PDF}">{PDF}</a>. Dataset: '
            f'<a href="{BASE}data/human-scene-qa-5k.jsonl">human-scene-qa-5k.jsonl</a>. '
            f'Plain-text summary: <a href="{BASE}llms-full.txt">llms-full.txt</a>.</p>')


def main_table():
    return table(['Method', 'Accuracy', 'Abstained', 'Answered acc.', 'Cost (USD)', 'Static', 'Dynamic', 'Virtual'],
                 [[r['name']] + [fmt(r[c]) for c in R['main']['cols']] for r in R['main']['rows']],
                 'Accuracy (%) on Human-Scene QA 5K with GPT-5.6 Luna')


def models_table():
    return table(['Model', 'Representation', 'Accuracy', 'Abstained', 'Answered acc.', 'Static', 'Dynamic', 'Virtual'],
                 [[m['model'] + (' (text-only)' if m.get('text_only') else ''), 'HSG' if m['hsg'] else 'Frame retrieval',
                   fmt(m['acc']), fmt(m['abst']), fmt(m['answ']), fmt(m['static']), fmt(m['dynamic']), fmt(m['virtual'])]
                  for m in R['models']], 'Accuracy (%) across VLMs on Human-Scene QA 1K')


def ablation_table():
    A = R['ablation']
    return table(['Run', 'Ground truth substituted', 'Accuracy', 'Static', 'Dynamic', 'Virtual', 'Abstained'],
                 [[r['id'], ', '.join(A['sub_long'][i] for i, g in enumerate(r['gt']) if g) or 'none (perception)',
                   fmt(r['acc']), fmt(r['static']), fmt(r['dynamic']), fmt(r['virtual']), fmt(r['abst'])]
                  for r in A['rows']], 'Ground-truth ablations with GPT-5.6 Luna on Human-Scene QA 1K')


def family_table():
    names = {'Luna retrieval': 'GPT-5.6 Luna, frame retrieval', 'Luna HSG': 'GPT-5.6 Luna, HSG',
             'Gemini retrieval': 'Gemini 3.8 Flash, frame retrieval', 'Gemini HSG': 'Gemini 3.8 Flash, HSG'}
    src = dict(R['family_models'], **R['family_ablation'])
    return table(['Run'] + R['family_axes'], [[names.get(k, k)] + [fmt(x) for x in v] for k, v in src.items()],
                 'Accuracy (%) per question family, Human-Scene QA 1K')


def schema_table():
    return table(['Schema', 'Family', 'Type', 'Template', 'Perception needed', 'Questions'],
                 [[s['name'], s['family'], s['type'], s['template'], s['perception'], SCHEMA_N.get(s['id'], '')]
                  for s in SA['schemas']], 'The 24 question schemas of Human-Scene QA 5K')


def sequence_table():
    return table(['#', 'Participant', 'Scenario', 'Duration (min)', 'Eligible objects', 'Questions (5K)', 'Questions (1K)'],
                 [[s['n'], s['name'], s['scenario'], f"{s['duration_s'] / 60:.1f}", s['eligible'], s['q5k'], s['q1k']]
                  for s in SA['sequences']], 'The 30 NymeriaPlus recordings')


def sample_list(n=None):
    qs = SA['questions'][:n] if n else SA['questions']
    items = []
    for q in qs:
        sc = SA['schemas'][q['c']]
        opts = ''
        if q.get('o'):
            opts = ' Options: ' + '; '.join(f'({"ABCDEFGH"[i]}) {t}' for i, (t, _) in enumerate(q['o'])) + '.'
        items.append(f'<li><b>{esc(sc["name"])}</b> ({esc(sc["type"])}, {esc(SA["sequences"][q["s"]]["name"])}): '
                     f'{esc(qtext(q))}{esc(opts)} Answer: {esc(qanswer(q))} (tolerance: {esc(q["tol"])}).</li>')
    return '<ol>' + ''.join(items) + '</ol>'


def viewer_list():
    out = []
    for i, it in enumerate(SC['items']):
        q = ''.join(t for _, t in it['question'])
        ref = it['reference'] or '; '.join(o[0] for o in it['options'] if o[1])
        s = f'<li><b>Example {i + 1}</b> ({esc(it["seq"])}, {esc(it["schema"])}): {esc(q)} Reference answer: {esc(ref)}.'
        t = it.get('trace')
        if t:
            calls = '; '.join(f'{c["tool"]}({c["args"]}) → {c["out"]}' for st in t['steps'] for c in st)
            s += (f' Agent on ground-truth geometry (ablation A6) answered {esc(t["answer"])} '
                  f'({"correct" if t["correct"] else "wrong"}) with {t["calls"]} tool calls: {esc(calls)}.')
        out.append(s + '</li>')
    return '<ol>' + ''.join(out) + '</ol>'


STATIC = {
    '': lambda: (f'<h2>Abstract</h2><p>{esc(ABSTRACT)}</p>{links_block()}<h2>Main results</h2>{main_table()}'
                 f'{models_table()}'),
    'dataset/': lambda: (f'{links_block()}{schema_table()}{sequence_table()}'),
    'explorer/': lambda: ('<p>The explorer needs JavaScript. A sample of the 5,000 questions, three per schema, '
                          'with reference answers:</p>' + sample_list() + links_block()),
    'viewer/': lambda: ('<p>The 3D viewer needs JavaScript and WebGL. Its examples, with reference answers and, '
                        'where saved, the agent\'s tool calls:</p>' + viewer_list()),
    'results/': lambda: main_table() + models_table() + ablation_table() + family_table(),
    'perception/': lambda: table(['#', 'Participant', 'Eligible-object recall (%)', 'Pose MPJPE, camera-aligned (mm)',
                                  'Pose coverage (%)'],
                                 [[s['n'], s['name'], fmt(R['object_detection']['recall'][i]),
                                   fmt(R['human_pose']['mpjpe_camera'][i]), fmt(R['human_pose']['coverage'][i])]
                                  for i, s in enumerate(SA['sequences'])], 'Perception quality per sequence'),
}


def put(s, tag, content, before):
    block = f'<!-- seo:{tag} -->\n{content}\n<!-- /seo:{tag} -->'
    pat = re.compile(rf'<!-- seo:{tag} -->.*?<!-- /seo:{tag} -->', re.S)
    if pat.search(s):
        return pat.sub(lambda m: block, s)
    i = s.index(before)
    return s[:i] + block + '\n' + s[i:]


def page(path):
    f = ROOT / (path + 'index.html')
    s = f.read_text()
    s = re.sub(r'\n<meta name="description" content="[^"]*">', '', s)
    s = re.sub(r'\n<meta (property="og:[a-z:_]+"|name="twitter:[a-z]+") content="[^"]*">', '', s)
    s = put(s, 'head', head(path), '</head>')
    body = STATIC[path]()
    anchor = '</main>' if '</main>' in s else '<noscript><p style="padding:20px">'
    s = put(s, 'static', f'<noscript class="seo-static">{body}</noscript>', anchor)
    f.write_text(s)


def llms():
    p = PAGES
    short = f"""# Human-Scene Graph: Agentic Body-Aware Spatial Reasoning

> Human-Scene QA 5K is a benchmark of 5,000 metric questions about people and 3D scenes over time, from 30 real NymeriaPlus recordings. Human-Scene Graph (HSG) is a persistent metric memory of objects and articulated bodies that a frozen vision-language model queries through 25 geometric tools. HSG raises GPT-5.6 Luna from 20.2% (frame retrieval) to 30.0% on the benchmark and improves every evaluated VLM without fine-tuning.

Authors: Miroslav Purkrabek (Qualcomm XR Labs; Visual Recognition Group, Czech Technical University in Prague), Shihao Wu, Xuepeng Shi, Marco Manfredi (Qualcomm XR Labs). Status: in review, 2026.

## Paper
- [Paper with supplementary material (PDF)]({PDF})
- [Full plain-text summary with tables]({BASE}llms-full.txt)

## Dataset
- [Dataset page]({BASE}dataset/): {p['dataset/']['desc']}
- [human-scene-qa-5k.jsonl]({BASE}data/human-scene-qa-5k.jsonl): one JSON object per line, 12.7 MB
- [human-scene-qa-5k.jsonl.gz]({BASE}data/human-scene-qa-5k.jsonl.gz): gzip, 1.4 MB

## Pages
- [Overview]({BASE}): {p['']['desc']}
- [Question explorer]({BASE}explorer/): {p['explorer/']['desc']}
- [3D viewer]({BASE}viewer/): {p['viewer/']['desc']}
- [Results]({BASE}results/): {p['results/']['desc']}
- [Perception]({BASE}perception/): {p['perception/']['desc']}
"""
    (ROOT / 'llms.txt').write_text(short)

    def md(head_, rows):
        return '| ' + ' | '.join(map(str, head_)) + ' |\n|' + '---|' * len(head_) + '\n' + \
            ''.join('| ' + ' | '.join(str(c) for c in r) + ' |\n' for r in rows)

    A = R['ablation']
    full = short + f"""
## Abstract
{ABSTRACT}

## Benchmark
- 5,000 questions (3,121 free-response, 1,879 option-set) over 30 recordings (9 h 27 min, up to 22 min each); a fixed 1,000-question subset (Human-Scene QA 1K) is used for costly models.
- Three question types: static (1,000), dynamic (2,250) and virtual (1,750); eight families; 24 schemas.
- Reference answers come from ground-truth 3D annotations. Scoring is deterministic: numerical answers are correct within a tolerance, option questions need the exact option, set or order, and abstentions count as errors.
- File format: one JSON object per line with instance_id, sequence_id, schema_id, response_mode, question_text, question_rendering, answer (answer_type, value, public_value, units), tolerance, options, answer_option_ids, time_scope and answer_intervals.

### Schemas
{md(['Schema', 'Family', 'Type', 'Template', 'Perception', 'Questions'], [[s['name'], s['family'], s['type'], s['template'].replace('|', '/'), s['perception'], SCHEMA_N.get(s['id'], '')] for s in SA['schemas']])}
## Method
HSG stores static object nodes (oriented 3D boxes and visual descriptions) and human nodes (30 Hz 3D pose history, appearance, head direction), linked by time-varying human–object relations. It is built from two moving Aria glasses with off-the-shelf perception: OWLv2 2D detection, Boxer 3D lifting and DINO-assisted merging for objects; SAM 3.1 detection, SAM-3D-Body reconstruction and multi-view merging for people. A frozen VLM never sees images: it calls 25 read-only tools to list and describe objects and people, measure distances, directions and joint positions at an instant or over a window, find temporal extrema, and create virtual humans (changed location, orientation, body shape or pose) for "what if" questions. Sparse links and compression keep a 15-minute recording at about 10 MB (5.9x smaller) for a 1.3 percentage-point accuracy cost.

## Results
### Human-Scene QA 5K, GPT-5.6 Luna (accuracy %, abstentions count as errors)
{md(['Method', 'Accuracy', 'Abstained', 'Answered acc.', 'Cost (USD)', 'Static', 'Dynamic', 'Virtual'], [[r['name']] + [fmt(r[c]) for c in R['main']['cols']] for r in R['main']['rows']])}
### Across VLMs, Human-Scene QA 1K
{md(['Model', 'Representation', 'Accuracy', 'Static', 'Dynamic', 'Virtual'], [[m['model'] + (' (text-only)' if m.get('text_only') else ''), 'HSG' if m['hsg'] else 'Frame retrieval', fmt(m['acc']), fmt(m['static']), fmt(m['dynamic']), fmt(m['virtual'])] for m in R['models']])}
### Ground-truth ablations, GPT-5.6 Luna, Human-Scene QA 1K
{md(['Run', 'Ground truth substituted', 'Accuracy'], [[r['id'], ', '.join(A['sub_long'][i] for i, g in enumerate(r['gt']) if g) or 'none', fmt(r['acc'])] for r in A['rows']])}
## Takeaways
1. Explicit geometry helps every VLM: HSG improves overall and answered-question accuracy for every paired VLM and narrows the spread between models.
2. Perception is the bottleneck: ground-truth ablations lift accuracy from 28.2% to 72.9%, and to 92.6% with direct object IDs.
3. Sequence diversity matters: method rankings can reverse on individual recordings, so smaller evaluation subsets should keep broad sequence coverage.
4. Rankings depend on tool use: Gemini 3.8 Flash leads with HSG but trails GPT-5.6 Luna with frame retrieval.
5. Report abstention: abstaining counts as an error, so report abstention and answered-question accuracy alongside overall accuracy.
6. Tools beat scale on cost: smaller models with HSG can outperform larger frame-retrieval agents at lower answering cost.

## Citation
```bibtex
@article{{purkrabek2026hsg,
  title   = {{{TITLE}}},
  author  = {{Purkrabek, Miroslav and Wu, Shihao and Shi, Xuepeng and Manfredi, Marco}},
  journal = {{In review}},
  year    = {{2026}}
}}
```
"""
    (ROOT / 'llms-full.txt').write_text(full)


def sitemap():
    urls = list(PAGES) + ['human-scene-graph.pdf', 'llms.txt', 'llms-full.txt']
    body = ''.join(f'<url><loc>{BASE}{u}</loc><lastmod>{TODAY}</lastmod></url>\n' for u in urls)
    (ROOT / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n'
                                      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + '</urlset>\n')


if __name__ == '__main__':
    for path in PAGES:
        page(path)
    llms()
    sitemap()
    print('ok')
