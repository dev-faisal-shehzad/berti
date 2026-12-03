import { ICON_SVG } from "./icon.js";

const ICON = ICON_SVG.replace("<svg ", '<svg class="mark" aria-hidden="true" ');
const FAVICON = `data:image/svg+xml,${encodeURIComponent(ICON_SVG)}`;

const DARK = `
  --bg: #110a18; --panel: #1a1024; --sunk: #150d1e; --ink: #f1e9f8; --muted: #a897b8; --line: #2f2040; --hover: #23162f;
  --accent: #c99cf0; --accent-ink: #230c33; --accent-soft: #34204a; --card: #1e1029; --card-line: #3a2550;
  --coral: #ff8a7e; --coral-soft: #3a1a1c; --link: #7cb2ff;
  --ok: #4ade80; --ok-soft: #0f2d1a; --warn: #fbbf24; --warn-soft: #2d2208; --error: #fb7185; --error-soft: #34121b;
  --danger: #f87171; --danger-ink: #1a0b0b; --shadow: 0 1px 0 #ffffff08 inset, 0 20px 40px -24px #000;
  color-scheme: dark;`;

/** The local page's HTML. Everything inline (nothing loads from the internet); nonce ties it to this response's CSP. */
export function page(nonce: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Berti</title>
<link rel="icon" type="image/svg+xml" href="${FAVICON}">
<script nonce="${nonce}">
try { const t = localStorage.getItem("berti-theme"); if (t === "light" || t === "dark") document.documentElement.dataset.theme = t; } catch {}
</script>
<style nonce="${nonce}">
:root {
  --bg: #f8f6fa; --panel: #ffffff; --sunk: #fbfafc; --ink: #230c33; --muted: #6b5d78; --line: #ebe5f0; --hover: #f5f0f9;
  --accent: #7b2fbf; --accent-ink: #ffffff; --accent-soft: #f1e6fb; --card: #ffffff; --card-line: #e6dcef;
  --coral: #e5503f; --coral-soft: #fff0ee; --link: #2563eb;
  --ok: #15803d; --ok-soft: #dcfce7; --warn: #b45309; --warn-soft: #fef3c7; --error: #be123c; --error-soft: #ffe4e6;
  --danger: #dc2626; --danger-ink: #ffffff; --shadow: 0 1px 2px #230c330a, 0 18px 40px -28px #230c3340;
  --round: ui-rounded, "SF Pro Rounded", system-ui, -apple-system, "Segoe UI", sans-serif;
  --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace;
  --ease: cubic-bezier(.2, .8, .2, 1);
  color-scheme: light;
}
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {${DARK} } }
:root[data-theme="dark"] {${DARK} }

* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 14px/1.55 system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; -webkit-font-smoothing: antialiased; }
body, .card, .panel, .bar, .log, .tablebar, button, input, select { transition: background-color .25s var(--ease), border-color .25s var(--ease), color .25s var(--ease), box-shadow .25s var(--ease); }
.wrap { max-width: 1080px; margin: 0 auto; padding: 24px 16px 56px; }
button { font: inherit; }
button:focus-visible, input:focus-visible, select:focus-visible, a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

.top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.brand { display: flex; align-items: center; gap: 10px; font-family: var(--round); font-size: 15px; font-weight: 700; }
.mark { display: block; width: 30px; height: 30px; border-radius: 9px; box-shadow: 0 0 0 1px var(--line), 0 6px 16px -8px #230c33; }
.theme { display: inline-flex; padding: 3px; border-radius: 10px; background: var(--panel); border: 1px solid var(--line); }
.theme button { display: grid; place-items: center; width: 30px; height: 26px; border: 0; border-radius: 7px; background: none; color: var(--muted); cursor: pointer; }
.theme button:hover { color: var(--ink); }
.theme button[aria-pressed="true"] { background: var(--accent-soft); color: var(--accent); }

.btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 34px; padding: 0 14px; border: 1px solid var(--line); border-radius: 10px; background: var(--panel); color: var(--ink); font-size: 13px; font-weight: 600; cursor: pointer; white-space: nowrap; text-decoration: none; }
.btn:hover:not(:disabled) { background: var(--hover); }
.btn:active:not(:disabled) { transform: scale(.98); }
.btn:disabled { opacity: .55; cursor: default; }
.btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
.btn.primary:hover:not(:disabled) { background: var(--accent); filter: brightness(1.08); }
.btn.tint, .btn.tint:hover:not(:disabled) { background: var(--accent-soft); border-color: color-mix(in srgb, var(--accent) 22%, transparent); color: var(--accent); }
.btn.danger, .btn.danger:hover:not(:disabled) { background: var(--error-soft); border-color: color-mix(in srgb, var(--danger) 25%, transparent); color: var(--danger); }
.btn.solid-danger { background: var(--danger); border-color: var(--danger); color: var(--danger-ink); }
.btn.solid-danger:hover:not(:disabled) { background: var(--danger); filter: brightness(1.08); }
.btn.quiet { border-color: transparent; background: none; color: var(--muted); }
.btn.quiet:hover:not(:disabled) { color: var(--ink); }

