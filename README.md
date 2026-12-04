<a id="readme-top"></a>

<!-- PROJECT SHIELDS -->
[![Contributors][contributors-shield]][contributors-url]
[![Forks][forks-shield]][forks-url]
[![Stargazers][stars-shield]][stars-url]
[![Issues][issues-shield]][issues-url]
[![License][license-shield]][license-url]

<br />
<div align="center">

  <h1 align="center">🛡️ SentryWalk</h1>

  <p align="center">
    <strong>Proof that security guards really walked their patrols.</strong>
    <br />
    <br />
    <a href="#how-to-run-it-step-by-step"><strong>Run it in 5 minutes »</strong></a>
    ·
    <a href="server/README.md"><strong>Server &amp; dashboard docs »</strong></a>
    <br />
    <br />
    <a href="https://github.com/whitegunrose/SentryWalk/issues/new?labels=bug">Report Bug</a>
    ·
    <a href="https://github.com/whitegunrose/SentryWalk/issues/new?labels=enhancement">Request Feature</a>
  </p>
</div>

Guards tap NFC stickers at each checkpoint with a phone. Supervisors watch every walk live on a web dashboard that flags walks that are missed, late, incomplete, or too fast to be real.

**Built for:** security companies and their patrol supervisors<br />
**Team:** Brandon Mercado · Kevin Sorensen · Sean Lee · Jonathan Choi · Ryan Sarmiento

---

## 🎬 Demo video

<!--
  ============================================================
  TODO (before Thursday): REPLACE THIS PLACEHOLDER WITH THE DEMO VIDEO
  ------------------------------------------------------------
  Option A (YouTube, unlisted): replace VIDEO_ID twice below.
  Option B (GitHub-hosted): edit README.md on github.com, drag the .mp4
  into the editor, and put the link GitHub creates in place of this block.
  Aim for 2-3 minutes: tap a tag -> scan appears on the dashboard ->
  a TOO FAST flag -> the Java checker's verdicts.
  ============================================================
-->

> **📹 Video coming soon:** a 2–3 minute walkthrough of a guard tapping checkpoints and the supervisor dashboard updating live.
>
> `[![Watch the SentryWalk demo](https://img.youtube.com/vi/VIDEO_ID/maxresdefault.jpg)](https://www.youtube.com/watch?v=VIDEO_ID)`

Until the video is up, here is the supervisor dashboard showing a live patrol (sample scans):

![SentryWalk dashboard: Home page with the current walk, flags to review and the latest scans](docs/images/dashboard-home.png)

---

## Table of Contents

