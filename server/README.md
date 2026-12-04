# SentryWalk server (Go)

Receives scans from the phone app and writes them to `data/E_live.csv`, the events file E the Java checker reads.
Uses only the Go standard library, so there's nothing to install except Go 1.22 or later (`brew install go`, or https://go.dev/dl).

## Run

```
cd server
go run .
```

It listens on port 8000 on every network interface, so phones on the same Wi-Fi can reach it at `http://<your computer's IP>:8000`.
On a Mac, `ipconfig getifaddr en0` prints that IP. Allow incoming connections if macOS asks.

Options (the defaults assume you're in `server/`):

```
go run . -addr :8000 -tags ../inputs/T_tags.csv -events ../data/E_live.csv -log ../data/scans.jsonl
```

To build a single program file instead: `go build -o sentrywalk-server .`, then run `./sentrywalk-server`.

## Test

```
go test ./...          # all tests
go test -v -run Dup    # only tests whose name contains "Dup", with details
go vet ./...           # common mistakes
gofmt -l .             # lists files that need formatting (empty = fine)
```

Try it without a phone:

```
curl -X POST localhost:8000/scans \
  -d '{"scan_id":"test-1","tag_id":"04A19F22","guard_id":"G1","scanned_at":"2026-10-20T01:02:00"}'
```

## API

| Endpoint | What it does |
|---|---|
| `POST /scans` | Saves one scan. Body: `scan_id`, `tag_id`, `guard_id`, `scanned_at` (required), `ndef_url`, `tag_type` (optional). Returns `{"status":"saved"/"duplicate","checkpoint":"A","known_tag":true}`. |
| `GET /scans?limit=50` | Most recent scans first, from `data/scans.jsonl` |
| `GET /health` | `{"ok":true}` |
| `GET /scan?tag=04A19F22` | The link written on a tag. Saves a scan for the guard in this browser's cookie, then shows the result page. No guard set yet → sends the browser to `/guard` first. |
| `GET /guard`, `POST /guard` | Page where a guard sets their ID once per phone (kept in a cookie for a year) |
| `GET /scan/ok` | Result page after a tap. Shows the scan, saves nothing. |
| `GET /dashboard` | Admin dashboard for supervisors (`/` redirects here) |
| `GET /dashboard/app.css`, `GET /dashboard/app.js` | The dashboard's styles and script |
| `GET /dashboard/data` | Everything the dashboard shows: recent scans (latest 200), walks by hour, minimum times, checkpoints, the route, every tag with its last scan, the total scan count and the server's time |
| `POST /dashboard/min-times` | Sets a minimum walk time. Body: `{"from":"A","to":"B","minutes":5}`. `minutes: 0` removes it. |

## Tag links (test without the app)

Write a URL record to each tag (e.g. with the NFC Tools app: Write → Add a record → URL):

```
http://<your computer's IP>:8000/scan?tag=04A19F22
```

Use a tag ID from `inputs/T_tags.csv`, so the scan gets a checkpoint. Tapping the tag with an unlocked Android phone opens the link in the browser; an iPhone XS or newer shows a banner to tap instead. The first tap on a phone asks for the guard ID, then records the scan.

The result page also shows the guard's progress on the current walk (one guard's scans inside one clock hour, the same as the dashboard): how many of the route's checkpoints are done, which are left, and "Round complete!" when none are. Tapping a checkpoint already scanned on this walk shows **Already scanned** (the scan is still saved). The checkpoint list comes from the `checkpoints=` line of `inputs/R_route.txt` (`-route` to change); with no route file the page shows no progress.

Link scans go to the same `E_live.csv` and `scans.jsonl` as app scans (`tag_type` is `ndef-link`). `happened` and `arrived` are both the server's time, because the browser sends the scan right away. Differences from the app: no offline queue, and anyone who knows a link can type it in (NTAG 424 DNA signed links fix that later).

Bad input gets a 400 (not JSON) or 422 (missing or invalid field) with `{"error": "..."}`.

## Dashboard

Open `http://localhost:8000/dashboard` on the server computer (or the Tailscale address from another device). It follows the "SentryWalk UI Direction" design: a dark sidebar with eight pages, picked by the part of the address after `#` (`/dashboard#/live`). It refreshes every 5 seconds and only ever shows real data from the server.

**Pages with real data**