.card { position: relative; margin: 18px 0 22px; border-radius: 18px; background: var(--card); border: 1px solid var(--card-line); box-shadow: var(--shadow); overflow: hidden; }
.card > section { padding: 22px 24px 20px; animation: swap .35s var(--ease); }
.card > section[hidden] { display: none; }
@keyframes swap { from { opacity: 0; transform: translateY(4px); } }
.head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 16px; }
.title { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; min-width: 0; }
h1 { margin: 0; font-family: var(--round); font-size: 28px; line-height: 1.15; font-weight: 700; letter-spacing: -0.015em; }
h2 { margin: 0; font-family: var(--round); font-size: 20px; line-height: 1.25; font-weight: 700; }
.lede { margin: 6px 0 0; color: var(--muted); max-width: 62ch; }
.actions { display: flex; flex-wrap: wrap; gap: 8px; }
.pill { display: inline-flex; align-items: center; gap: 8px; padding: 4px 12px 4px 10px; border-radius: 999px; font-weight: 600; font-size: 13px; background: var(--hover); color: var(--muted); }
.pill .dot { position: relative; width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.pill.ok { background: var(--ok-soft); color: var(--ok); }
.pill.ok .dot::after { content: ""; position: absolute; inset: 0; border-radius: 50%; background: currentColor; animation: beat 1.8s ease-out infinite; }
.pill.warn { background: var(--warn-soft); color: var(--warn); }
.pill.error { background: var(--error-soft); color: var(--error); }
@keyframes beat { from { transform: scale(1); opacity: .7; } to { transform: scale(3); opacity: 0; } }
.facts { display: flex; flex-wrap: wrap; gap: 8px 32px; margin: 18px 0 0; padding-top: 16px; border-top: 1px solid var(--line); }
.fact { min-width: 0; }
.fact dt { font-size: 12px; color: var(--muted); }
.fact dd { margin: 0; font-weight: 500; overflow-wrap: anywhere; }
.fact a { color: var(--link); text-decoration: none; }
.fact a:hover { text-decoration: underline; }
.notice { margin: 0 24px 20px; padding: 10px 12px; border-radius: 10px; font-size: 13px; background: var(--hover); color: var(--ink); animation: swap .3s var(--ease); }
.notice[hidden] { display: none; }
.notice.ok { background: var(--ok-soft); color: var(--ok); }
.notice.warn { background: var(--warn-soft); color: var(--warn); }
.notice.error { background: var(--error-soft); color: var(--error); }

.connect-form { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 18px; }
.field { display: grid; gap: 6px; flex: 1 1 320px; }
.field label { font-size: 12px; font-weight: 600; color: var(--muted); }
.input { height: 38px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--sunk); color: var(--ink); font: inherit; font-size: 14px; width: 100%; }
.input:focus { border-color: var(--accent); outline: none; box-shadow: 0 0 0 3px var(--accent-soft); }
.connect-form .btn { align-self: end; height: 38px; padding: 0 18px; }

.code { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin: 18px 0 14px; }
.code .groups { display: inline-flex; flex-wrap: wrap; gap: 8px; font-family: var(--mono); font-size: 30px; font-weight: 600; letter-spacing: .08em; color: var(--coral); }
.code .groups span { padding: 6px 12px; border-radius: 12px; background: var(--coral-soft); border: 1px solid color-mix(in srgb, var(--coral) 25%, transparent); }
.timer { display: flex; align-items: center; gap: 12px; margin-top: 16px; font-size: 13px; color: var(--muted); font-variant-numeric: tabular-nums; }
.track { flex: 1; height: 4px; border-radius: 4px; background: var(--hover); overflow: hidden; }
.track i { display: block; height: 100%; border-radius: inherit; background: var(--coral); transform-origin: left; transition: transform 1s linear; }

