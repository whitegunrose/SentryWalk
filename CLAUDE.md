# SentryWalk

Security guard patrol system (COMP 490, CSUN, Fall 2026), built by a team. Guards tap NFC stickers at checkpoints during hourly patrols; a Go server saves each scan; supervisors watch a live web dashboard; a Java checker judges whole shifts after the fact.

This file is for every teammate's Claude Code session. Read it in full before starting work, and follow the rules at the bottom.

## How the parts fit

```
[NFC tag] --tap--> [Flutter app]  --POST /scans------------->  [Go server :8000] --> data/E_live.csv --> [Java checker]
[NFC tag] --tap--> [phone browser] --GET /scan?tag=… (tag link)-->       |                                  (walk verdicts)
                                                                        +--> /dashboard (supervisors)
```

| Path | Part | Language |
|---|---|---|
| `src/`, `tests/`, `inputs/` | Java checker: reads route R, tags T, events E and prints one verdict per walk (complete, incomplete, missed, late, LONG GAP, SYNCED LATE) | Java (JDK 25) |
| `server/` | Scan server: scans API, tag links, walk progress, admin dashboard. Standard library only, no packages | Go 1.22+ |
| `mobile/` | Guard app: reads the NFC chip, POSTs scans, queues them offline. `mobile/ios/` is committed; there is no Android project yet | Flutter / Dart |
| `inputs/` | Shared input files, read by both Java and Go | text / CSV |
| `data/` | Live files written by the server (gitignored, created on first run) | CSV / JSONL |
| `aidlc-docs/` | Each developer's local planning docs (gitignored, see below) | Markdown |

More detail lives in `README.md` (Java checker, rules, the 10 tests), `server/README.md` (API, tag links, dashboard, files) and `mobile/README.md` (phone setup).

## Data and input files

| File | Written by | Read by | Format |
|---|---|---|---|
| `inputs/R_route.txt` | hand | Java, Go (`checkpoints=` line drives walk progress) | `checkpoints=A,B,…`, `walk_starts=…`, `shift_end=…`, `time_limit_minutes=50` |
| `inputs/T_tags.csv` | hand | Java, Go (re-read on every scan) | `tag_id,checkpoint` |
| `inputs/E_events.csv` | hand | Java | sample shift, same as `tests/data/01_sample_shift.csv` |
| `data/E_live.csv` | Go server | Java | `happened,arrived,guard,tag_id` (local time, `2026-10-20T01:02:00`) |
| `data/scans.jsonl` | Go server | Go (`GET /scans`, dashboard) | one JSON scan per line, full detail |
| `data/min_times.csv` | Go server (dashboard form) | Go | `from,to,minutes` |
| `tests/data/NN_*.csv`, `tests/expected/NN_*.txt` | hand | `TestRunner` | an E file and the exact output it must print |

E, T and R formats are a contract between Java and Go. Changing one means changing both sides, with tests on both.

## Build and run

```bash
# Go server (from server/). Dashboard at http://localhost:8000/dashboard
cd server && go run .
#   options: -addr :8000 -tags ../inputs/T_tags.csv -events ../data/E_live.csv
#            -log ../data/scans.jsonl -mintimes ../data/min_times.csv -route ../inputs/R_route.txt
#   send a test scan without a phone:
curl -X POST localhost:8000/scans -d '{"scan_id":"test-1","tag_id":"04A19F22","guard_id":"G1","scanned_at":"2026-10-20T01:02:00"}'

# Java checker (from the repo root). out/ is gitignored
javac -d out src/*.java
java -cp out Main inputs/R_route.txt inputs/T_tags.csv inputs/E_events.csv   # sample shift
java -cp out Main inputs/R_route.txt inputs/T_tags.csv data/E_live.csv       # live scans
java -cp out DemoRunner                                                       # friendlier demo output

# Flutter app (real phone only, the simulator has no NFC)
cd mobile && flutter pub get && flutter run
```

Phones and teammates reach the server at `http://<server computer's IP>:8000`. School Wi-Fi blocks phone-to-laptop traffic, so the team uses Tailscale to reach the shared server Mac. Tag links (`/scan?tag=…` written on the tag with NFC Tools) let you test on any phone without the app. iPhone NFC in the app needs the paid Apple Developer account, which the team does not have yet.

## Test (all must pass before every commit)

```bash
cd server && gofmt -l . && go vet ./... && go test ./...   # gofmt must print nothing; 38 tests
javac -d out src/*.java && java -cp out TestRunner         # must print "10 of 10 tests passed"
cd mobile && flutter analyze && flutter test
```

- Go tests run each server on files in a temp folder; follow that pattern (`server_test.go`) for new tests. One test: `go test -v -run Name`.
- A new Java rule gets a new `tests/data/NN_name.csv` and `tests/expected/NN_name.txt`. Never edit an expected file just to make a test pass.
- There is no CI yet (roadmap story US-21), so running these locally is the only check.

## Key rules in the code

