# Climb Training V3 preview

Open `/climb-training/v3/` after GitHub Pages deploys this folder. The existing V2.3 root remains unchanged, including its service worker and local-storage keys. V3 uses a distinct key, `climb-training-v3`; on first open it archives the site's V1/V2 state, if present. It does not rewrite or treat V2 checklist data as comparable new measurements. Export your original and V3 backups separately if you continue using both.

## Scope

- Locally stored editable profile and gyms, ordered grade labels and gym-specific comfort/working/project levels.
- Climbing-first planning: reserve the main wall block before adding technique practice, route reading, footwork, movement transfer, and safe project links. On gym visits, supplementary strength is bounded by both planned climbing-block time and available session time; work is rotated across visits. Short, recovery-limited and unfamiliar-gym visits prioritize appropriate wall practice. Numerical caps are conservative programming defaults, not optimal training ratios.
- Equipment-aware exercise library, warm-up, fixed work and recovery steps, duration estimates, rolling exposure accounting, view/restart exercises, and actual work logs.
- A Plan tab with consistent weekly and monthly calendars, a provisional 12-week climbing cycle, session previews and single-day overrides (focus, gym, minutes, move to a free day, rest or restore the usual schedule). Train uses the date’s recommendation and checks actual readiness again. Recent real training, experience and recovery can defer a demanding focus; future previews use current recorded work only, never fabricated completions, and missed sessions are not added as training debt. The calendar phases are coaching templates; the calendar does not prove adaptation or automatically advance grades. Week 7 proposes shorter, easier visits. Calendar days are separated for projected hard sessions; actual 48-hour recovery checks still apply when training. Recovery starts unassessed for new sessions and should be recorded after the fact.
- Same-setup strength, easy endurance and power-endurance progression based on repeated comparable targets, with cautious hard-attempt progression after repeated controlled sessions. Project links are recorded separately from full sends. Repeated successes on identifiable unfamiliar working-grade problems invite reassessment without automatic grade jumps. No composite physical fitness score. Progress shows logged work/exposure and comparable records, not a clinically verified maintenance dose.
- Manual grade calibration, benchmark logging, outside-session logging and backup import/export. Dedicated supported finger holds require experience and suitable equipment. No campus-board or maximal hang prescriptions.
- Preview focuses on bouldering and general strength. Roped climbing grades can be recorded, but automatic rope-specific training and advanced finger-force testing are not implemented. Custom grades are ordinal, not automatically converted across gyms.

The exercise ranges, return-to-training and recovery rules are practical adaptations informed by research. This combined application has not been validated in a controlled training study. The user can shorten or stop a session; pain overrides the plan.

## Validation

```sh
node v3/tests/engine.test.cjs
```

Standalone browser smoke test (requires Playwright and a working Chromium installation):
serve the repository root locally on port 8765, then run `python v3/tests/browser_smoke.py`. It uses a synthetic V2 record, not personal training data. The preview service worker caches its own assets separately from V2.

Evidence: [Stien et al. 2023](https://pubmed.ncbi.nlm.nih.gov/36636194/), [Faggian et al. 2025](https://pubmed.ncbi.nlm.nih.gov/39216626/), [Currier et al. 2026](https://pubmed.ncbi.nlm.nih.gov/41843416/), [Devise et al. 2022](https://pubmed.ncbi.nlm.nih.gov/35498522/), [climbing recovery study 2024](https://pmc.ncbi.nlm.nih.gov/articles/PMC10885134/).