.panel { border-radius: 16px; background: var(--panel); border: 1px solid var(--line); box-shadow: var(--shadow); }
.bar { position: sticky; top: 0; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px; background: var(--panel); border-bottom: 1px solid var(--line); border-radius: 16px 16px 0 0; }
.seg { display: inline-flex; padding: 3px; border-radius: 10px; background: var(--hover); }
.seg button { border: 0; background: none; color: var(--muted); font-size: 13px; font-weight: 600; padding: 4px 10px; border-radius: 7px; cursor: pointer; }
.seg button[aria-pressed="true"] { background: var(--panel); color: var(--ink); box-shadow: 0 1px 2px #230c3326; }
.seg .n { margin-left: 5px; font-weight: 500; color: var(--muted); font-variant-numeric: tabular-nums; }
.bar .input { height: 32px; font-size: 13px; width: auto; }
.bar input[type="search"] { flex: 1 1 200px; min-width: 0; }
.pop { position: relative; }
.trigger { display: inline-flex; align-items: center; gap: 8px; cursor: pointer; text-align: left; white-space: nowrap; }
.trigger svg { flex: none; color: var(--muted); }
.trigger .chev { transition: transform .2s var(--ease); }
.trigger[aria-expanded="true"] { border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }
.trigger[aria-expanded="true"] .chev { transform: rotate(180deg); }
.trigger.set { color: var(--accent); font-weight: 600; }
.menu { position: absolute; top: calc(100% + 6px); z-index: 20; background: var(--panel); border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 18px 44px -18px #230c3366; animation: drop .16s var(--ease); }
.menu[hidden] { display: none; }
@keyframes drop { from { opacity: 0; transform: translateY(-4px) scale(.98); } }
.list { right: 0; min-width: 100%; margin: 0; padding: 5px; list-style: none; outline: none; }
.list li { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 7px 10px; border-radius: 8px; cursor: pointer; font-size: 13px; white-space: nowrap; }
.list li:hover, .list li.active { background: var(--hover); }
.list li[aria-selected="true"] { color: var(--accent); font-weight: 600; }
.list li .tick { visibility: hidden; }
.list li[aria-selected="true"] .tick { visibility: visible; }
.calendar { left: 0; width: 280px; padding: 12px; }
.cal-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; font-family: var(--round); font-weight: 700; }
.cal-head button { display: grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 8px; background: none; color: var(--muted); cursor: pointer; }
.cal-head button:hover:not(:disabled) { background: var(--hover); color: var(--ink); }
.cal-head button:disabled { opacity: .3; cursor: default; }
.cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; text-align: center; }
.cal-grid .wd { padding: 4px 0; font-size: 11px; font-weight: 600; color: var(--muted); }
.cal-grid button { height: 34px; border: 0; border-radius: 9px; background: none; color: var(--ink); font-size: 13px; cursor: pointer; font-variant-numeric: tabular-nums; }
.cal-grid button:hover:not(:disabled) { background: var(--hover); }
.cal-grid button.out { color: var(--muted); }
.cal-grid button.today { color: var(--accent); font-weight: 700; box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--accent) 45%, transparent); }
.cal-grid button[aria-pressed="true"] { background: var(--accent); color: var(--accent-ink); font-weight: 700; box-shadow: none; }
.cal-grid button:disabled { opacity: .3; cursor: default; }
.cal-foot { display: flex; justify-content: space-between; margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); }
.link { border: 0; background: none; color: var(--accent); font-size: 13px; font-weight: 600; padding: 4px 8px; border-radius: 7px; cursor: pointer; }
.link:hover { background: var(--accent-soft); }
.live { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--panel); color: var(--muted); font-size: 13px; font-weight: 600; cursor: pointer; }
.live[aria-pressed="true"] { color: var(--ok); border-color: color-mix(in srgb, var(--ok) 40%, transparent); background: var(--ok-soft); }
.live .dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.live[aria-pressed="true"] .dot { animation: blink 1.4s ease-in-out infinite; }
@keyframes blink { 50% { opacity: .25; } }

