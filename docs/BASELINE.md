# Step 0 — 30-Day Baseline Audit

Complete this sheet before expanding coding-agent usage or tuning WIP caps.
Run `npm run metrics` (or `npm run metrics -- --days 30 --repo owner/name`) to populate the Git and GitHub rows automatically.

## Pilot Scope
- **Target repository:** `<repo-name>`
- **Owning squad (single owner):** `<squad-name>`
- **Active human reviewers (`R`):** `<count>` (starting WIP cap = `2 * R`)
- **Bounded 60-day pilot lane:** (e.g., partner adapters, framework upgrades, operational workbenches — keep messy core ledgers out of Step 0)

## 30-Day Baseline Numbers
| Metric | Baseline Value | Target After Step 4 | Source |
|---|---:|---:|---|
| Median CI duration (push to green) | `TBD min` | `< 5–8 min` | GitHub Actions / CI history |
| p90 CI duration | `TBD min` | `< 12 min` | GitHub Actions / CI history |
| Median PR time-to-first-review | `TBD hrs` | `<= baseline` | `npm run metrics` (`gh`) |
| Open non-draft PRs per reviewer (WIP) | `TBD` | `<= 2.0` | `npm run metrics` (`gh`) |
| 14-day rework / churn rate | `TBD %` | `<= baseline` | `npm run metrics` (`git`) |
| Batch size p50 / p90 (logic lines) | `TBD / TBD` | `< 150 / < 350` | `npm run metrics` (`git`) |
| Ownership stalls (PRs waiting on chat for owner) | `TBD` | `0` | PR comments / CODEOWNERS |

## Step 0 Exit Gate
- [ ] All 30-day baseline metrics recorded above
- [ ] Single bounded pilot lane agreed with the owning squad
- [ ] Active reviewer count (`R`) set in `.github/workflows/pull-gate.yml` (`WIP_LIMIT`)
