// SentryWalk dashboard: one page with a sidebar and eight views, picked by
// the part of the address after # (#/home, #/live, ...). This is called a
// "hash route": changing it never reloads the page, so the browser keeps the
// data it already has and only redraws the main area.
//
// Every 5 seconds the page asks GET /dashboard/data for everything it shows
// and redraws the open view. Only real data from the server is shown; views
// that need features the server does not have yet (shifts, guard accounts,
// reports) show a "Coming soon" card over a grey outline of the design.
//
// All text from the server goes in with textContent (through el), never
// innerHTML, because guard IDs are typed in by guards.

'use strict';

// ---------- Small helpers ----------

// el('div', {class: 'x'}, 'text', childNode) builds an element.
function el(tag, attrs, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

// svg builds an inline SVG icon or shape (SVG elements need their own namespace).
function svg(tag, attrs, ...children) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs || {})) e.setAttribute(k, v);
  for (const c of children) e.append(c);
  return e;
}
function icon(path, size) {
  return svg('svg', { width: size || 18, height: size || 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'aria-hidden': 'true' },
    svg('path', { d: path }));
}

// The server sends local times without a zone, e.g. 2026-11-10T16:19:43.
function parseLocal(s) {
  const [d, t] = s.split('T');
  const [y, mo, day] = d.split('-').map(Number);
  const [h, mi, sec] = (t || '0:0').split(':').map(Number);
  return new Date(y, mo - 1, day, h, mi, sec || 0);
}
const pad = n => String(n).padStart(2, '0');
// 22:24 and 22:24:41, the clock style the design uses for scan times.
const clock = d => pad(d.getHours()) + ':' + pad(d.getMinutes());
const clockSec = d => clock(d) + ':' + pad(d.getSeconds());
// 10 PM, 10:00 PM: the style used for walk names.
function hour12(d, withMinutes) {
  const h = d.getHours() % 12 || 12;
  const ap = d.getHours() < 12 ? 'AM' : 'PM';
  return withMinutes ? h + ':' + pad(d.getMinutes()) + ' ' + ap : h + ' ' + ap;
}
const sameDay = (a, b) => a.toDateString() === b.toDateString();
const shortDate = d => d.toLocaleDateString([], { month: 'short', day: 'numeric' });
const longDate = d => d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
const HOUR = 3600 * 1000;

// The time of a scan as the tables show it: 22:24:41, plus the date when it
// was not today.
function scanTime(d, now) {
  return sameDay(d, now) ? clockSec(d) : shortDate(d) + ' ' + clockSec(d);
}
function walkName(start, now) {
  const d = parseLocal(start);
  return (sameDay(d, now) ? '' : shortDate(d) + ', ') + hour12(d, true) + ' walk';
}
function minutesLeft(start, now) {
  return Math.max(0, Math.ceil((parseLocal(start).getTime() + HOUR - now.getTime()) / 60000));
}
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

// ---------- Working out walks, flags and results from the data ----------

// derive turns the raw JSON into what the views need. It runs once per refresh.
function derive(d) {
  const now = parseLocal(d.now);
  const route = d.route || [];
  const curStart = d.now.slice(0, 13) + ':00:00'; // top of the server's current hour
  const hours = d.walk_hours || [];
  const ended = start => parseLocal(start).getTime() + HOUR <= now.getTime();

  // Flags: everything a supervisor should look at.
  const flags = [];
  for (const h of hours) {
    for (const w of h.walks) {
      const who = w.guard;
      const base = { guard: who, walk: w, walkStart: w.start };
      for (const s of w.scans) {
        const at = parseLocal(s.happened);
        if (s.too_fast) {
          const text = w.flags.find(f => f.includes('-' + s.checkpoint + ' ') || f.startsWith('TOO FAST ' + s.checkpoint + '-')) || 'TOO FAST';
          flags.push({ ...base, kind: 'TOO FAST', at, scan: s, title: who + ' reached ' + s.checkpoint + ' too fast',
            explain: text.replace(/^TOO FAST /, 'Walked ').replace(/\(min (\d+) min\)/, '(the minimum is $1 min)') + '.' });
        }
        if (!s.checkpoint) {
          flags.push({ ...base, kind: 'UNKNOWN TAG', at, scan: s, title: who + ' scanned an unknown tag',
            explain: 'Tag ' + s.tag_id + ' is not in inputs/T_tags.csv. Add it there if it is a real checkpoint.' });
        } else if (s.progress && s.progress.off_route) {
          flags.push({ ...base, kind: 'OFF ROUTE', at, scan: s, title: who + ' scanned ' + s.checkpoint + ', which is not on the route',
            explain: 'Checkpoint ' + s.checkpoint + ' has a tag but is not on the checkpoints= line of inputs/R_route.txt.' });
        }
      }
      // Late scans come in bunches (the phone was offline, then sent its
      // queue), so a walk gets one SYNCED LATE flag, not one per scan.
      const late = w.scans.filter(s => s.synced_late);
      if (late.length) {
        const one = late.length === 1 ? late[0] : null;
        const name = s => s.checkpoint || s.tag_id;
        flags.push({ ...base, kind: 'SYNCED LATE', at: parseLocal(late[late.length - 1].happened), scan: one,
          title: one ? who + "'s scan of " + name(one) + ' arrived late' : late.length + ' of ' + who + "'s scans arrived late",
          explain: late.map(s => name(s) + ' scanned ' + clockSec(parseLocal(s.happened)) + ', received ' + clockSec(parseLocal(s.arrived))).join('; ') +
            '. More than 5 minutes passed between the scan and the server getting it, so the phone was probably offline and sent it later.' });
      }
      if (route.length && ended(w.start)) {
        const missing = w.progress ? w.progress.remaining : route;
        if (missing.length) {
          const last = w.scans.length ? parseLocal(w.scans[w.scans.length - 1].happened) : parseLocal(w.start);
          flags.push({ ...base, kind: 'INCOMPLETE', at: last, title: who + ' missed ' + missing.join(', '),
            explain: 'The hour ended with ' + plural(missing.length, 'checkpoint') + ' not scanned: ' + missing.join(', ') + '.' });
        }
      }
    }
  }
  flags.sort((a, b) => b.at - a.at);
  flags.forEach((f, i) => { f.id = f.kind + '|' + f.walkStart + '|' + f.guard + '|' + (f.scan ? f.scan.scan_id : '') + '|' + i; });
  const recentFlags = flags.filter(f => now - f.at < 24 * HOUR);

  const current = hours.find(h => h.start === curStart) || { start: curStart, walks: [] };
  return { d, now, route, curStart, hours, current, flags, recentFlags, ended };
}