.tablebar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 12px; padding: 8px 12px; font-size: 13px; color: var(--muted); background: var(--sunk); }
.tablebar.bottom { border-top: 1px solid var(--line); border-radius: 0 0 16px 16px; }
.tablebar[hidden] { display: none; }
.tablebar .range { font-variant-numeric: tabular-nums; }
.pages { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.pages button { min-width: 30px; height: 30px; padding: 0 8px; border: 1px solid transparent; border-radius: 8px; background: none; color: var(--ink); font-size: 13px; cursor: pointer; font-variant-numeric: tabular-nums; }
.pages button:hover:not(:disabled) { background: var(--hover); }
.pages button:disabled { color: var(--muted); cursor: default; opacity: .5; }
.pages button[aria-current="page"] { background: var(--accent); color: var(--accent-ink); opacity: 1; }
.pages .gap { padding: 0 2px; }
.newer { border: 0; background: var(--ok-soft); color: var(--ok); font-size: 13px; font-weight: 600; height: 28px; padding: 0 10px; border-radius: 8px; cursor: pointer; }

.log { min-height: 120px; }
.day { padding: 6px 14px; font-size: 12px; font-weight: 600; color: var(--muted); border-bottom: 1px solid var(--line); }
.day:not(:first-child) { border-top: 1px solid var(--line); }
.row { display: grid; grid-template-columns: 76px 1fr; gap: 12px; padding: 4px 14px 4px 11px; border-left: 3px solid transparent; font-family: var(--mono); font-size: 12.5px; }
.row:hover { background: var(--hover); }
.row time { color: var(--muted); font-variant-numeric: tabular-nums; }
.row .msg { white-space: pre-wrap; overflow-wrap: anywhere; }
.row.warn { border-left-color: var(--warn); }
.row.warn .msg { color: var(--warn); }
.row.error { border-left-color: var(--error); }
.row.error .msg { color: var(--error); }
.row.fresh { animation: fresh 1.4s var(--ease); }
@keyframes fresh { from { background: var(--accent-soft); } }
.empty { padding: 44px 16px; text-align: center; color: var(--muted); }

dialog { width: min(440px, calc(100vw - 32px)); padding: 0; border: 1px solid var(--line); border-radius: 18px; background: var(--panel); color: var(--ink); box-shadow: 0 30px 80px -30px #230c3399; }
dialog[open] { animation: pop .22s var(--ease); }
dialog::backdrop { background: #230c3359; backdrop-filter: blur(3px); }
dialog[open]::backdrop { animation: fade .22s var(--ease); }
@keyframes pop { from { opacity: 0; transform: translateY(6px) scale(.97); } }
@keyframes fade { from { opacity: 0; } }
.dialog-body { position: relative; padding: 22px 48px 8px 22px; }
.dialog-close { position: absolute; top: 14px; right: 14px; display: grid; place-items: center; width: 26px; height: 26px; border: 0; border-radius: 7px; background: none; color: var(--danger); opacity: .75; cursor: pointer; }
.dialog-close:hover { opacity: 1; background: var(--error-soft); }
.dialog-body p { margin: 10px 0 0; color: var(--muted); }
.kbd { display: inline-grid; place-items: center; min-width: 30px; height: 20px; margin-right: -4px; padding: 0 6px; border: 1px solid var(--line); border-bottom-width: 2px; border-radius: 6px; background: var(--sunk); color: var(--muted); font-family: var(--mono); font-size: 11px; font-weight: 600; }
.dialog-actions { display: flex; justify-content: flex-end; gap: 8px; padding: 16px 22px 20px; }

footer { margin-top: 16px; font-size: 12px; color: var(--muted); }
code { font-family: var(--mono); font-size: 12px; }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after, ::backdrop { animation: none !important; transition: none !important; } html { scroll-behavior: auto; } }
@media (max-width: 560px) { .row { grid-template-columns: 1fr; gap: 0; } h1 { font-size: 24px; } .code .groups { font-size: 24px; } }
</style>
</head>
<body>
<div class="wrap">
  <div class="top">
    <div class="brand">${ICON}Berti</div>
    <div class="theme" role="group" aria-label="Theme">
      <button type="button" data-theme="light" aria-label="Light" title="Light"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button>
      <button type="button" data-theme="dark" aria-label="Dark" title="Dark"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/></svg></button>
      <button type="button" data-theme="system" aria-label="Same as my system" title="Same as my system"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/></svg></button>
    </div>
  </div>

  <div class="card" aria-live="polite">
    <section id="view-connected" hidden>
      <div class="head">
        <div class="title">
          <h1 id="machine">This machine</h1>
          <span id="status" class="pill"><span class="dot"></span><span id="status-text">Loading…</span></span>
        </div>
        <div class="actions">
          <button type="button" class="btn tint" id="ping" title="Ask Berto whether this machine is connected and accepted"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12h4l3-8 6 16 3-8h4"/></svg>Ping Berto</button>
          <button type="button" class="btn danger" id="disconnect"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 7 7 9a4 4 0 0 0 0 5.7l2.3 2.3M15 17l2-2a4 4 0 0 0 0-5.7L14.7 7M4 4l16 16"/></svg><span>Disconnect</span></button>
        </div>
      </div>
      <dl class="facts" id="facts"></dl>
    </section>

    <section id="view-connect" hidden>
      <h2 id="connect-title">Connect this machine</h2>
      <p class="lede">It joins your Berto workspace and picks up ticket work. You'll get a code to approve in Berto.</p>
      <form class="connect-form" id="connect-form" novalidate>
        <div class="field">
          <label for="api">Berto address</label>
          <input class="input" id="api" type="url" inputmode="url" autocomplete="url" spellcheck="false" placeholder="http://localhost:3000">
        </div>
        <button type="submit" class="btn primary" id="connect">Connect</button>
      </form>
    </section>

    <section id="view-waiting" hidden>
      <h2>Approve this code in Berto</h2>
      <p class="lede">Open Berto, go to My Machines and enter the code. This page updates by itself once you approve.</p>
      <div class="code">
        <span class="groups" id="code" aria-label="Code"></span>
        <button type="button" class="btn quiet" id="copy">Copy code</button>
      </div>
      <div class="actions">
        <a class="btn primary" id="approve-link" target="_blank" rel="noreferrer noopener">Open Berto to approve</a>
        <button type="button" class="btn" id="cancel-connect">Cancel</button>
      </div>
      <div class="timer"><span id="expires">Expires soon</span><div class="track"><i id="track"></i></div></div>
    </section>

    <p class="notice" id="notice" role="status" hidden></p>
  </div>

  <div class="panel">
    <div class="bar" role="toolbar" aria-label="Filter the log">
      <div class="seg" id="levels">
        <button type="button" data-levels="" aria-pressed="true">All<span class="n" data-count="all"></span></button>
        <button type="button" data-levels="warn,error" aria-pressed="false">Warnings<span class="n" data-count="warn"></span></button>
        <button type="button" data-levels="error" aria-pressed="false">Errors<span class="n" data-count="error"></span></button>
      </div>
      <input type="search" class="input" id="q" placeholder="Search the log" aria-label="Search the log">
      <div class="pop">
        <button type="button" class="input trigger" id="day-btn" aria-haspopup="dialog" aria-expanded="false" aria-controls="cal"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg><span id="day-label">Any day</span><svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
        <div class="menu calendar" id="cal" role="dialog" aria-label="Show one day" hidden>
          <div class="cal-head">
            <button type="button" id="cal-prev" aria-label="Previous month"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button>
            <span id="cal-title" aria-live="polite"></span>
            <button type="button" id="cal-next" aria-label="Next month"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button>
          </div>
          <div class="cal-grid" id="cal-grid"></div>
          <div class="cal-foot"><button type="button" class="link" id="cal-clear">Any day</button><button type="button" class="link" id="cal-today">Today</button></div>
        </div>
      </div>
      <div class="pop">
        <button type="button" class="input trigger" id="per-btn" aria-haspopup="listbox" aria-expanded="false" aria-controls="per-list"><span id="per-label">Show 10</span><svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
        <ul class="menu list" id="per-list" role="listbox" aria-label="Lines per page" tabindex="-1" hidden><li role="option" id="per-10" data-value="10" aria-selected="false">Show 10<svg class="tick" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></li><li role="option" id="per-25" data-value="25" aria-selected="false">Show 25<svg class="tick" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></li><li role="option" id="per-50" data-value="50" aria-selected="false">Show 50<svg class="tick" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></li><li role="option" id="per-100" data-value="100" aria-selected="false">Show 100<svg class="tick" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg></li></ul>
      </div>
      <button type="button" class="live" id="live" aria-pressed="true"><span class="dot"></span>Live</button>
    </div>
    <div class="log" id="log"></div>
    <nav class="tablebar bottom" data-pager aria-label="Pages" hidden></nav>
  </div>

  <footer>Only this computer can open this page. Stop it with Ctrl+C in the terminal where you ran <code>berti open</code>.</footer>
</div>

<dialog id="confirm" aria-labelledby="confirm-title">
  <form method="dialog">
    <div class="dialog-body">
      <button type="submit" class="dialog-close" value="cancel" aria-label="Close" title="Close"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button>
      <h2 id="confirm-title">Disconnect this machine?</h2>
      <p id="confirm-text"></p>
    </div>
    <div class="dialog-actions">
      <button type="submit" class="btn" value="cancel" autofocus aria-keyshortcuts="Escape">Cancel<kbd class="kbd" aria-hidden="true">Esc</kbd></button>
      <button type="submit" class="btn solid-danger" value="disconnect">Disconnect</button>
    </div>
  </form>
</dialog>

<script nonce="${nonce}">
const PER_PAGE = [10, 25, 50, 100];
let perPage = 10;
try { const saved = Number(localStorage.getItem("berti-per-page")); if (PER_PAGE.includes(saved)) perPage = saved; } catch {}
const state = { levels: "", q: "", day: "", live: true, lines: [], page: 1, perPage, total: 0, newer: 0, info: null, pairing: { state: "idle" }, pairingTotal: 0 };
const $ = (id) => document.getElementById(id);
let newestSeen = 0;
let stopped = false;

const STATUS = [
  [/^(● |✓ )?Connected/, "Connected", "ok"],
  [/^Paused/, "Paused", "warn"],
  [/^(Connection lost|Berto refused)/, "Reconnecting", "warn"],
  [/^This machine was removed/, "Removed", "error"],
  [/^Starting/, "Starting", ""],
  [/^Stopped/, "Stopped", ""],
];

async function call(path, body) {
  const init = body === undefined
    ? { headers: { Accept: "application/json" } }
    : { method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" }, body: JSON.stringify(body) };
  const res = await fetch(path, init);
  if (res.status === 401) throw new Error("expired");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.message || "Something went wrong."), { shown: true });
  return data;
}

function notice(text, tone = "") {
  const n = $("notice");
  n.hidden = !text; n.className = "notice " + tone; n.textContent = text || "";
}

/* machine card */

function show(view) {
  for (const id of ["view-connected", "view-connect", "view-waiting"]) {
    const hide = id !== view;
    if ($(id).hidden !== hide) $(id).hidden = hide;
  }
}

function renderCard() {
  const info = state.info, pairing = state.pairing;
  if (!info || stopped) return;
  if (pairing.state === "waiting") return renderWaiting(pairing);
  if (!info.connected) {
    show("view-connect");
    const field = $("api");
    if (!field.value) field.value = info.default_api || "";
    $("connect-title").textContent = "Connect " + info.machine;
    return;
  }
  show("view-connected");
  $("machine").textContent = info.machine;
  const facts = [["Workspace", info.workspace], ["Signed in as", info.user], ["Berto", info.api, true], ["Starts at login", info.autostart], ["Version", info.version + " on Node " + info.node]];
  $("facts").replaceChildren(...facts.filter(([, value]) => value).map(([label, value, link]) => {
    const wrap = document.createElement("div"); wrap.className = "fact";
    const dt = document.createElement("dt"); dt.textContent = label;
    const dd = document.createElement("dd");
    if (link && (value.startsWith("https://") || value.startsWith("http://"))) {
      const a = document.createElement("a");
      a.href = value; a.target = "_blank"; a.rel = "noreferrer noopener"; a.textContent = value;
      dd.append(a);
    } else {
      dd.textContent = value;
    }
    wrap.append(dt, dd); return wrap;
  }));
  const last = info.last ? info.last.message : "";
  const match = STATUS.find(([re]) => re.test(last));
  $("status").className = "pill " + (match ? match[2] : "");
  $("status-text").textContent = match ? match[1] : "No activity yet";
}

function renderWaiting(p) {
  show("view-waiting");
  if ($("code").dataset.code !== p.code) {
    $("code").dataset.code = p.code || "";
    $("code").replaceChildren(...(p.code || "").split("-").map((part) => { const s = document.createElement("span"); s.textContent = part; return s; }));
    $("code").setAttribute("aria-label", "Code " + (p.code || ""));
  }
  if (p.url && (p.url.startsWith("https://") || p.url.startsWith("http://"))) $("approve-link").href = p.url;
  tick();
}

function tick() {
  const p = state.pairing;
  if (p.state !== "waiting" || !p.expires_at) return;
  const left = Math.max(0, new Date(p.expires_at) - Date.now());
  if (!state.pairingTotal) state.pairingTotal = left || 1;
  const m = Math.floor(left / 60000), s = Math.floor((left % 60000) / 1000);
  $("expires").textContent = left ? "Expires in " + m + ":" + String(s).padStart(2, "0") : "Code expired";
  $("track").style.transform = "scaleX(" + Math.min(1, left / state.pairingTotal) + ")";
}

async function info() {
  const data = await call("/api/info");
  state.info = data;
  document.title = data.machine + " – Berti";
  const c = data.counts;
  document.querySelector('[data-count="all"]').textContent = c.info + c.warn + c.error;
  document.querySelector('[data-count="warn"]').textContent = c.warn + c.error;
  document.querySelector('[data-count="error"]').textContent = c.error;
  renderCard();
}

async function pairingStatus() {
  const before = state.pairing.state;
  state.pairing = await call("/api/connect");
  if (before === "waiting" && state.pairing.state !== "waiting") {
    state.pairingTotal = 0;
    if (state.pairing.state === "connected") notice(state.pairing.message, "ok");
    else if (state.pairing.state === "failed") notice(state.pairing.message, "error");
    await info();
    load().catch(onError);
  }
  renderCard();
}

$("connect-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const api = $("api").value.trim();
  if (!api) { notice("Type Berto's address first, like http://localhost:3000.", "warn"); $("api").focus(); return; }
  const button = $("connect");
  button.disabled = true; button.textContent = "Getting a code…"; notice("");
  try {
    state.pairing = await call("/api/connect", { api });
    state.pairingTotal = 0;
    renderCard();
    load().catch(onError);
  } catch (err) {
    if (err.message === "expired") return expired();
    notice(err.message, "error");
  } finally {
    button.disabled = false; button.textContent = "Connect";
  }
});

