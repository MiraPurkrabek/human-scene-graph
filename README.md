# Human-Scene Graph: Agentic Body-Aware Spatial Reasoning

**Miroslav Purkrabek**<sup>1,2</sup>, **Shihao Wu**<sup>1</sup>, **Xuepeng Shi**<sup>1</sup>, **Marco Manfredi**<sup>1</sup>
<sup>1</sup>Qualcomm XR Labs · <sup>2</sup>Visual Recognition Group, Czech Technical University in Prague

*In review.*

[**Project page**](https://mirapurkrabek.github.io/human-scene-graph/) ·
[**Paper + supplementary (PDF)**](https://mirapurkrabek.github.io/human-scene-graph/human-scene-graph.pdf) ·
arXiv (soon) ·
[**Dataset**](https://mirapurkrabek.github.io/human-scene-graph/dataset/) ·
[**Question explorer**](https://mirapurkrabek.github.io/human-scene-graph/explorer/) ·
[**3D viewer**](https://mirapurkrabek.github.io/human-scene-graph/viewer/)

## Abstract

AI-glasses assistants and robots must understand how articulated bodies relate to their surroundings over time.
Existing work studies scene geometry and human motion largely in isolation.
Their joint metric relationships over time remain insufficiently evaluated.
We introduce **Human-Scene QA 5K**, the first benchmark for body-aware metric spatial reasoning from real long-term videos.
It covers static geometry, dynamic body–scene relations, and specified geometric edits of people and objects.
Reference answers come from ground-truth annotations, and predictions are scored deterministically with numerical tolerances rather than by an LLM judge.
We propose **Human-Scene Graph (HSG)**, a persistent metric memory of objects and articulated bodies that a frozen vision-language model (VLM) queries through geometric tools.
HSG substantially improves every evaluated VLM without fine-tuning or adaptation, raising accuracy for GPT-5.6 Luna from 20.2% with frame retrieval to 30.0%.
Compression keeps HSG compact as recording duration grows, while preserving most of its reasoning accuracy.
Ground-truth ablations identify perception and object grounding as major performance bottlenecks.
The benchmark establishes a testbed for metric human–scene reasoning, and HSG strengthens frozen VLMs' performance on it.

## Human-Scene QA 5K

| | |
|---|---|
| Questions | 5,000 (3,121 free-response, 1,879 option-set); fixed 1,000-question subset for costly models |
| Videos | 30 real NymeriaPlus recordings, 9 h 27 min, up to 22 min each |
| Question types | static (1,000), dynamic (2,250), virtual edits of people (1,750); 8 families, 24 schemas |
| Answers | computed from ground-truth 3D annotations; deterministic scoring with numerical tolerances |
| Version | v1.0 |

Download the questions (one JSON object per line):

```bash
curl -LO https://mirapurkrabek.github.io/human-scene-graph/data/human-scene-qa-5k.jsonl
sha256sum human-scene-qa-5k.jsonl   # 49b291db6584e3b7552a3defc051437ac79b6a27cdaf399da83b66eaf287df07
```

```python
import json

path = "human-scene-qa-5k.jsonl"
questions = [json.loads(l) for l in open(path)]
q, a = questions[0], questions[0]["answer"]
print(q["question_text"])
print(a["public_value"], a["units"])
```

The fields are described on the [dataset page](https://mirapurkrabek.github.io/human-scene-graph/dataset/#download).
Videos and ground-truth annotations come from [NymeriaPlus](https://arxiv.org/abs/2603.18496); sequence IDs match its recordings.
The licence will be announced with the arXiv release.

## Results

Accuracy (%) on Human-Scene QA 5K with GPT-5.6 Luna; abstentions count as errors.

| Method | Overall | Static | Dynamic | Virtual |
|---|---:|---:|---:|---:|
| Fixed frames | 16.0 | 13.6 | 19.0 | 13.5 |
| Frame-retrieval agent | 20.2 | 14.0 | 25.4 | 17.0 |
| **HSG agent** | **30.0** | 16.8 | 41.2 | 23.1 |

HSG improves every paired VLM on the 1K subset, and ground-truth ablations raise accuracy from 28.2% to 72.9%, or 92.6% with direct object IDs.
More on the [results page](https://mirapurkrabek.github.io/human-scene-graph/results/).

## Citation

```bibtex
@article{purkrabek2026hsg,
  title   = {Human-Scene Graph: Agentic Body-Aware Spatial Reasoning},
  author  = {Purkrabek, Miroslav and Wu, Shihao and Shi, Xuepeng and Manfredi, Marco},
  journal = {In review},
  year    = {2026}
}
```

## This repository

This repository holds the project website, served by GitHub Pages from the `main` branch.
It is a static site with no build step: HTML pages, `assets/` (styles, scripts, data for the charts and the 3D viewer), `data/` (the dataset files) and `tools/` (the Python scripts that generated the site's data from the paper's sources).
After changing the data, `python3 -I tools/build_seo.py` refreshes the search-engine metadata, `llms.txt` and `sitemap.xml`.