// The result badge for one scan in the Scans table.
function scanResult(s) {
  if (!s.checkpoint) return ['UNKNOWN TAG', 'bad'];
  if (s.too_fast) return ['TOO FAST', 'bad'];
  if (s.synced_late) return ['SYNCED LATE', 'bad'];
  const p = s.progress;
  if (!p) return ['SAVED', ''];
  if (p.off_route) return ['OFF ROUTE', 'bad'];
  if (p.repeat) return ['ALREADY SCANNED', ''];
  if (p.complete) return ['WALK COMPLETE', 'good'];
  return ['ON ROUTE', ''];
}
const RESULTS = ['ON ROUTE', 'WALK COMPLETE', 'ALREADY SCANNED', 'TOO FAST', 'SYNCED LATE', 'OFF ROUTE', 'UNKNOWN TAG', 'SAVED'];
const isFlagged = s => scanResult(s)[1] === 'bad';
const source = s => (s.tag_type === 'ndef-link' ? 'Tag link' : 'App');

// Status of one guard's walk: what the right-hand column of Live walks says.
function walkStatus(w, x) {
  const p = w.progress;
  const live = w.start === x.curStart;
  const fast = w.too_fast;
  const unknown = w.scans.filter(s => !s.checkpoint).length;
  const extra = unknown ? ' · ' + plural(unknown, 'unknown tag') : '';
  if (!x.route.length || !p) {
    return { label: plural(w.scans.length, 'scan'), color: 'var(--text)', detail: 'No route file, so no progress' + extra, short: plural(w.scans.length, 'scan'), dot: '#E8EAED' };
  }
  const first = parseLocal(w.scans[0].happened), last = parseLocal(w.scans[w.scans.length - 1].happened);
  const mins = Math.round((last - first) / 60000);
  if (fast) {
    const f = w.flags[0] || 'TOO FAST';
    return { label: 'Too fast', color: 'var(--flag-text)', detail: f.replace(/^TOO FAST /, '') + extra, short: 'too fast', dot: '#FB8C4B' };
  }
  if (p.complete) {
    const n = x.flags.filter(f => f.walk === w).length;
    return { label: 'Complete', color: 'var(--link)', detail: mins + ' min · ' + (n ? plural(n, 'flag') : 'no flags'), short: 'done', dot: '#3B82F6' };
  }
  if (live) {
    return { label: 'On route', color: 'var(--text)', detail: 'Next ' + p.remaining[0] + ' (any order)' + extra, short: p.done + '/' + p.total, dot: '#E8EAED' };
  }
  return { label: 'Incomplete', color: 'var(--flag-text)', detail: 'Missed ' + p.remaining.join(', ') + extra, short: 'incomplete', dot: '#FB8C4B' };
}

// One node per route checkpoint for a walk: done, flagged, next, left or missed.
function walkNodes(w, x) {
  const route = x.route;
  const live = w.start === x.curStart;
  const firstScan = {}, fastAt = {};
  for (const s of w.scans) {
    if (!s.checkpoint) continue;
    if (!firstScan[s.checkpoint]) firstScan[s.checkpoint] = s;
    if (s.too_fast) fastAt[s.checkpoint] = true;
  }
  const remaining = w.progress ? w.progress.remaining : route;
  return route.map(cp => {
    let st;
    if (fastAt[cp]) st = 'flag';
    else if (firstScan[cp]) st = 'done';
    else if (live && cp === remaining[0]) st = 'next';
    else st = live ? 'left' : 'missed';
    return { cp, st, time: firstScan[cp] ? clock(parseLocal(firstScan[cp].happened)) : '' };
  });
}
function nodeTitle(n) {
  return n.cp + ': ' + ({ done: 'scanned', flag: 'flagged', next: 'next expected', left: 'still to scan', missed: 'missed' })[n.st];
}
function trackEl(nodes) {
  const filled = st => st === 'done' || st === 'flag';
  return el('div', { class: 'track' }, nodes.map((n, i) => el('div', { class: 'step' },
    el('div', { class: 'node-col' },
      el('div', { class: 'node ' + n.st, title: nodeTitle(n) }, n.cp.length > 3 ? n.cp.slice(0, 2) : n.cp),
      el('span', { class: 'node-time' }, n.time)),
    i < nodes.length - 1 ? el('div', { class: 'link-line' + (filled(n.st) && filled(nodes[i + 1].st) ? ' on' : '') }) : null,
  )));
}

// ---------- Sidebar ----------

const ICONS = {
  home: 'M3 11 12 4l9 7v9h-6v-6H9v6H3z',
  live: 'M3 12h4l3-7 4 14 3-7h4',
  scans: 'M4 6h16M4 12h16M4 18h10',
  review: 'M12 3 2 20h20L12 3zM12 10v4M12 17h.01',
  schedule: 'M4 5h16v15H4zM4 10h16M9 3v4M15 3v4',
  routes: 'M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 15V9a4 4 0 0 1 4-4h6M18 9v6a4 4 0 0 1-4 4H8',
  guards: 'M16 20v-1a4 4 0 0 0-8 0v1M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  reports: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
};
const NAV = [
  { label: 'TONIGHT', items: [['home', 'Home'], ['live', 'Live walks'], ['scans', 'Scans'], ['review', 'Review']] },
  { label: 'PLAN + MANAGE', items: [['schedule', 'Schedule', true], ['routes', 'Routes + checkpoints'], ['guards', 'Guards', true], ['reports', 'Reports', true]] },
];

function renderNav(active, x) {
  const box = document.getElementById('nav');
  box.replaceChildren(...NAV.map(g => el('div', null,
    el('div', { class: 'nav-group' }, g.label),
    el('div', { class: 'nav-links' }, g.items.map(([id, label, soon]) => {
      const count = id === 'review' && x ? x.recentFlags.length : 0;
      return el('a', { class: 'nav-link', href: '#/' + id, 'aria-current': id === active ? 'page' : null },
        icon(ICONS[id]),
        el('span', { class: 'grow' }, label),
        count ? el('span', { class: 'badge-count', title: plural(count, 'flag') + ' in the last 24 hours' }, count) : null,
        soon ? el('span', { class: 'soon' }, 'soon') : null);
    })),
  )));
}

// ---------- Shared bits ----------