$("cancel-connect").addEventListener("click", async () => {
  try {
    state.pairing = await call("/api/connect/cancel", {});
    notice(state.pairing.message || "");
    renderCard(); load().catch(onError);
  } catch (err) { if (err.message === "expired") expired(); else notice(err.message, "error"); }
});

$("copy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(state.pairing.code || ""); $("copy").textContent = "Copied"; }
  catch { $("copy").textContent = "Select it to copy"; }
  setTimeout(() => { $("copy").textContent = "Copy code"; }, 1600);
});

$("ping").addEventListener("click", async () => {
  const button = $("ping");
  button.disabled = true; notice("Asking Berto…");
  try {
    const data = await call("/api/ping", {});
    notice(data.message, data.state === "accepted" ? "ok" : data.state === "removed" ? "error" : "warn");
    info().catch(() => {}); load().catch(() => {});
  } catch (err) {
    if (err.message === "expired") return expired();
    notice(err.shown ? err.message : "Couldn't reach this page's runner. Is berti open still running?", "error");
  } finally {
    button.disabled = false;
  }
});

$("disconnect").addEventListener("click", () => {
  const info = state.info;
  $("confirm-title").textContent = "Disconnect " + info.machine + "?";
  $("confirm-text").textContent = "Berto removes it from " + (info.workspace || "your workspace") + " and it stops taking tickets. Its key is deleted from this computer and it no longer starts at login. You can connect it again with a new code.";
  $("confirm").returnValue = "";
  $("confirm").showModal();
});

