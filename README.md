# knissmootez.github.io

My portfolio: **https://knissmootez.github.io**

> I build AI agents that understand and operate networks.

Case studies (NetworkAnalyzer, intent-based 5G slicing over SDN, SDN dynamic firewall) plus more projects, each with a small interactive demo that runs in the browser on real data from the project repositories.

## Built with Claude

This site was designed and coded with **Claude** (Anthropic's AI assistant), working from my notes and my public repositories. The projects, results and mistakes described on it are mine; every number traces back to a repo.

## How it's made

- Plain HTML, CSS and vanilla JavaScript. No framework, no build step. Cookie-free visit counts with GoatCounter (page views and CV downloads, no personal data).
- Served by GitHub Pages straight from the repository root.
- Light and dark themes, keyboard navigable, honours `prefers-reduced-motion`.

| Path | What |
|---|---|
| `index.html` | the whole site |
| `assets/css/site.css` | design tokens and components |
| `assets/js/site.js` | theme toggle and the interactive project topology |
| `assets/js/demos.js` | the interactive demos |
| `assets/data/slicing-eval.json` | 5G slicing agent results, from the CI evaluation run of 1 Nov 2026 ([repo](https://github.com/KnissMootez/Intent-Based-5G-Slicing)) |
| `assets/data/incidents.json` | the 47 test-month alarms, their metrics and the agent's saved diagnoses ([repo](https://github.com/KnissMootez/Anomaly-Detection)) |
| `assets/cv/` | CV downloads |

## Run locally

```bash
python -m http.server 8000
# open http://localhost:8000
```

(Opening `index.html` directly works too, but the demos that load JSON need a local server.)