function pageHead(title, sub, ...right) {
  return el('div', { class: 'page-head' },
    el('div', { class: 'grow' }, el('h1', null, title), sub ? el('div', { class: 'sub' }, sub) : null),
    ...right);
}
function badge(text, kind, small) {
  return el('span', { class: 'badge' + (kind ? ' ' + kind : '') + (small ? ' small' : '') }, text);
}
function tabs(label, items, selected, onPick) {
  return el('div', { class: 'tabs', role: 'tablist', 'aria-label': label },
    items.map(([value, text]) => el('button', { class: 'tab', role: 'tab', 'aria-selected': value === selected ? 'true' : 'false', onclick: () => onPick(value) }, text)));
}
function cardHead(title, linkText, href) {
  return el('div', { class: 'card-head' }, el('h2', { class: 'title' }, title), linkText ? el('a', { href }, linkText) : null);
}

// A "Coming soon" card for a page, over a grey outline of the design.
function comingSoon(title, text, stories, meanwhile, preview) {
  return el('div', { class: 'soon-wrap' },
    el('div', { class: 'soon-preview', 'aria-hidden': 'true' }, preview),
    el('div', { class: 'soon-card' },
      el('div', null, badge('COMING SOON', 'soon')),
      el('h2', null, title),
      el('p', null, text),
      el('div', { class: 'stories' }, stories.map(s => badge(s, ''))),
      meanwhile ? el('div', { class: 'meanwhile' }, meanwhile) : null));
}
// Grey skeleton shapes (no made-up names or numbers).
const sk = (w, h, cls) => el('div', { class: 'sk' + (cls ? ' ' + cls : ''), style: 'width:' + w + ';' + (h ? 'height:' + h + 'px' : '') });
const skBlock = (h, w) => el('div', { class: 'sk-block', style: 'height:' + h + 'px;width:' + (w || '100%') });
function skTable(rows, cols) {
  return el('div', { class: 'sk-card' }, Array.from({ length: rows }, () =>
    el('div', { class: 'sk-row' }, cols.map(w => sk(w)))));
}

// ---------- Views ----------
// Each view is a function (x, state) => element. Views with inputs keep
// what the user typed in `state`, so a refresh redraws without losing it.

const state = {
  liveHour: null,
  scans: { q: '', guard: '', cp: '', result: '', range: '24h', shown: 25 },
  review: { tab: 'recent', selected: null },
  min: { from: '', to: '', minutes: '', error: '' },
};

function viewHome(x) {
  const { now, route, current } = x;
  const hourOfDay = now.getHours();
  const greet = hourOfDay < 5 ? 'Good evening' : hourOfDay < 12 ? 'Good morning' : hourOfDay < 18 ? 'Good afternoon' : 'Good evening';

  // Ring: every guard's route checkpoints done this hour, out of all they need.
  const walks = current.walks;
  const done = walks.reduce((n, w) => n + (w.progress ? w.progress.done : 0), 0);
  const total = route.length * walks.length;
  const r = 72, circ = 2 * Math.PI * r;
  const part = total ? done / total : 0;
  const ring = el('div', { class: 'ring', role: 'img', 'aria-label': done + ' of ' + total + ' checkpoints scanned this hour' },
    svg('svg', { width: 168, height: 168, viewBox: '0 0 168 168', 'aria-hidden': 'true' },
      svg('circle', { cx: 84, cy: 84, r, fill: 'none', stroke: '#262C35', 'stroke-width': 14 }),
      part > 0 ? svg('circle', { cx: 84, cy: 84, r, fill: 'none', stroke: '#3B82F6', 'stroke-width': 14, 'stroke-linecap': 'round', 'stroke-dasharray': (part * circ).toFixed(1) + ' ' + circ.toFixed(1) }) : svg('g', {})),
    el('div', { class: 'ring-label' },
      el('span', { class: 'ring-num' }, String(done), el('small', null, '/' + total)),
      el('span', { class: 'ring-cap' }, 'checkpoints')));

  const curDate = parseLocal(current.start);
  const meta = minutesLeft(current.start, now) + ' min left · ' + (route.length ? 'Route ' + route.join(' · ') : 'No route file');
  const hero = el('section', { class: 'dark hero' },
    ring,
    el('div', { style: 'flex: 1 1 320px; min-width: 0' },
      el('div', { class: 'live-tag' }, el('span', { class: 'live-dot pulse' }), 'LIVE NOW'),
      el('h2', null, hour12(curDate, true) + ' walk'),
      el('div', { class: 'meta' }, meta),
      walks.length
        ? el('div', { class: 'chips-row' }, walks.map(w => {
          const st = walkStatus(w, x);
          return el('span', { class: 'gchip' }, el('span', { class: 'dot', style: 'background:' + st.dot }), w.guard, el('span', { class: 'state' }, st.short));
        }))
        : el('div', { class: 'empty' }, 'No scans yet this hour. Guards show up here after their first tap.')),
    el('a', { class: 'btn amber', href: '#/live' }, 'Open live walks →'));

  const flags = x.recentFlags.slice(0, 3);
  const review = el('section', { class: 'card' },
    cardHead('Needs review', 'Open review', '#/review'),
    flags.length ? flags.map(f => el('div', { class: 'flag-row' },
      badge(f.kind, 'bad', true),
      el('div', null, el('div', { class: 't' }, f.title), el('div', { class: 'w' }, clock(f.at) + ' · ' + walkName(f.walkStart, now)))))
      : el('div', { class: 'empty' }, 'Nothing flagged in the last 24 hours.'));

  const nextWalk = new Date(curDate.getTime() + HOUR);
  const shifts = el('section', { class: 'card' },
    cardHead("Tonight's shifts", 'Schedule', '#/schedule'),
    el('div', { class: 'soon-inline' },
      el('div', null, badge('COMING SOON', 'soon')),
      el('p', null, 'Each guard will get a shift (e.g. 6 PM – 12 AM) with hourly walks. Arrives with US-23 Guard shifts.'),
      el('div', { style: 'display:flex;flex-direction:column;gap:12px;opacity:.5', 'aria-hidden': 'true' },
        [1, 2, 3].map(() => el('div', { class: 'sk-row', style: 'justify-content:space-between' }, sk('40%'), sk('25%'))))),
    el('div', { class: 'eyebrow', style: 'margin-top:14px' }, 'Next walk starts at ', el('strong', { style: 'color:var(--text)' }, hour12(nextWalk, true))));

  const latest = x.d.scans.slice(0, 5);
  const scans = el('section', { class: 'card' },
    cardHead('Latest scans', 'All scans', '#/scans'),
    latest.length ? latest.map(s => el('div', { class: 'list-row' },
      el('span', { class: 'mono' }, clock(parseLocal(s.happened))),
      el('span', { class: 'grow' }, s.guard + ' → ', el('strong', null, s.checkpoint || 'unknown tag ' + s.tag_id))))
      : el('div', { class: 'empty' }, 'No scans yet.'));

  const rules = x.d.min_times.length;
  const shortcuts = el('div', { class: 'grid-short' },
    el('a', { class: 'shortcut', href: '#/routes' }, el('div', { class: 't' }, 'Routes + checkpoints'),
      el('div', { class: 'd' }, plural(x.d.checkpoints.length, 'checkpoint') + ' · ' + plural(rules, 'minimum time'))),
    el('a', { class: 'shortcut', href: '#/guards' }, el('div', { class: 't' }, 'Guards ', badge('SOON', 'soon')), el('div', { class: 'd' }, 'Guard accounts and sign-in')),
    el('a', { class: 'shortcut', href: '#/reports' }, el('div', { class: 't' }, 'Reports ', badge('SOON', 'soon')), el('div', { class: 'd' }, 'Export walks for a client')));

  return el('div', { style: 'display:contents' },
    el('div', null, el('div', { class: 'eyebrow' }, longDate(now) + ' · ' + hour12(now, true)), el('h1', { style: 'margin:2px 0 0;font-family:var(--display);font-size:28px;font-weight:600' }, greet)),
    hero,
    el('div', { class: 'grid3' }, review, shifts, scans),
    shortcuts);
}