$("confirm").addEventListener("close", async () => {
  if ($("confirm").returnValue !== "disconnect") return;
  const button = $("disconnect"), label = button.querySelector("span");
  button.disabled = true; label.textContent = "Disconnecting…";
  try {
    const data = await call("/api/disconnect", { confirm: "disconnect" });
    notice(data.message, data.message.includes("wasn't told") ? "warn" : "ok");
    await info(); load().catch(onError);
  } catch (err) {
    if (err.message === "expired") return expired();
    notice(err.message, "error");
  } finally {
    button.disabled = false; label.textContent = "Disconnect";
  }
});

/* log */

function filters() {
  const p = new URLSearchParams();
  if (state.levels) p.set("levels", state.levels);
  if (state.q) p.set("q", state.q);
  if (state.day) {
    const from = new Date(state.day + "T00:00:00");
    const to = new Date(from); to.setDate(to.getDate() + 1);
    p.set("from", from.toISOString()); p.set("to", to.toISOString());
  }
  return p;
}

function dayLabel(d) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const that = new Date(d); that.setHours(0, 0, 0, 0);
  const diff = Math.round((today - that) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  return that.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short", year: that.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

function render(freshIds = new Set()) {
  const log = $("log");
  log.replaceChildren();
  if (!state.lines.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = state.q || state.levels || state.day ? "Nothing matches these filters. Clear the search or pick All." : "No log lines yet. They appear once the runner starts.";
    log.append(empty);
    return;
  }
  let lastDay = "";
  for (const line of state.lines) {
    const at = new Date(line.at);
    const day = at.toDateString();
    if (day !== lastDay) {
      const head = document.createElement("div");
      head.className = "day";
      head.textContent = dayLabel(at);
      log.append(head);
      lastDay = day;
    }
    const row = document.createElement("div");
    row.className = "row " + line.level + (freshIds.has(line.id) ? " fresh" : "");
    const time = document.createElement("time");
    time.dateTime = line.at;
    time.textContent = at.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
    const msg = document.createElement("span");
    msg.className = "msg";
    msg.textContent = line.message;
    row.append(time, msg);
    log.append(row);
  }
}

function pageList(current, last) {
  const pages = new Set([1, last, current - 1, current, current + 1]);
  if (current <= 3) [2, 3, 4].forEach((n) => pages.add(n));
  if (current >= last - 2) [last - 1, last - 2, last - 3].forEach((n) => pages.add(n));
  return [...pages].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
}

function pagerContents() {
  const last = Math.max(1, Math.ceil(state.total / state.perPage));
  const first = (state.page - 1) * state.perPage + 1;
  const left = document.createElement("div"); left.className = "pages";
  const range = document.createElement("span"); range.className = "range";
  range.textContent = state.total
    ? "Showing " + first.toLocaleString() + "–" + (first + state.lines.length - 1).toLocaleString() + " of " + state.total.toLocaleString() + (state.total === 1 ? " line" : " lines")
    : "0 lines";
  left.append(range);
  if (state.page > 1 && state.newer > 0) {
    const newer = document.createElement("button");
    newer.type = "button"; newer.className = "newer";
    newer.textContent = state.newer === 1 ? "1 new line. Show newest" : state.newer + " new lines. Show newest";
    newer.addEventListener("click", () => goTo(1));
    left.append(newer);
  }
  const button = (label, page, aria) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = label;
    if (aria) b.setAttribute("aria-label", aria);
    else if (page === state.page) b.setAttribute("aria-current", "page");
    b.disabled = page < 1 || page > last || page === state.page;
    b.addEventListener("click", () => goTo(page));
    return b;
  };
  const pages = document.createElement("div"); pages.className = "pages";
  pages.append(button("‹", state.page - 1, "Newer lines"));
  let previous = 0;
  for (const n of pageList(state.page, last)) {
    if (n - previous > 1) { const gap = document.createElement("span"); gap.className = "gap"; gap.textContent = "…"; pages.append(gap); }
    pages.append(button(String(n), n));
    previous = n;
  }
  pages.append(button("›", state.page + 1, "Older lines"));
  return [left, pages];
}