1. [About The Project](#about-the-project)
   - [How the parts fit](#how-the-parts-fit)
   - [Built With](#built-with)
2. [Project Status: Promised vs. Delivered](#project-status-promised-vs-delivered)
3. [Getting Started](#getting-started)
   - [Prerequisites](#prerequisites)
   - [How to run it, step by step](#how-to-run-it-step-by-step)
4. [Usage](#usage)
   - [Admin dashboard](#admin-dashboard)
   - [Live scans (phone → server → Java checker)](#live-scans-phone--server--java-checker)
   - [Java checker](#java-checker)
5. [What's Left for COMP 491](#whats-left-for-comp-491)
6. [Contributing](#contributing)
7. [Security](#security)
8. [License](#license)
9. [Contact](#contact)
10. [Acknowledgments](#acknowledgments)

---

## About The Project

Security companies send guards on hourly patrols ("walks") around a site, and a client pays for every one. On paper, a supervisor can't tell whether a guard really walked the route, skipped it, or rushed through. SentryWalk puts an NFC sticker at each checkpoint. The guard taps it with a phone, the scan goes to a server, and the supervisor sees each walk fill in on a live dashboard.

**Why SentryWalk?**

- 📱 **Any phone works.** A guard taps a sticker and the phone's browser records the scan (tag links). No app install or paid account needed; a Flutter app with an offline queue is on the way.
- 👀 **Live view for supervisors.** Every walk, guard and checkpoint, refreshed every 5 seconds.
- 🚩 **Catches fake patrols.** Flags walks that are **missed**, **late**, **incomplete**, **TOO FAST** (tapped faster than anyone could walk), have a **LONG GAP**, or were **SYNCED LATE**.
- 🧪 **Tested rules.** A Java checker judges whole shifts against 10 golden-file tests, and the Go server has 38 tests.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

### How the parts fit

```
[NFC tag] --tap--> [Flutter app]  --POST /scans------------->  [Go server :8000] --> data/E_live.csv --> [Java checker]
[NFC tag] --tap--> [phone browser] --GET /scan?tag=… (tag link)-->       |                                  (walk verdicts)
                                                                        +--> /dashboard (supervisors)
```

| Part | Folder | What it does |
|---|---|---|
| **Scan server** | `server/` | Saves each scan, serves tag links and the admin dashboard. Go standard library only. |
| **Admin dashboard** | `server/dashboard.*` | The supervisors' web page: Home, Live walks, Scans, Review, Routes. |
| **Java checker** | `src/`, `tests/`, `inputs/` | Reads a whole shift and prints one verdict per walk (Sprint 1). |
| **Guard app** | `mobile/` | Flutter app: reads the NFC chip, POSTs scans, queues them offline. |

### Built With

[![Go][Go-badge]][Go-url]
[![Java][Java-badge]][Java-url]
[![Flutter][Flutter-badge]][Flutter-url]
[![Dart][Dart-badge]][Dart-url]
[![HTML/CSS/JS][Web-badge]][Web-url]

> The server is 100% Go standard library (no packages). The dashboard is plain HTML, CSS and JavaScript built into the Go program with `go:embed`. The Java checker uses only the JDK.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Project Status: Promised vs. Delivered

<!-- TODO: check this table against the COMP 490 proposal before Thursday. -->

| Promised in the project plan | Status | What exists today |
|---|---|---|
| Check a guard's shift against the route (Sprint 1, due Oct 29) | ✅ Delivered | Java checker: complete / incomplete / missed / late, LONG GAP, SYNCED LATE. `TestRunner` prints **10 of 10 tests passed**. |
| Guards scan NFC checkpoints with a phone | ✅ Delivered (tag links) · 🟡 App in progress | Tag links work on any phone today. The Flutter app reads tags and queues scans offline, but iPhone NFC needs the paid Apple Developer account and there's no Android build yet (US-05, US-14, US-17). |
| A server that receives and stores scans | ✅ Delivered | Go server: `POST /scans`, tag links, duplicate-proof, writes the same E file the Java checker reads. |
| Desktop admin dashboard for supervisors | ✅ Delivered | Redesigned in US-40 (PR #15): Home, Live walks, Scans (search, filters, CSV export), Review (flags) and Routes, all on real data. |
| Route tracking with timers; missed and late walks | ✅ Delivered | Walk progress after every tap, minimum walk times between checkpoints, TOO FAST and INCOMPLETE flags on the dashboard. |
| Guard schedules and shift check-in | ⬜ Not yet | "Coming soon" page on the dashboard. A walk is one guard's scans in one clock hour until shifts exist (US-23, US-24). |
| Guard accounts, logins and roles | ⬜ Not yet | Guards type an ID once per phone; the dashboard has no login (US-34, US-35). |
| Database | ⬜ Not yet | Scans are saved to CSV and JSON-lines files (US-33). |
| Reports for clients | ⬜ Not yet | "Coming soon" page (US-39). |

**User stories:** 13 MVP stories (US-01 – US-13): 12 done, 1 in progress. Plus US-40 (dashboard redesign) shipped on 2026-12-03. Roadmap stories US-14 – US-39 are planned for COMP 491.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Getting Started

### Prerequisites

You only need **Java** and **Go** to run the checker, the server and the dashboard. Flutter is only for the phone app.

- **Java JDK 25** (for the checker)

  Download the JDK 25 LTS installer for your computer (Windows x64 unless the team has agreed on a different version; macOS: `brew install openjdk@25`). Run the installer. If the installer offers the options, enable adding Java to PATH and setting JAVA_HOME. Restart your terminal or VS Code.

  ```sh
  java -version    # should print 25
  javac -version   # should print 25
  ```

- **Go 1.22+** (for the server and dashboard; nothing else to install) — [Install Go](https://go.dev/dl/) or `brew install go`

  ```sh
  go version
  ```

- *(Optional)* **Flutter** and a real phone, for the guard app (the simulator has no NFC). See [`mobile/README.md`](mobile/README.md).
- *(Optional)* NFC stickers (we use NTAG215) and the **NFC Tools** phone app, to write tag links.

### How to run it, step by step

All commands run from the **repo root** unless a step says `cd server`.

1. **Clone the repo**

   ```sh
   git clone https://github.com/whitegunrose/SentryWalk.git
   cd SentryWalk
   ```

2. **Run the Java checker's tests**

   ```sh
   javac -d out src/*.java
   java -cp out TestRunner      # prints "10 of 10 tests passed"
   ```

   `javac -d out` puts the compiled `.class` files in an `out/` folder, which git ignores.

3. **Check the sample shift**

   ```sh
   java -cp out Main inputs/R_route.txt inputs/T_tags.csv inputs/E_events.csv
   java -cp out DemoRunner      # the same shift, with friendlier output
   ```

   You should see one verdict per walk:

   ```
   warning: line 12
   warning: line 17
   warning: line 18
   1:00 walk: complete
   2:00 walk: incomplete (missing E)
   3:00 walk: complete, LONG GAP B-C 15 min, SYNCED LATE
   4:00 walk: missed
   5:00 walk: late
   ```

4. **Start the server** (in a second terminal)

   ```sh
   cd server
   go run .
   ```

   It listens on port 8000 and creates `data/` on the first scan.

5. **Open the dashboard** at <http://localhost:8000/dashboard>

6. **Send a test scan without a phone** (from any terminal)

   ```sh
   curl -X POST localhost:8000/scans -d '{"scan_id":"test-1","tag_id":"04A19F22","guard_id":"G1","scanned_at":"2026-10-20T01:02:00"}'
   ```

   Or open <http://localhost:8000/scan?tag=04B27C10> in a browser: it asks for a guard ID once, then saves the scan and shows the walk's progress. The scan appears on the dashboard within 5 seconds.

7. **Judge the live scans with the Java checker**

   ```sh
   java -cp out Main inputs/R_route.txt inputs/T_tags.csv data/E_live.csv
   ```

8. **(Optional) Scan with a real phone.** Write `http://<server computer's IP>:8000/scan?tag=04A19F22` onto a sticker with NFC Tools (Write → Add a record → URL) and tap it. On a Mac, `ipconfig getifaddr en0` prints the IP. School Wi-Fi blocks phone-to-laptop traffic, so the team uses [Tailscale](https://tailscale.com) to reach the shared server Mac. Details in [`server/README.md`](server/README.md#tag-links-test-without-the-app).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Usage

### Admin dashboard

![Live walks page: one row per guard with a node for every checkpoint](docs/images/dashboard-live-walks.png)

Open `http://localhost:8000/dashboard`. It refreshes every 5 seconds and only shows real data from the server.

| Page | What a supervisor sees |
|---|---|
| **Home** | The walk happening now, a chip per guard, the newest flags, the latest scans |
| **Live walks** | One row per guard with every checkpoint: scanned, next, still to scan, missed, flagged |
| **Scans** | Scans-per-hour chart and a searchable, filterable table with CSV export |
| **Review** | Every flag: TOO FAST, SYNCED LATE, UNKNOWN TAG, OFF ROUTE, INCOMPLETE |
| **Routes + checkpoints** | The route, minimum walk times between checkpoints, every tag with its tag link |
| **Schedule, Guards, Reports** | "Coming soon" pages naming the stories that will build them (no fake data) |

Full details, the API and every option: [`server/README.md`](server/README.md).

### Live scans (phone → server → Java checker)

The server writes real scans as an E file in the exact format the checker reads, so the Java checker runs on live data unchanged:

```
[NFC tag] --tap--> [mobile app] --POST /scans--> [server] --> data/E_live.csv --> java Main
```

| E column | Comes from |
|---|---|
| `happened` | when the phone read the tag (converted to this computer's local time) |
| `arrived` | when the server received it, so scans queued offline on the phone get **SYNCED LATE** |
| `guard` | the Guard ID set in the app |
| `tag_id` | the tag's UID, looked up in `inputs/T_tags.csv` (the server and the Java code share this file) |

Run the server (Go 1.22+, no packages to install):

```sh
cd server
go run .
```

Then check a shift:

```sh
java -cp out Main inputs/R_route.txt inputs/T_tags.csv data/E_live.csv
```

- Phone app setup: see [`mobile/README.md`](mobile/README.md).
- Server details and tests: see [`server/README.md`](server/README.md) (`cd server && go test ./...`)
- Real tags: replace the IDs in `inputs/T_tags.csv` with your tags' IDs (an unregistered tag shows its ID in the app). Real NTAG IDs are 14 hex digits, like `04A1B2C3D4E5F6`.
- Real shifts: `inputs/R_route.txt` has fixed 2026-10-20 times. Make a route file with the date and times of the shift you're actually walking.

### Java checker

Sprint 1: a Java command-line simulation that checks one guard's shift, following **Algorithm 1: Check One Guard's Shift (Version 0)**. It reads three files (route settings R, tag list T, events E) and prints one line per walk.

Sprint 1 goal (due **Oct 29**): `java -cp out TestRunner` prints **10 of 10 tests passed**. ✅ Met: every TODO is filled in and all 10 tests pass.

```sh
javac -d out src/*.java
java -cp out Main inputs/R_route.txt inputs/T_tags.csv inputs/E_events.csv
java -cp out TestRunner
```

#### Output format (agreed)

```
warning: line 12
1:00 walk: complete
2:00 walk: incomplete (missing C, D, E)
3:00 walk: complete, LONG GAP B-C 15 min, SYNCED LATE
4:00 walk: missed
5:00 walk: late
```

- Warnings come first, in line-number order. Line 1 of E is the header, so the first scan is line 2.
- Walk times print as `H:mm` (1:00, not 01:00).
- Missing checkpoints are listed in route order.
- LONG GAP minutes are rounded down (15 min 30 s prints as 15).
- Flags come after the result: LONG GAPs first (in scan order), then SYNCED LATE.

#### The rules in one place

| Rule | Value | Exactly at the line |
|---|---|---|
| Walk window (line 18) | w ≤ happened < next walk start (shift end for the last walk) | a scan at exactly 2:00 belongs to the 2:00 walk |
| Start deadline (line 21) | w + 5 min | first scan at exactly 1:05 → missed |
| Walk deadline (line 25) | w + 50 min | last scan at exactly 3:50 → late |
| SYNCED LATE (line 11) | arrived − happened > 5 min | exactly 5 min → not SYNCED LATE |
| LONG GAP (line 32) | gap ≥ 15 min | exactly 15 min → LONG GAP |

#### The 10 tests

| File | What it tests |
|---|---|
| 01_sample_shift | Everything at once: every result, a repeat, out-of-order line, 3 bad lines |
| 02_complete | A normal walk |
| 03_incomplete | E never scanned |
| 04_late | Last scan exactly at the 50-min deadline |
| 05_long_gap | 15-min gap between B and C |
| 06_late_start | First scan at 1:04:59 (on time) vs. 4:05:00 (missed) |
| 07_synced_late | Arrived 36 min late (flagged) vs. exactly 5 min late (not flagged) |
| 08_duplicates | B and A scanned twice |
| 09_window_boundary | E scanned at exactly 2:00 goes to the 2:00 walk |
| 10_bad_lines | Missing column, bad time, unknown tag, empty line |

#### Classes

| Class | Algorithm lines | Job |
|---|---|---|
| `Main` | 15, 38 | Calls every piece in order |
| `RouteSettings`, `Event`, `WalkResult` | — | Shared data classes |
| `RouteReader` | 1, 3 | Read R into a `RouteSettings` |
| `TagRegistry` | 3 | Read T into a tag ID -> checkpoint map |
| `EventReader` | 4–14 | Read E, print warnings, sort by time happened, mark SYNCED LATE |
| `WalkChecker` | 15–29 | Build S for one walk, remove repeats, find missing, decide the result |
| `FlagChecker` | 30–36 | LONG GAP and SYNCED LATE flags |
| `ReportPrinter` | 37 | Turn one walk into its output line |
| `TestRunner` | — | Run every test file and compare with tests/expected/ |
| `DemoRunner` | — | Print the sample shift in a friendlier, per-walk format |

When you add a rule, add a test file to `tests/data/` and its expected output to `tests/expected/`.

#### Java you'll use

- Times: `LocalDateTime.parse(...)`, `plusMinutes(...)`, `isBefore(...)`, `Duration.between(a, b).toMinutes()`
- "a ≥ b" for times: `!a.isBefore(b)`
- Bad lines: `line.split(",", -1)` and `try { ... } catch (DateTimeParseException e) { ... }`
- Sorting: `events.sort(Comparator.comparing(e -> e.happened))`
- Repeats: a `HashSet<String>` — `seen.add(x)` returns `false` if `x` was already there
- Tag lookup: a `HashMap<String, String>`

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## What's Left for COMP 491

The roadmap has four phases. Project health comes before new features.

**Phase 1: Polish** (finish what's half built)
- [ ] US-14 Read tags with the app on an iPhone (needs the paid Apple Developer account)
- [ ] US-15 Show walk progress in the app
- [ ] US-16 One tag ID for the app and tag links
- [ ] US-17 Android project

**Phase 2: Project health**
- [ ] US-18 One shared walk-progress function
- [ ] US-19 Fill the test gaps
- [ ] US-20 Crash-safe file writes
- [ ] US-21 CI on GitHub Actions (Go, Java and Flutter)
- [ ] US-22 Docs for teammates (CLAUDE.md done; README links remaining)

**Phase 3: Shifts and scheduled walks**
- [ ] US-23 Guard shifts · US-24 Hourly walks from the shift · US-25 Ordered routes
- [ ] US-26 Wrong-checkpoint alert · US-27 Missed walks on the dashboard · US-28 TOO FAST across the whole walk

**Phase 4: Locations, accounts and scale**
- [ ] US-29 – US-32 Locations (per-client sites, minimum times per location, dashboard by location)
- [ ] US-33 Database · US-34 Guard accounts and login · US-35 Roles and a dashboard login
- [ ] US-36 Live route checking · US-37 HTTPS · US-38 Anti-cloning tags (NTAG 424 DNA) · US-39 Reports

**Already shipped:** US-01 – US-04, US-06 – US-13 (MVP) and US-40 (dashboard redesign).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Contributing

Work happens on branches and reaches `main` only through reviewed pull requests.

### Workflow

1. Start from an up-to-date `main` on its own branch (`feature/…`, `fix/…` or `chore/…`)

   ```sh
   git switch main && git pull
   git switch -c feature/<short-name>
   ```

2. Make your changes, then run every check (all must pass before every commit)

   ```sh
   cd server && gofmt -l . && go vet ./... && go test ./...   # gofmt must print nothing
   cd ..
   javac -d out src/*.java && java -cp out TestRunner         # "10 of 10 tests passed"
   cd mobile && flutter analyze && flutter test
   ```

3. Commit (one commit per user story, e.g. `feat(server): …`) and push

   ```sh
   git commit -m "feat(server): US-NN short description"
   git push -u origin feature/<short-name>
   ```

4. Open a Pull Request against `main` with the story number in the title. Delete the branch after it merges.

### Project layout

```
SentryWalk/
  README.md
  CLAUDE.md          guide for teammates' Claude Code sessions
  inputs/
    R_route.txt      R: checkpoints, walk start times, shift end, time limit
    T_tags.csv       T: tag ID -> checkpoint
    E_events.csv     E: a sample shift (same as tests/data/01_sample_shift.csv)
  src/               the Java classes (one per piece of the algorithm)
  tests/
    data/            E files, one per test (01_sample_shift.csv ... 10_bad_lines.csv)
    expected/        the exact output each E file should print
  server/            Go server: receives real scans from phones, writes data/E_live.csv, serves the dashboard
  mobile/            Flutter app: scans NFC tags, sends them to the server (iOS project committed; Android not yet)
  docs/images/       screenshots used in this README
  data/              live scan files written by the server (gitignored)
```

### Things to keep in mind

- **E, T and R formats are a contract** between Java and Go. Changing one means changing both sides, with tests on both.
- **A new Java rule** gets a new `tests/data/NN_name.csv` and `tests/expected/NN_name.txt`. Never edit an expected file just to make a test pass.
- **Go stays standard library only** and `gofmt` clean. New Go tests run each server on files in a temp folder (see `server_test.go`).
- **The dashboard never shows made-up data.** Unbuilt pages stay "Coming soon" until their stories ship.
- **Never commit** `data/`, `out/`, `aidlc-docs/`, built binaries, or secrets.

More detail: [`CLAUDE.md`](CLAUDE.md), [`server/README.md`](server/README.md), [`mobile/README.md`](mobile/README.md).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Security

- The repo holds **no passwords, API keys or tokens**. The server needs none to run.
- **No login exists yet:** anyone who can reach the server can read scans and change minimum times. Run it on your own network or over Tailscale, never on the public internet. Logins and HTTPS are planned (US-34, US-35, US-37).

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## License

Distributed under the MIT License. See [`LICENSE`](LICENSE) for more information.

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Contact

**whitegunrose** — [@whitegunrose](https://github.com/whitegunrose)

<!-- TODO: add teammates' names and GitHub handles here. -->

Project Link: [https://github.com/whitegunrose/SentryWalk](https://github.com/whitegunrose/SentryWalk)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

## Acknowledgments

Resources and tools that made SentryWalk possible:

- [Go standard library](https://pkg.go.dev/std) — `net/http`, `encoding/json`, `embed`
- [Flutter](https://flutter.dev) and [flutter_nfc_kit](https://pub.dev/packages/flutter_nfc_kit) — reading NFC tags on the phone
- [NFC Tools](https://www.wakdev.com/en/) — writing tag links onto NTAG215 stickers
- [Tailscale](https://tailscale.com) — reaching the shared server Mac from phones and teammates' laptops
- [Shields.io](https://shields.io) — Badge generation
- [Choose an Open Source License](https://choosealicense.com)

<p align="right">(<a href="#readme-top">back to top</a>)</p>

---

<!-- MARKDOWN LINKS & BADGES -->
[contributors-shield]: https://img.shields.io/github/contributors/whitegunrose/SentryWalk.svg?style=for-the-badge
[contributors-url]: https://github.com/whitegunrose/SentryWalk/graphs/contributors
[forks-shield]: https://img.shields.io/github/forks/whitegunrose/SentryWalk.svg?style=for-the-badge
[forks-url]: https://github.com/whitegunrose/SentryWalk/network/members
[stars-shield]: https://img.shields.io/github/stars/whitegunrose/SentryWalk.svg?style=for-the-badge
[stars-url]: https://github.com/whitegunrose/SentryWalk/stargazers
[issues-shield]: https://img.shields.io/github/issues/whitegunrose/SentryWalk.svg?style=for-the-badge
[issues-url]: https://github.com/whitegunrose/SentryWalk/issues
[license-shield]: https://img.shields.io/github/license/whitegunrose/SentryWalk.svg?style=for-the-badge
[license-url]: https://github.com/whitegunrose/SentryWalk/blob/main/LICENSE
[Go-badge]: https://img.shields.io/badge/Go-00ADD8?style=for-the-badge&logo=go&logoColor=white
[Go-url]: https://go.dev/
[Java-badge]: https://img.shields.io/badge/Java-ED8B00?style=for-the-badge&logo=openjdk&logoColor=white
[Java-url]: https://openjdk.org/
[Flutter-badge]: https://img.shields.io/badge/Flutter-02569B?style=for-the-badge&logo=flutter&logoColor=white
[Flutter-url]: https://flutter.dev/
[Dart-badge]: https://img.shields.io/badge/Dart-0175C2?style=for-the-badge&logo=dart&logoColor=white
[Dart-url]: https://dart.dev/
[Web-badge]: https://img.shields.io/badge/HTML%2FCSS%2FJS-E34F26?style=for-the-badge&logo=html5&logoColor=white
[Web-url]: https://developer.mozilla.org/