function viewLive(x) {
  const { now, route } = x;
  // Tabs: the hours with walks in the last 12 hours, plus the current hour.
  const starts = new Set(x.hours.filter(h => now - parseLocal(h.start) < 12 * HOUR).map(h => h.start));
  starts.add(x.curStart);
  const tabStarts = [...starts].sort().slice(-6);
  let sel = state.liveHour && starts.has(state.liveHour) ? state.liveHour : x.curStart;
  const hour = x.hours.find(h => h.start === sel) || { start: sel, walks: [] };
  const live = sel === x.curStart;
  const startD = parseLocal(sel);

  const tabItems = tabStarts.map(s => [s, hour12(parseLocal(s)) + (s === x.curStart ? ' · live' : '')]);
  const head = pageHead('Live walks',
    (route.length ? 'Route ' + route.join(' → ') + ' · any order until routes get a set order' : 'No route file, so walks show scans only') + ' · refreshes every 5 s',
    tabs('Walk', tabItems, sel, v => { state.liveHour = v; render(); }));

  const range = clock(startD) + '–' + clock(new Date(startD.getTime() + HOUR));
  const walkCard = el('section', { class: 'card flush' },
    el('div', { class: 'walk-head' },
      el('h2', null, walkName(sel, now)),
      el('span', { class: 'mono muted', style: 'font-size:13px' }, range + ' · ' + (live ? minutesLeft(sel, now) + ' min left' : 'ended')),
      el('div', { class: 'legend' },
        el('span', null, el('i', { class: 'lg done' }), 'Scanned'),
        live ? el('span', null, el('i', { class: 'lg next' }), 'Next in route order') : null,
        live ? el('span', null, el('i', { class: 'lg left' }), 'Still to scan') : el('span', null, el('i', { class: 'lg missed' }), 'Missed'),
        el('span', null, el('i', { class: 'lg flag' }), 'Flagged'))),
    hour.walks.length ? hour.walks.map(w => {
      const st = walkStatus(w, x);
      const p = w.progress;
      return el('div', { class: 'guard-row' },
        el('div', null, el('div', { class: 'name' }, w.guard),
          el('div', { class: 'count' }, (p ? p.done + ' of ' + p.total : '') + (p ? ' · ' : '') + plural(w.scans.length, 'scan'))),
        route.length ? trackEl(walkNodes(w, x))
          : el('div', { class: 'mono muted' }, w.scans.map(s => s.checkpoint || '?').join(' → ')),
        el('div', { class: 'right' }, el('div', { class: 'st', style: 'color:' + st.color }, st.label), el('div', { class: 'detail' }, st.detail)));
    }) : el('div', { class: 'empty', style: 'padding:22px' }, live ? 'No scans yet this hour.' : 'No scans in this hour.'));

  // Earlier walks: every other hour in the last 12 hours, newest first.
  const earlier = x.hours.filter(h => h.start !== x.curStart && now - parseLocal(h.start) < 12 * HOUR);
  const earlierCard = el('section', { class: 'card' },
    el('h2', { class: 'title', style: 'margin-bottom:6px' }, 'Earlier walks'),
    earlier.length ? earlier.map(h => {
      const complete = h.walks.filter(w => w.progress && w.progress.complete && !w.too_fast).length;
      const nFlags = x.flags.filter(f => f.walkStart === h.start).length;
      const notes = h.walks.filter(w => walkStatus(w, x).label !== 'Complete').map(w => w.guard + ' ' + walkStatus(w, x).label.toLowerCase());
      return el('button', { class: 'earlier-row', onclick: () => { state.liveHour = h.start; render(); window.scrollTo(0, 0); } },
        el('span', { class: 'w' }, hour12(parseLocal(h.start), true)),
        el('span', { class: 's' }, (route.length ? complete + ' of ' + h.walks.length + ' guards complete' : plural(h.walks.length, 'guard')) + (notes.length ? ' · ' + notes.join(', ') : '')),
        nFlags ? badge(plural(nFlags, 'FLAG').toUpperCase(), 'bad') : badge('ALL CLEAR', 'good'));
    }) : el('div', { class: 'empty' }, 'No other walks in the last 12 hours.'));

  return el('div', { style: 'display:contents' }, head, walkCard, earlierCard);
}