function renderPager() {
  document.querySelectorAll("[data-pager]").forEach((bar) => {
    bar.hidden = state.total === 0;
    bar.replaceChildren(...pagerContents());
  });
}

function goTo(page) {
  state.page = page;
  load().then(() => document.querySelector(".panel").scrollIntoView({ block: "start" })).catch(onError);
}

async function load(freshIds) {
  const p = filters(); p.set("page", String(state.page)); p.set("per_page", String(state.perPage));
  const data = await call("/api/logs?" + p);
  const last = Math.max(1, Math.ceil(data.total / state.perPage));
  if (state.page > last) { state.page = last; return load(freshIds); }
  state.lines = data.lines; state.total = data.total;
  if (state.page === 1) { state.newer = 0; if (data.lines.length) newestSeen = Math.max(newestSeen, data.lines[0].id); }
  render(freshIds); renderPager();
}

async function poll() {
  if (!state.live || state.day) return;
  const p = filters(); p.set("per_page", "200");
  if (newestSeen) p.set("after_id", String(newestSeen));
  const data = await call("/api/logs?" + p);
  if (!data.lines.length) return;
  if (state.page === 1) {
    await load(new Set(data.lines.map((l) => l.id)));
  } else {
    state.newer += data.lines.length; newestSeen = data.lines[0].id; state.total = data.total;
    renderPager();
  }
}

function expired() {
  if (stopped) return;
  stopped = true;
  clearInterval(timer); clearInterval(clock);
  show("view-connected");
  $("status").className = "pill error";
  $("status-text").textContent = "Page closed";
  notice("This page stopped. Run berti open again for a fresh link.", "error");
  const empty = document.createElement("div");
  empty.className = "empty";
  empty.textContent = "This page stopped. Run berti open again for a fresh link.";
  $("log").replaceChildren(empty);
}

function onError(err) {
  if (err && (err.message === "expired" || err instanceof TypeError)) expired();
}

/* controls */

function applyTheme(choice) {
  if (choice === "light" || choice === "dark") document.documentElement.dataset.theme = choice;
  else delete document.documentElement.dataset.theme;
  document.querySelectorAll(".theme button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.theme === choice)));
  try { if (choice === "system") localStorage.removeItem("berti-theme"); else localStorage.setItem("berti-theme", choice); } catch {}
}
applyTheme(document.documentElement.dataset.theme || "system");
document.querySelectorAll(".theme button").forEach((b) => b.addEventListener("click", () => applyTheme(b.dataset.theme)));

document.querySelectorAll("#levels button").forEach((button) => button.addEventListener("click", () => {
  document.querySelectorAll("#levels button").forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
  state.levels = button.dataset.levels; state.page = 1; load().catch(onError);
}));
let typing;
$("q").addEventListener("input", (e) => { clearTimeout(typing); typing = setTimeout(() => { state.q = e.target.value.trim(); state.page = 1; load().catch(onError); }, 250); });
/* menus: one open at a time, closed by Escape or a click outside */

function closeMenus(except) {
  for (const [button, menu] of [["day-btn", "cal"], ["per-btn", "per-list"]]) {
    if (menu === except) continue;
    $(menu).hidden = true; $(button).setAttribute("aria-expanded", "false");
  }
}
document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".pop")) closeMenus(); });
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("cal").hidden) { closeMenus(); $("day-btn").focus(); }
  else if (!$("per-list").hidden) { closeMenus(); $("per-btn").focus(); }
});

/* Show N */