- **Home** (`#/home`): the walk happening now (this clock hour) with a ring of checkpoints scanned out of all the guards' route checkpoints, one chip per guard, the three newest flags, the latest scans, and when the next walk starts.
- **Live walks** (`#/live`): tabs for the hours with walks in the last 12 hours. One row per guard with a node for every route checkpoint: blue = scanned (with the time), amber ring = next in route order, dashed = still to scan, red dashed = missed once the hour is over, orange square = flagged. The status says Complete, On route, Too fast or Incomplete. "Earlier walks" sums up the other hours; click one to open it.
- **Scans** (`#/scans`): a scans-per-hour chart for the last 12 hours (flagged scans in orange), and a table with search, guard / checkpoint / result / date filters, Load more and Export CSV (made in the browser from the filtered rows). Results: ON ROUTE, WALK COMPLETE, ALREADY SCANNED, TOO FAST, SYNCED LATE, OFF ROUTE, UNKNOWN TAG.
- **Review** (`#/review`): every flag, newest first, with the walk it belongs to: **TOO FAST**, **SYNCED LATE** (one flag per walk when scans reached the server more than 5 minutes late), **UNKNOWN TAG**, **OFF ROUTE** (a tag whose checkpoint is not on the route) and **INCOMPLETE** (the hour ended with route checkpoints not scanned). The sidebar badge counts the last 24 hours.
- **Routes + checkpoints** (`#/routes`): the route from `inputs/R_route.txt` with the minimum time between each pair of stops (click one to change it), the minimum walk times form and table, and every tag from `inputs/T_tags.csv` with its tag link (Copy button) and last scan.

**Coming soon pages.** Schedule (US-23/24/27), Guards (US-33/34/35) and Reports (US-39) keep their place in the sidebar and show a card saying what the page will do and which stories bring it, over a grey outline of the design. Smaller "Coming soon" parts: the location switcher (US-29), Tonight's shifts on Home, and incident reports on Review. No page shows made-up data.

**Walks and rules.** Until guards have scheduled shifts, a walk is one guard's scans inside one clock hour; `walkStart` in `dashboard.go` is the one place to change when schedules arrive. Checkpoints can be scanned in any order. A supervisor sets the fewest minutes it should take to walk between two checkpoints, in both directions (A↔B); inside one walk, scanning one and then the other sooner than that flags the scan and the walk **TOO FAST**. Exactly the minimum is fine. Rules are saved in `data/min_times.csv` (`-mintimes` to change).

**Files.** The page is `dashboard.html`, `dashboard.css` and `dashboard.js`, all built into the program with `go:embed`, so the server is still one program to copy. Fonts (Inter, Space Grotesk, JetBrains Mono) load from Google Fonts; without internet the page uses system fonts.

The dashboard has no login yet, so anyone who can reach the server can open it and change minimum times.

## Files

| File | What it does |
|---|---|
| `main.go` | Reads the command-line options and starts the server |
| `server.go` | Endpoints, input checks, writing E and the scan log, reading T |
| `server_test.go` | Tests (each test runs a server on files in a temp folder) |
| `tap.go` | Tag links: `/scan`, `/guard`, and the result page |
| `tap_test.go` | Tests for the tag links |
| `dashboard.go` | Dashboard endpoints, walks, TOO FAST and SYNCED LATE checks, tag list, minimum times file |
| `dashboard.html`, `dashboard.css`, `dashboard.js` | The dashboard page: layout, styles, and the script that draws each page (built into the program with `go:embed`) |
| `dashboard_test.go` | Tests for the dashboard and TOO FAST |
| `progress.go` | Reads the route and works out a guard's remaining checkpoints for the tag-link page |
| `progress_test.go` | Tests for remaining checkpoints and Already scanned |

## Rules it follows

- **Times:** the phone sends UTC. The server converts it to this computer's local time and drops the zone and fractions of a second (`2026-10-20T01:02:00`), because that's what `LocalDateTime.parse` reads.
- **`arrived`:** the time the server received the scan, so scans the phone queued offline are flagged SYNCED LATE by the Java checker.
- **Unknown tags:** still written to E, so the Java checker prints `warning: line N` for them, the same as the simulation.
- **Duplicates:** the phone may resend a queued scan. A repeated `scan_id` is accepted but not written twice, even after a restart.
- **Tag list:** `inputs/T_tags.csv` is re-read on every scan, so new tags work without a restart.