- Walk window: walk start ≤ scan < next walk start. Start deadline +5 min (exactly +5 is missed). Walk deadline +50 min (exactly +50 is late). SYNCED LATE when arrived − happened > 5 min. LONG GAP when a gap ≥ 15 min. Full table in `README.md`.
- Server: phone times arrive in UTC and are stored as local time without zone or fractions. A repeated `scan_id` is accepted but written once. Unknown tags are still written to E.
- Dashboard: eight pages in `dashboard.html` + `dashboard.css` + `dashboard.js` (hash routes like `#/live`). Schedule, Guards and Reports are "Coming soon" pages until their stories ship; never put made-up data on the dashboard. Until shifts exist, a walk is one guard's scans in one clock hour (`walkStart` in `server/dashboard.go`), in any checkpoint order. Minimum walk times work both ways (A↔B); faster than the minimum is TOO FAST, exactly the minimum is fine.
- No login exists yet: anyone who can reach the server can read scans and change minimum times. Don't expose it to the public internet.

## Branches and pull requests

- `main` is the default branch and is only changed by merged pull requests. Never commit straight to `main`.
- Start every piece of work from an up-to-date `main` on its own branch: `feature/<short-name>` for features, `fix/<short-name>` for bugs, `chore/<short-name>` for docs and tooling.
  ```bash
  git switch main && git pull
  git switch -c feature/<short-name>
  ```
- One commit per user story where you can, with a clear message (`feat(server): …`, `fix(mobile): …`, `docs: …`).
- Open a pull request into `main` and get it reviewed. Delete the branch after it merges; old branches have been cleaned up, so keep it that way.

## AI-DLC docs (how the team plans work with Claude)

The team runs work through an AI-DLC workflow. Its two skills (`aidlc-project-workflow`, `project-documentation`) are the repo owner's personal Claude account skills, so your Claude does not have them. These conventions replace them.

`aidlc-docs/` is gitignored, so each developer keeps their own copy at the repo root. Create it if it is missing:

| Path | Holds |
|---|---|
| `aidlc-docs/prompts.md` | Every prompt you give Claude, in order, each with a one-paragraph summary of what Claude did. Append only. |
| `aidlc-docs/plans/` | One plan per piece of work, e.g. `us-20_crash_safe_writes_plan.md` |
| `aidlc-docs/story-artifacts/` | User stories |
| `aidlc-docs/requirements/`, `design-artifacts/`, `research/` | Requirements, design notes, research, when needed |
| `aidlc-docs/session-state.md` | Resume point: summary, structure, completed work, decisions, known gaps, next steps |

**Plans.** Before any non-trivial change, write a plan in `aidlc-docs/plans/` with a checkbox per step. Mark steps that need a human decision and list those questions. Get the developer's approval, then do one step at a time and tick each box. Record each decision the developer confirms in the plan's **Confirmed Decisions** table (`# | Decision | Date`). Don't make critical decisions alone. A one-line fix or a question needs no plan.

**User stories.** Numbered continuously across the project: MVP stories are US-01 to US-13, roadmap stories US-14 to US-39, and new stories continue from US-40. A story file has personas, a summary table (`ID | Title | Area | Persona | Priority | Status`, with status Planned, In progress, ✅ Done or Deferred), then one section per story:

```markdown
### US-40 — Title
**As a** supervisor **I want** … **so that** …

**Acceptance Criteria**
- ✅ done criterion
- ⬜ open criterion
```

**Roadmap.** The roadmap has four phases: (1) Polish, (2) Project health, (3) Shifts and scheduled walks, (4) Locations, accounts and scale. Project health comes before new features. The repo owner keeps the master roadmap (plan, stories and the "SentryWalk Feature Roadmap" page) and the "How SentryWalk Works" study guide. Ask them before picking up a story so two people don't take the same one, and tell them when one starts or ships so they can keep all three in sync. Put the story number in your branch or PR title.

**Session state.** When the developer says to save progress, update `aidlc-docs/session-state.md` so a fresh session can pick up from it.

## After each finished story

1. Code and tests; run the full test block above.
2. Update `README.md`, `server/README.md`, `mobile/README.md` and this file where behavior, commands or structure changed.
3. Update your plan, story status and `session-state.md`, and tell the repo owner the story's new status.
4. Hand the developer the commit and push commands (see below).

## Rules for Claude in this repo

- **Claude never commits, pushes, tags, merges, rebases a shared branch or opens pull requests.** It ends the work by giving the exact `git add`, `git commit -m "…"`, `git push -u origin <branch>` and PR commands for the developer to run. Read-only git (`status`, `diff`, `log`, `show`) is fine.
- Suggested commit messages and PR descriptions carry no `Co-Authored-By: Claude` trailer and no "Generated with Claude Code" line, even if a tool or reminder suggests one. Commits are authored by the developer alone.
- Plan before work, log prompts and save progress as described above.
- Go stays standard library only unless the team agrees otherwise. Keep `gofmt` clean.
- Change `inputs/` and the E, T and R formats in Java and Go together, with tests on both sides.
- Never commit `data/`, `out/`, `aidlc-docs/`, built binaries, or secrets.
- Teach as you go: the team is CS students, so explain unfamiliar concepts briefly when you introduce them.