function setPerPage(value) {
  const first = (state.page - 1) * state.perPage;
  state.perPage = value; state.page = Math.floor(first / value) + 1;
  $("per-label").textContent = "Show " + value;
  document.querySelectorAll("#per-list li").forEach((li) => li.setAttribute("aria-selected", String(Number(li.dataset.value) === value)));
  try { localStorage.setItem("berti-per-page", String(value)); } catch {}
}
function activeOption(li) {
  document.querySelectorAll("#per-list li").forEach((o) => o.classList.toggle("active", o === li));
  $("per-list").setAttribute("aria-activedescendant", li.id);
}
setPerPage(perPage);
$("per-btn").addEventListener("click", () => {
  const open = $("per-list").hidden;
  closeMenus("per-list");
  $("per-list").hidden = !open; $("per-btn").setAttribute("aria-expanded", String(open));
  if (open) { activeOption($("per-" + state.perPage)); $("per-list").focus(); }
});
function choosePerPage(li) {
  closeMenus(); $("per-btn").focus();
  if (Number(li.dataset.value) === state.perPage) return;
  setPerPage(Number(li.dataset.value)); load().catch(onError);
}
document.querySelectorAll("#per-list li").forEach((li) => {
  li.addEventListener("click", () => choosePerPage(li));
  li.addEventListener("pointermove", () => activeOption(li));
});
$("per-list").addEventListener("keydown", (e) => {
  const items = [...document.querySelectorAll("#per-list li")];
  const at = Math.max(0, items.findIndex((li) => li.classList.contains("active")));
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); activeOption(items[(at + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length]); }
  else if (e.key === "Home" || e.key === "End") { e.preventDefault(); activeOption(items[e.key === "Home" ? 0 : items.length - 1]); }
  else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choosePerPage(items[at]); }
  else if (e.key === "Tab") closeMenus();
});

/* Show one day */

const iso = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const fromIso = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const cal = { month: new Date(new Date().getFullYear(), new Date().getMonth(), 1) };
const WEEKDAYS = [...Array(7)].map((_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(undefined, { weekday: "narrow" }));

function renderCal(focusIso) {
  const today = iso(new Date());
  const month = cal.month;
  $("cal-title").textContent = month.toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const thisMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  $("cal-next").disabled = month >= thisMonth;
  const start = new Date(month); start.setDate(1 - ((month.getDay() + 6) % 7));
  const cells = WEEKDAYS.map((w) => { const s = document.createElement("span"); s.className = "wd"; s.textContent = w; s.setAttribute("aria-hidden", "true"); return s; });
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const key = iso(d);
    const b = document.createElement("button");
    b.type = "button"; b.textContent = d.getDate(); b.dataset.date = key;
    b.setAttribute("aria-label", d.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
    if (d.getMonth() !== month.getMonth()) b.classList.add("out");
    if (key === today) b.classList.add("today");
    b.setAttribute("aria-pressed", String(key === state.day));
    b.disabled = key > today;
    b.tabIndex = key === (focusIso || state.day || today) ? 0 : -1;
    b.addEventListener("click", () => pickDay(key));
    cells.push(b);
  }
  $("cal-grid").replaceChildren(...cells);
  if (focusIso) $("cal-grid").querySelector('[data-date="' + focusIso + '"]')?.focus();
}

function pickDay(key) {
  state.day = key; state.page = 1;
  $("day-label").textContent = key ? fromIso(key).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) : "Any day";
  $("day-btn").classList.toggle("set", Boolean(key));
  closeMenus(); $("day-btn").focus();
  load().catch(onError);
}

$("day-btn").addEventListener("click", () => {
  const open = $("cal").hidden;
  closeMenus("cal");
  $("cal").hidden = !open; $("day-btn").setAttribute("aria-expanded", String(open));
  if (open) {
    const focus = state.day || iso(new Date());
    cal.month = new Date(fromIso(focus).getFullYear(), fromIso(focus).getMonth(), 1);
    renderCal(focus);
    const menu = $("cal");
    menu.style.left = "";
    const overflow = menu.getBoundingClientRect().right - (document.documentElement.clientWidth - 8);
    if (overflow > 0) menu.style.left = -overflow + "px";
  }
});
$("cal-prev").addEventListener("click", () => { cal.month.setMonth(cal.month.getMonth() - 1); renderCal(); });
$("cal-next").addEventListener("click", () => { cal.month.setMonth(cal.month.getMonth() + 1); renderCal(); });
$("cal-clear").addEventListener("click", () => pickDay(""));
$("cal-today").addEventListener("click", () => pickDay(iso(new Date())));
$("cal-grid").addEventListener("keydown", (e) => {
  const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
  if (!(e.key in steps) || !e.target.dataset.date) return;
  e.preventDefault();
  const d = fromIso(e.target.dataset.date); d.setDate(d.getDate() + steps[e.key]);
  if (iso(d) > iso(new Date())) return;
  cal.month = new Date(d.getFullYear(), d.getMonth(), 1);
  renderCal(iso(d));
});
$("live").addEventListener("click", (e) => { state.live = !state.live; e.currentTarget.setAttribute("aria-pressed", String(state.live)); });

const timer = setInterval(() => {
  const jobs = [poll(), info()];
  if (state.pairing.state === "waiting") jobs.push(pairingStatus());
  Promise.all(jobs).catch(onError);
}, 2500);
const clock = setInterval(tick, 1000);
Promise.all([info(), pairingStatus(), load()]).catch(onError);
</script>
</body>
</html>`;
}