function viewScans(x) {
  const { now, d } = x;
  const f = state.scans;

  // Chart: scans per hour for the last 12 hours, from every walk (not only
  // the latest 200 scans), split into flagged and not.
  const curD = parseLocal(x.curStart);
  const buckets = [];
  for (let i = 11; i >= 0; i--) {
    const start = new Date(curD.getTime() - i * HOUR);
    const key = start.getFullYear() + '-' + pad(start.getMonth() + 1) + '-' + pad(start.getDate()) + 'T' + pad(start.getHours()) + ':00:00';
    const h = x.hours.find(hh => hh.start === key);
    const scans = h ? h.walks.flatMap(w => w.scans) : [];
    buckets.push({ label: hour12(start), now: i === 0, flagged: scans.filter(isFlagged).length, total: scans.length });
  }
  const max = Math.max(4, ...buckets.map(b => b.total));
  const px = 110;
  const totalScans = buckets.reduce((n, b) => n + b.total, 0), totalFlags = buckets.reduce((n, b) => n + b.flagged, 0);
  const chart = el('section', { class: 'dark' },
    el('div', { style: 'display:flex;align-items:baseline;gap:12px;flex-wrap:wrap' },
      el('h2', { class: 'title', style: 'font-size:18px' }, 'Last 12 hours, by hour'),
      el('span', { style: 'font-size:13px;color:var(--on-ink-muted)' }, plural(totalScans, 'scan') + ' · ' + totalFlags + ' flagged'),
      el('span', { class: 'legend-dark' },
        el('span', null, el('i', { class: 'sq', style: 'background:#3B82F6' }), 'Not flagged'),
        el('span', null, el('i', { class: 'sq', style: 'background:#FB8C4B' }), 'Flagged'))),
    el('div', { class: 'chart', role: 'img', 'aria-label': 'Scans per hour for the last 12 hours; this hour has ' + buckets[11].total + ' scans, ' + buckets[11].flagged + ' flagged' },
      buckets.map(b => {
        const ok = b.total - b.flagged;
        return el('div', { class: 'bar-col' },
          el('span', { class: 'bar-n' + (b.now ? ' now' : '') }, b.total ? String(b.total) : ''),
          b.flagged ? el('div', { class: 'bar flag', style: 'height:' + Math.round(b.flagged / max * px) + 'px' }) : null,
          el('div', { class: 'bar ok' + (b.now ? ' now' : '') + (b.total ? '' : ' zero') + (b.flagged ? '' : ' top'), style: b.total ? 'height:' + Math.round(ok / max * px) + 'px' : '' }));
      })),
    el('div', { class: 'bar-labels' }, buckets.map(b => el('span', { class: b.now ? 'now' : '' }, b.now ? b.label + ' · now' : b.label))));

  // Table rows after the filters.
  const q = f.q.trim().toLowerCase();
  const rows = d.scans.filter(s => {
    if (f.range === '24h' && now - parseLocal(s.happened) >= 24 * HOUR) return false;
    if (f.guard && s.guard !== f.guard) return false;
    if (f.cp && (s.checkpoint || '') !== f.cp) return false;
    if (f.result && scanResult(s)[0] !== f.result) return false;
    if (q && !(s.tag_id.toLowerCase().includes(q) || (s.checkpoint || '').toLowerCase().includes(q) || s.guard.toLowerCase().includes(q))) return false;
    return true;
  });
  const guards = [...new Set(d.scans.map(s => s.guard))].sort();
  const sel = (label, key, options, all) => el('select', { 'aria-label': label, onchange: e => { f[key] = e.target.value; f.shown = 25; render(); } },
    el('option', { value: '' }, all), options.map(o => el('option', { value: o, selected: f[key] === o }, o)));
  const search = el('input', { type: 'search', placeholder: 'Search tag ID, checkpoint or guard', 'aria-label': 'Search scans', value: f.q,
    oninput: e => { f.q = e.target.value; f.shown = 25; render(); } });
  const filters = el('form', { class: 'filters', onsubmit: e => e.preventDefault() },
    el('label', { class: 'search' }, icon('M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5', 14), search),
    sel('Guard', 'guard', guards, 'All guards'),
    sel('Checkpoint', 'cp', d.checkpoints, 'All checkpoints'),
    sel('Result', 'result', RESULTS, 'All results'),
    el('select', { 'aria-label': 'Date', onchange: e => { f.range = e.target.value; f.shown = 25; render(); } },
      el('option', { value: '24h', selected: f.range === '24h' }, 'Last 24 hours'),
      el('option', { value: 'all', selected: f.range === 'all' }, 'All loaded scans')));

  const shown = rows.slice(0, f.shown);
  const table = el('div', { class: 'table-wrap' }, el('table', null,
    el('thead', null, el('tr', null, ['Time', 'Guard', 'Checkpoint', 'Walk', 'Tag', 'Source', 'Result'].map(h => el('th', null, h)))),
    el('tbody', null, shown.map(s => {
      const at = parseLocal(s.happened);
      const [res, kind] = scanResult(s);
      return el('tr', null,
        el('td', { class: 'mono' }, scanTime(at, now)),
        el('td', null, s.guard),
        el('td', { style: 'font-weight:500' }, s.checkpoint || '—'),
        el('td', { class: 'muted' }, hour12(parseLocal(s.walk_start))),
        el('td', { class: 'tag' }, s.tag_id),
        el('td', { class: 'muted' }, source(s) + (s.synced_late ? ' · synced ' + clock(parseLocal(s.arrived)) : '')),
        el('td', null, badge(res, kind)));
    }))));
  const capped = d.scan_total > d.scans.length;
  const foot = el('div', { class: 'table-foot' },
    el('span', null, 'Showing ' + shown.length + ' of ' + rows.length + (capped ? ' (the latest ' + d.scans.length + ' of ' + d.scan_total + ' scans are loaded)' : '')),
    rows.length > shown.length ? el('button', { class: 'btn', type: 'button', onclick: () => { f.shown += 25; render(); } }, 'Load more') : null);

  const exportBtn = el('button', { class: 'btn', type: 'button', onclick: () => exportCSV(rows) }, 'Export CSV');
  return el('div', { style: 'display:contents' },
    pageHead('Scans', 'Every checkpoint tap from the app and tag links, newest first', exportBtn),
    chart,
    el('section', { class: 'card flush' }, rows.length || d.scans.length ? [filters, table, foot] : el('div', { class: 'empty', style: 'padding:22px' }, 'No scans yet.')));
}

