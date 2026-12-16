# Tech-Debt Night Crew

Overnight agents that scan a repo for tech-debt and security signals, route
security fixes through Tirion, keep the SonarQube quality gate green, and
leave a Morning Report with sealed receipts for every action.

Built for the WeMakeDevs **Night Shift** hackathon (Tirion + Omega + SonarQube).
All code, agents, and the SonarQube project were created inside the hackathon
window (Dec 17–23, 2026 IST).

## How it works

1. **Scanner (Agent A)** walks the target repo, runs detectors (security
   patterns, TODO/FIXME density, size, complexity proxy, duplicated lines),
   and checkpoints after every file (`runs/<runId>/checkpoint.json` +
   structured `run.jsonl` timestamps).
2. **Fixer (Agent B)** builds a ranked plan (security first), applies
   whitelisted mechanical fixes locally, and hands every security finding to
   **Tirion** headlessly (`tirion --prompt`) for a minimal fix proposal.
3. **Verifier** accepts a fix only when the test suite passes; every fix or
   handoff is sealed with a SHA-256 receipt.
4. **SonarQube Cloud**: when `SONAR_TOKEN` and `SONAR_PROJECT_KEY` are set,
   the crew consumes live SonarQube issues and the quality-gate status.
   Without them it falls back to local detectors and says so in the report —
   it never fakes a Sonar result.
5. **Morning Report**: `runs/<runId>/MORNING_REPORT.md` summarizes findings,
   receipts, gate status, and what still needs a human.

**Pull-the-plug guarantee:** kill the run mid-scan, restart with `resume`,
and the crew continues from the last checkpoint without redoing finished
files. The demo command proves this.

## Run it

```bash
npm test          # detector, engine, and pull-the-plug tests
npm run demo      # simulated crash after 2 files, then resume to completion
npm run night-run # one full unattended run over fixtures/sample-target
NIGHT_TARGET=/path/to/repo npm run night-run   # point it at a real repo
node src/longrun.js   # 6+ hour unattended cycles (structured logs in runs/)
```

The sample target lives in `fixtures/sample-target/` as `.txt` files so this
repo's own SonarQube gate stays green while the crew still scans realistic
debt-laden source text.

## SonarQube Cloud

- Project: _import in progress — SonarQube Cloud GitHub App installation is
  pending a GitHub sudo-mode confirmation by the account owner (Dec 17, 2026).
  The link and gate status will be recorded here as soon as the first
  Automatic Analysis of `main` completes._
- Quality gate on `main`: _pending first analysis; the default Sonar way
  gate is kept unweakened_

<!-- SONAR_LINK -->

## AI tools used

- **Tirion** (Sonar) — main build/fix tool; security findings are handed to
  Tirion via `tirion --prompt`. Model provider is configured with
  `tirion auth login --setup` (ChatGPT subscription) or `tirion auth set`.
- **Omega** (`@future-agi/omega-*`) — agent orchestration (Scanner/Fixer
  roles and handoffs); `omega setup` connects the model.
- Muse — planning and verification support.

## License

MIT
