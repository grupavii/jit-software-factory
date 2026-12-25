## What & Why (Single Concern)
<!-- One-sentence summary of the single concern addressed by this PR. -->

## Lane & Scope Check
- [ ] Single concern per PR (no bundled refactors + migrations + feature work)
- [ ] Under Heijunka batch limit (`<= 350` logic lines excluding lockfiles, snapshots, and fixtures)
- [ ] Local Andon Cord passed (`npm run andon` + relevant service tests)
- [ ] Lane expected: `lane:green` (reversible, inside Golden Path) OR `lane:red-owner-required` (irreversible boundary touched)

## Red Lane Comprehension Check (Required when `lane:red-owner-required` is applied)
<!-- Write in your own words. Do not paste an LLM-generated diff summary. -->
- **Boundary touched:** (e.g., `db/migration/`, `contracts/async/`, `runtime.json`, `application.yml`, build/CI)
- **State transitions affected:**
- **Primary failure mode & blast radius:**
- **Rollback / forward-fix path:**