// exportCSV downloads the filtered scans as a CSV file, made in the browser.
function exportCSV(rows) {
  const cell = v => {
    let s = String(v == null ? '' : v);
    if (/^[=+\-@]/.test(s)) s = "'" + s; // stop spreadsheets running it as a formula
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const lines = [['happened', 'arrived', 'guard', 'checkpoint', 'tag_id', 'walk_start', 'source', 'result'].join(',')];
  for (const s of rows) {
    lines.push([s.happened, s.arrived, s.guard, s.checkpoint, s.tag_id, s.walk_start, source(s), scanResult(s)[0]].map(cell).join(','));
  }
  const blob = new Blob([lines.join('\n') + '\n'], { type: 'text/csv' });
  const a = el('a', { href: URL.createObjectURL(blob), download: 'sentrywalk-scans.csv' });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function viewReview(x) {
  const { now, route } = x;
  const r = state.review;
  const list = r.tab === 'recent' ? x.recentFlags : x.flags;
  // Keep the selection by kind + walk + scan across refreshes.
  const keyOf = f => f.id.split('|').slice(0, 4).join('|');
  let current = list.find(f => keyOf(f) === r.selected) || list[0];

  const head = pageHead('Review', 'Flagged walks and scans. Incident reports from guards come later.',
    tabs('Filter', [['recent', 'Last 24 hours · ' + x.recentFlags.length], ['all', 'All · ' + x.flags.length]], r.tab, v => { r.tab = v; r.selected = null; render(); }));

  if (!list.length) {
    return el('div', { style: 'display:contents' }, head,
      el('section', { class: 'card' }, el('div', { class: 'empty' }, 'Nothing to review. Flags show up here when a walk is too fast, incomplete, synced late, or has an unknown or off-route tag.')),
      incidentsSoon());
  }

  const items = el('div', { class: 'review-list' }, list.map(f => el('button', {
    class: 'review-item', 'aria-current': f === current ? 'true' : 'false',
    onclick: () => { r.selected = keyOf(f); render(); },
  },
    el('span', { class: 'top' }, badge(f.kind, 'bad', true), el('span', { class: 'time' }, (sameDay(f.at, now) ? '' : shortDate(f.at) + ' ') + clock(f.at))),
    el('span', { class: 't' }, f.title),
    el('span', { class: 'who' }, f.guard + ' · ' + walkName(f.walkStart, now)))));

  const w = current.walk;
  const s = current.scan;
  const nodes = route.length ? walkNodes(w, x) : [];
  const detail = el('section', { class: 'card flush' }, el('div', { class: 'detail-body' },
    el('div', null,
      el('div', { style: 'display:flex;gap:8px;align-items:center;flex-wrap:wrap' }, badge(current.kind, 'bad', true), el('span', { class: 'muted', style: 'font-size:12px' }, current.guard + ' · ' + walkName(current.walkStart, now))),
      el('h2', null, current.title)),
    el('p', { class: 'explain' }, current.explain),
    route.length ? el('div', null, el('div', { class: 'label-caps' }, 'WHERE ON THE ROUTE'),
      el('div', { class: 'mini-nodes' }, nodes.map(n => el('span', { class: 'node ' + n.st, title: nodeTitle(n) }, n.cp)))) : null,
    el('div', { class: 'facts' },
      el('div', null, el('div', { class: 'k' }, 'Scanned'), el('div', { class: 'v' }, s ? clockSec(parseLocal(s.happened)) : '—')),
      el('div', null, el('div', { class: 'k' }, 'Received'), el('div', { class: 'v' }, s ? clockSec(parseLocal(s.arrived)) : '—')),
      el('div', null, el('div', { class: 'k' }, s ? 'Tag' : 'Scans in walk'), el('div', { class: 'v' }, s ? s.tag_id + ' · ' + source(s) : String(w.scans.length)))),
    el('div', null, el('div', { class: 'label-caps' }, 'THE WALK'),
      el('ul', { class: 'timeline' }, w.scans.map(sc => {
        const [res, kind] = scanResult(sc);
        return el('li', { style: sc === s ? 'font-weight:600' : '' }, el('span', { class: 'mono' }, clockSec(parseLocal(sc.happened))),
          el('span', { class: 'grow' }, sc.checkpoint || 'unknown tag ' + sc.tag_id), badge(res, kind));
      }))),
    el('div', { class: 'eyebrow' }, 'Marking a flag resolved, and adding notes, come with a later story.'),
  ));

  return el('div', { style: 'display:contents' }, head,
    el('div', { class: 'review' }, items, el('div', { class: 'review-detail' }, detail, incidentsSoon())));
}
function incidentsSoon() {
  return el('section', { class: 'card' },
    cardHead('Incident reports + photos'),
    el('div', { class: 'soon-inline' },
      el('div', null, badge('COMING SOON', 'soon')),
      el('p', null, 'Guards will report damage or anything unusual from the app, with a photo, and the report will show up here next to the flags.')));
}

function viewRoutes(x) {
  const { d, now, route } = x;
  const rules = {};
  for (const m of d.min_times) rules[[m.from, m.to].sort().join('|')] = m.minutes;
  const ruleFor = (a, b) => rules[[a, b].sort().join('|')];
  const m = state.min;
  const pick = (from, to) => { m.from = from; m.to = to; m.minutes = ruleFor(from, to) || ''; m.error = ''; render(); setTimeout(() => { const i = document.getElementById('minMinutes'); if (i) i.focus(); }, 0); };

  let fastest = 0, allSet = route.length > 1;
  for (let i = 0; i + 1 < route.length; i++) {
    const v = ruleFor(route[i], route[i + 1]);
    if (v) fastest += v; else allSet = false;
  }
  const order = el('section', { class: 'dark' },
    el('div', { style: 'display:flex;align-items:baseline;gap:12px;flex-wrap:wrap' },
      el('h2', { class: 'title', style: 'font-size:18px' }, 'Walk checkpoints'),
      el('span', { style: 'font-size:13px;color:var(--on-ink-muted)' }, 'From the checkpoints= line of inputs/R_route.txt · click a time to change it'),
      route.length > 1 ? el('span', { class: 'mono', style: 'margin-left:auto;font-size:13px;color:var(--on-ink-muted)' }, allSet ? 'fastest allowed walk in this order: ' + fastest + ' min' : 'set every time to see the fastest walk') : null),
    route.length ? el('div', { class: 'route-track' }, route.map((cp, i) => el('div', { class: 'route-stop' },
      el('div', { class: 'stop-col' },
        el('div', { class: 'stop-box' }, cp.length > 3 ? cp.slice(0, 3) : cp),
        el('span', { class: 'stop-name' }, cp),
        el('span', { class: 'stop-pos' }, 'stop ' + (i + 1))),
      i + 1 < route.length ? el('div', { class: 'edge' },
        el('div', { class: 'edge-line' }),
        el('button', { class: 'edge-btn' + (ruleFor(cp, route[i + 1]) ? '' : ' unset'), type: 'button', onclick: () => pick(cp, route[i + 1]),
          'aria-label': 'Minimum time ' + cp + ' to ' + route[i + 1] },
        ruleFor(cp, route[i + 1]) ? '≥ ' + ruleFor(cp, route[i + 1]) + ' min' : 'set min')) : null)))
      : el('div', { class: 'empty' }, 'No route file. Add a checkpoints=A,B,C line to inputs/R_route.txt.'),
    el('div', { style: 'font-size:12px;color:var(--on-ink-muted);margin-top:14px' }, 'Guards can scan these in any order for now. A set walk order arrives with US-25 Ordered routes.'));

  // Minimum walk times: the same form the old dashboard had.
  const cps = d.checkpoints;
  const cpSelect = (id, key, label) => el('select', { id, 'aria-label': label, onchange: e => { m[key] = e.target.value; } },
    el('option', { value: '' }, label), cps.map(c => el('option', { value: c, selected: m[key] === c }, c)));
  const minutes = el('input', { type: 'number', id: 'minMinutes', min: 1, max: 1440, placeholder: 'min', required: true, 'aria-label': 'Minutes', value: m.minutes,
    oninput: e => { m.minutes = e.target.value; } });
  const form = el('form', { class: 'min-form', onsubmit: e => { e.preventDefault(); saveMinTime(m.from, m.to, Number(m.minutes)); } },
    cpSelect('minFrom', 'from', 'From'), el('span', null, '↔'), cpSelect('minTo', 'to', 'To'), minutes, el('span', { class: 'muted' }, 'minutes'),
    el('button', { class: 'btn primary', type: 'submit' }, 'Save'));
  const minCard = el('section', { class: 'card' },
    cardHead('Minimum walk times'),
    el('p', { class: 'eyebrow', style: 'margin:6px 0 12px' }, 'The shortest time it should take to walk between two checkpoints, either way. A guard who is faster is flagged ', badge('TOO FAST', 'bad', true), '. Exactly the minimum is fine.'),
    form,
    el('div', { class: 'form-error', role: 'alert' }, m.error),
    d.min_times.length ? el('div', { class: 'table-wrap' }, el('table', null,
      el('thead', null, el('tr', null, el('th', null, 'Between'), el('th', null, 'At least'), el('th', null, ''))),
      el('tbody', null, d.min_times.map(r => el('tr', null,
        el('td', { style: 'font-weight:500' }, r.from + ' ↔ ' + r.to),
        el('td', { class: 'mono' }, r.minutes + ' min'),
        el('td', { style: 'text-align:right' },
          el('button', { class: 'btn link', type: 'button', onclick: () => pick(r.from, r.to) }, 'Edit'), ' ',
          el('button', { class: 'btn danger', type: 'button', onclick: () => saveMinTime(r.from, r.to, 0) }, 'Remove')))))))
      : el('div', { class: 'empty' }, 'No minimum times yet.'));

  const onRoute = new Set(route);
  const origin = location.origin;
  const tags = el('section', { class: 'card flush' },
    el('div', { style: 'padding:16px 20px 10px' }, el('h2', { class: 'title' }, 'Checkpoints + tags'),
      el('div', { class: 'eyebrow', style: 'margin-top:4px' }, 'From inputs/T_tags.csv. Edit that file to add a tag; the server reads it again on every scan.')),
    d.tags.length ? el('div', { class: 'table-wrap' }, el('table', null,
      el('thead', null, el('tr', null, ['Checkpoint', 'Tag ID', 'Tag link', 'Last scan'].map(h => el('th', null, h)))),
      el('tbody', null, d.tags.map(t => {
        const link = origin + '/scan?tag=' + encodeURIComponent(t.tag_id);
        const last = t.last_scan ? parseLocal(t.last_scan) : null;
        return el('tr', null,
          el('td', { style: 'font-weight:500' }, t.checkpoint || '—', ' ', t.checkpoint && route.length && !onRoute.has(t.checkpoint) ? badge('not on route', '', true) : null),
          el('td', { class: 'tag', style: 'color:var(--text)' }, t.tag_id),
          // Not a clickable link: opening it would save a real scan.
          el('td', { class: 'tag' }, el('span', { title: 'Write this link on the tag with NFC Tools' }, '/scan?tag=' + t.tag_id), ' ',
            el('button', { class: 'btn link', type: 'button', style: 'font-size:12px', onclick: e => copyText(link, e.target) }, 'Copy')),
          el('td', { class: 'muted' }, last ? scanTime(last, now) + ' · ' + t.last_guard : 'Never'));
      }))))
      : el('div', { class: 'empty', style: 'padding:0 20px 18px' }, 'No tags. Add tag_id,checkpoint lines to inputs/T_tags.csv.'));

  const locTabs = el('div', { class: 'loc-tabs', role: 'tablist', 'aria-label': 'Location' },
    el('button', { class: 'loc-tab', role: 'tab', 'aria-selected': 'true' }, 'This site ', badge('ACTIVE', 'soon')),
    el('button', { class: 'loc-add', disabled: true, title: 'Locations arrive with US-29' }, '+ Add location', badge('SOON', 'soon')));

  return el('div', { style: 'display:contents' },
    pageHead('Routes + checkpoints', 'One site for now. Each location keeping its own route, tags and minimum times comes with US-29 Locations.'),
    locTabs, order, minCard, tags);
}

// copyText puts the full tag link on the clipboard for NFC Tools.
// The clipboard API only works on https or localhost, so show it otherwise.
async function copyText(text, button) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch (e) {
    window.prompt('Copy this tag link:', text);
  }
}

async function saveMinTime(from, to, minutes) {
  const m = state.min;
  m.error = '';
  if (!from || !to) m.error = 'Pick two checkpoints.';
  else if (from === to) m.error = 'Pick two different checkpoints.';
  else if (minutes !== 0 && !(minutes >= 1 && minutes <= 1440)) m.error = 'Minutes must be between 1 and 1440.';
  if (m.error) { render(); return; }
  try {
    const res = await fetch('/dashboard/min-times', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to, minutes }),
    });
    const body = await res.json();
    if (!res.ok) { m.error = body.error || 'Could not save.'; render(); return; }
    if (minutes !== 0) { m.minutes = ''; }
    await refresh();
  } catch (e) {
    m.error = 'Could not reach the server.';
    render();
  }
}

// ---------- Coming soon pages ----------

function viewSchedule() {
  const preview = [
    el('div', { class: 'sk-row' }, sk('120px', 14), el('div', { class: 'grow' }), sk('160px', 30)),
    el('div', { style: 'display:grid;grid-template-columns:140px 1fr;gap:12px' },
      [1, 2, 3, 4, 5].flatMap(i => [sk('100px'), el('div', { class: 'sk-row' }, skBlock(26, (20 + i * 9) + '%'), skBlock(26, (30 - i * 3) + '%'))])),
    el('div', { class: 'sk-card' }, sk('160px', 14), el('div', { class: 'sk-row' }, skBlock(36, '25%'), skBlock(36, '20%'), skBlock(36, '20%'), skBlock(36, '20%'))),
  ];
  return el('div', { style: 'display:contents' },
    pageHead('Schedule', 'Shifts for each guard, with the hourly walks they create'),
    comingSoon('Shifts and scheduled walks',
      'Supervisors will give each guard a shift (for example 3 PM – 9 PM). Each shift creates that guard’s hourly walks, so the dashboard can show missed walks, not just walks that happened.',
      ['US-23 Guard shifts', 'US-24 Hourly walks from the shift', 'US-27 Missed walks'],
      el('span', null, 'Until then, a walk is a guard’s scans inside one clock hour. See them on ', el('a', { href: '#/live' }, 'Live walks'), '.'),
      preview));
}

function viewGuards(x) {
  const seen = x ? [...new Set(x.d.scans.map(s => s.guard))].sort() : [];
  const preview = [
    el('div', { class: 'sk-row' }, sk('200px', 14), el('div', { class: 'grow' }), sk('120px', 30)),
    el('div', { style: 'display:flex;gap:16px;flex-wrap:wrap' },
      el('div', { style: 'flex:2 1 320px' }, skTable(6, ['30%', '15%', '20%', '15%'])),
      el('div', { class: 'sk-card', style: 'flex:1 1 220px' }, sk('60%', 16), sk('40%'), skBlock(80), sk('50%'))),
  ];
  return el('div', { style: 'display:contents' },
    pageHead('Guards', 'Guard accounts, roles and each guard’s history'),
    comingSoon('Guard accounts',
      'Each guard will have an account and sign in on the app, and the server will take the guard ID from the login instead of from what the guard types. This page will list guards, their shifts and how their walks went.',
      ['US-33 Database', 'US-34 Guard accounts and login', 'US-35 Roles and a dashboard login'],
      seen.length ? el('span', null, 'Guard IDs seen in the loaded scans: ' + seen.join(', ') + '. Filter by guard on ', el('a', { href: '#/scans' }, 'Scans'), '.') : null,
      preview));
}

function viewReports() {
  const preview = [
    el('div', { class: 'sk-row' }, sk('160px', 14)),
    el('div', { style: 'display:flex;gap:16px;flex-wrap:wrap' },
      el('div', { class: 'sk-card', style: 'flex:1 1 220px' }, sk('50%'), skBlock(34), sk('40%'), skBlock(34), sk('60%'), sk('70%'), sk('55%'), skBlock(38, '60%')),
      el('div', { class: 'sk-card', style: 'flex:2 1 320px' }, sk('40%', 18), sk('60%'), el('div', { class: 'sk-row' }, skBlock(60, '30%'), skBlock(60, '30%'), skBlock(60, '30%')), skTable(5, ['25%', '20%', '20%', '20%']))),
  ];
  return el('div', { style: 'display:contents' },
    pageHead('Reports', 'Export a location’s or a guard’s walks for a date range'),
    comingSoon('Patrol reports',
      'Pick a location or a guard and a date range, and download a PDF for the client: walks per night, how many were complete and on time, and every flag.',
      ['US-39 Reports'],
      el('span', null, 'For now, ', el('a', { href: '#/scans' }, 'Scans'), ' can export the loaded scans as CSV, and the Java checker prints a verdict for every walk.'),
      preview));
}

// ---------- Routing, refresh and drawing ----------

const VIEWS = { home: viewHome, live: viewLive, scans: viewScans, review: viewReview, schedule: viewSchedule, routes: viewRoutes, guards: viewGuards, reports: viewReports };
const TITLES = { home: 'Home', live: 'Live walks', scans: 'Scans', review: 'Review', schedule: 'Schedule', routes: 'Routes + checkpoints', guards: 'Guards', reports: 'Reports' };
let latest = null; // derived data from the last good refresh
let lastPage = null;

function currentPage() {
  const id = location.hash.replace(/^#\/?/, '');
  return VIEWS[id] ? id : 'home';
}

// render redraws the open view. Before swapping it in, it remembers which
// input had the cursor so typing in a search box is not interrupted.
function render() {
  const page = currentPage();
  renderNav(page, latest);
  document.title = TITLES[page] + ' · SentryWalk Dashboard';
  const main = document.getElementById('main');
  const needsData = !['schedule', 'guards', 'reports'].includes(page);
  if (needsData && !latest) {
    main.replaceChildren(el('div', { class: 'empty' }, 'Loading…'));
    return;
  }
  const active = document.activeElement;
  const focusSel = active && main.contains(active) && active.matches('input, select')
    ? { label: active.getAttribute('aria-label'), id: active.id, start: active.selectionStart, end: active.selectionEnd } : null;
  main.replaceChildren(VIEWS[page](latest));
  if (focusSel) {
    const again = focusSel.id ? document.getElementById(focusSel.id)
      : main.querySelector('[aria-label="' + CSS.escape(focusSel.label || '') + '"]');
    if (again) {
      again.focus();
      if (focusSel.start != null && again.setSelectionRange) {
        try { again.setSelectionRange(focusSel.start, focusSel.end); } catch (e) { /* number inputs have no selection */ }
      }
    }
  }
  if (page !== lastPage) { window.scrollTo(0, 0); lastPage = page; }
}

async function refresh() {
  const status = document.getElementById('status');
  try {
    const res = await fetch('/dashboard/data', { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    latest = derive(await res.json());
    status.textContent = 'Updated ' + clockSec(new Date());
    status.className = 'status';
  } catch (e) {
    status.textContent = 'Can’t reach the server · retrying';
    status.className = 'status error';
  }
  // Don't redraw while a dropdown is open: it would close under the cursor.
  const a = document.activeElement;
  if (a && a.tagName === 'SELECT') { renderNav(currentPage(), latest); return; }
  render();
}

window.addEventListener('hashchange', render);
render();
refresh();
setInterval(refresh, 5000);
