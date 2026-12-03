// Writes the README's animated "How it works" diagram as docs/how-it-works-{light,dark}.svg. Run: node scripts/build-diagram.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(dirname(fileURLToPath(import.meta.url)), "..", "docs");

// Each party has its own hue and every message takes its sender's, so who talks to whom reads at a glance.
const THEMES = {
  light: {
    panel: "#ffffff",
    panelStroke: "#d0d7de",
    band: "#f6f8fa",
    bandLabel: "#59636e",
    text: "#1f2328",
    muted: "#59636e",
    badgeText: "#ffffff",
    runner: { ink: "#0f766e", tint: "#ccfbf1" },
    berto: { ink: "#6d28d9", tint: "#ede9fe" },
    you: { ink: "#be185d", tint: "#fce7f3" },
    online: { ink: "#15803d", tint: "#dcfce7" },
  },
  dark: {
    panel: "#0d1117",
    panelStroke: "#30363d",
    band: "#161b22",
    bandLabel: "#9198a1",
    text: "#f0f6fc",
    muted: "#9198a1",
    badgeText: "#0d1117",
    runner: { ink: "#2dd4bf", tint: "#0b2e2b" },
    berto: { ink: "#a78bfa", tint: "#231b3d" },
    you: { ink: "#f472b6", tint: "#3a1529" },
    online: { ink: "#4ade80", tint: "#0f2d1a" },
  },
};

/** @typedef {"runner" | "berto" | "you"} Party */

const WIDTH = 940;
/** @type {{ key: Party, x: number, label: string, sub: string, icon: string }[]} */
const LANES = [
  {
    key: "runner",
    x: 220,
    label: "Berti",
    sub: "your machine",
    // a laptop
    icon: `<rect x="-8" y="-7" width="16" height="11" rx="1.5"/><path d="M-11 7h22"/>`,
  },
  {
    key: "berto",
    x: 590,
    label: "Ticket board",
    sub: "your workspace",
    // a ticket board: three columns
    icon: `<rect x="-9" y="-8" width="5" height="16" rx="1"/><rect x="-2.5" y="-8" width="5" height="11" rx="1"/><rect x="4" y="-8" width="5" height="7" rx="1"/>`,
  },
  {
    key: "you",
    x: 818,
    label: "You",
    sub: "in the browser",
    // a person
    icon: `<circle cx="0" cy="-4" r="4"/><path d="M-8 9c0-5 3.5-7 8-7s8 2 8 7"/>`,
  },
];
const X = Object.fromEntries(LANES.map((lane) => [lane.key, lane.x]));

/** @type {{ from: Party, to: Party, text: string, reply?: boolean }[]} */
const MESSAGES = [
  { from: "runner", to: "berto", text: "Start pairing" },
  { from: "berto", to: "runner", text: "Code KQ7M-4XPD-9TRH", reply: true },
  { from: "you", to: "berto", text: "Type the code, approve" },
  { from: "runner", to: "berto", text: "Ask for the key, every 5 s" },
  { from: "berto", to: "runner", text: "Machine key, given once", reply: true },
  { from: "runner", to: "berto", text: "Heartbeat every 30 s" },
  { from: "berto", to: "runner", text: "Work, or “paused” / “removed”", reply: true },
];
const PAIRING_STEPS = 5; // the rest happen while connected

const CYCLE = 14; // seconds per loop
const HOLD = 1.4; // the loop opens on the finished diagram, so a viewer that shows only the first frame gets all of it
const FADE = 0.5;
const RESET = HOLD + FADE; // everything is hidden by now and the build starts over
const FIRST = RESET + 0.4;
const GAP = 1.25;
const TRAVEL = 0.7;

const HEADER_Y = 24;
const TOP = 160; // first message row
const STEP = 58;
const BAND_GAP = 46; // extra room between the two phases for the second band's label
/** @param {number} i */
const rowY = (i) => TOP + i * STEP + (i >= PAIRING_STEPS ? BAND_GAP : 0);
const LAST_Y = rowY(MESSAGES.length - 1);
const ONLINE_Y = LAST_Y + 56;
const HEIGHT = ONLINE_Y + 44;
const ONLINE_AT = FIRST + MESSAGES.length * GAP + 0.2;

/** @param {number} seconds */
const at = (seconds) => +(seconds / CYCLE).toFixed(4);
const BEFORE_RESET = [at(RESET - 0.02), at(RESET - 0.01)];
/** @param {...number} points */
const times = (...points) => points.join(";");
const loop = `dur="${CYCLE}s" repeatCount="indefinite"`;

// SMIL, not CSS animations: GitHub shows README images in <img>, where CSS animations don't run but <animate> does.
// Every element's own attributes are its finished state, so a viewer without SMIL still gets the whole diagram.
/** @param {number} from @param {number} to */
function appear(from, to) {
  return `<animate attributeName="opacity" values="1;1;0;0;1;1" keyTimes="${times(0, ...BEFORE_RESET, at(from), at(to), 1)}" ${loop}/>`;
}

/** @param {number} x @param {number} y @param {boolean} pointsLeft @param {string} color */
function arrowHead(x, y, pointsLeft, color) {
  const back = pointsLeft ? x + 11 : x - 11;
  return `<polygon points="${x},${y} ${back},${y - 6} ${back},${y + 6}" fill="${color}"/>`;
}

/** @param {typeof THEMES.light} theme */
function svg(theme) {
  const font = `font-family="-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif"`;
  const bandLeft = 20;
  const bandWidth = WIDTH - 40;
  const pairingTop = TOP - 50;
  const pairingBottom = rowY(PAIRING_STEPS - 1) + 22;
  const connectedTop = pairingBottom + 14;
  const connectedBottom = HEIGHT - 20;

  /** @param {number} top @param {number} bottom @param {string} title */
  const band = (top, bottom, title) => `
  <rect x="${bandLeft}" y="${top}" width="${bandWidth}" height="${bottom - top}" rx="12" fill="${theme.band}"/>
  <text x="${bandLeft + 16}" y="${top + 22}" font-size="12" font-weight="600" fill="${theme.bandLabel}">${title}</text>`;

  const lanes = LANES.map((lane) => {
    const color = theme[lane.key];
    const left = lane.x - 100;
    return `
  <line x1="${lane.x}" y1="${HEADER_Y + 64}" x2="${lane.x}" y2="${HEIGHT - 28}" stroke="${color.ink}" stroke-opacity="0.45" stroke-width="1.5" stroke-dasharray="1 6" stroke-linecap="round"/>
  <rect x="${left}" y="${HEADER_Y}" width="200" height="58" rx="12" fill="${theme.panel}" stroke="${color.ink}" stroke-opacity="0.55" stroke-width="1.5"/>
  <rect x="${left + 12}" y="${HEADER_Y + 12}" width="34" height="34" rx="9" fill="${color.tint}"/>
  <g transform="translate(${left + 29} ${HEADER_Y + 29})" fill="none" stroke="${color.ink}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${lane.icon}</g>
  <text x="${left + 58}" y="${HEADER_Y + 26}" font-size="15" font-weight="700" fill="${theme.text}">${lane.label}</text>
  <text x="${left + 58}" y="${HEADER_Y + 44}" font-size="12" fill="${theme.muted}">${lane.sub}</text>`;
  }).join("");

  const messages = MESSAGES.map((message, i) => {
    const y = rowY(i);
    const ink = theme[message.from].ink;
    const from = X[message.from];
    const to = X[message.to];
    const left = to < from;
    const startX = left ? from - 12 : from + 12; // the arrow leaves the numbered dot's edge
    const tip = left ? to + 4 : to - 4;
    const start = FIRST + i * GAP;
    const end = start + TRAVEL;
    const dash = message.reply ? ` stroke-dasharray="7 6"` : "";
    const packet = (/** @type {number} */ r, /** @type {number} */ peak) => `
  <circle cx="${startX}" cy="${y}" r="${r}" fill="${ink}" opacity="0">
    <animate attributeName="cx" values="${startX};${startX};${tip};${tip}" keyTimes="${times(0, at(start), at(end), 1)}" ${loop}/>
    <animate attributeName="opacity" values="0;0;${peak};${peak};0;0" keyTimes="${times(0, at(start), at(start + 0.05), at(end), at(end + 0.2), 1)}" ${loop}/>
  </circle>`;
    return `
  <text x="${(from + to) / 2}" y="${y - 11}" text-anchor="middle" font-size="13" font-weight="500" fill="${theme.text}">${message.text}${appear(start, start + 0.3)}</text>
  <line x1="${startX}" y1="${y}" x2="${tip}" y2="${y}" stroke="${ink}" stroke-width="2.2"${dash}>
    <animate attributeName="x2" values="${tip};${tip};${startX};${startX};${tip};${tip}" keyTimes="${times(0, ...BEFORE_RESET, at(start), at(end), 1)}" ${loop}/>${appear(start, start + 0.05)}
  </line>
  <g>${arrowHead(tip, y, left, ink)}${appear(end - 0.05, end)}</g>
  <g>${appear(start - 0.1, start)}
    <circle cx="${from}" cy="${y}" r="11" fill="${ink}"/>
    <text x="${from}" y="${y + 4.5}" text-anchor="middle" font-size="12" font-weight="700" fill="${theme.badgeText}">${i + 1}</text>
  </g>${packet(11, 0.25)}${packet(5, 1)}`;
  }).join("");

  const x = X.runner;
  const online = `
  <g>${appear(ONLINE_AT, ONLINE_AT + 0.3)}
    <rect x="${x - 54}" y="${ONLINE_Y - 16}" width="108" height="32" rx="16" fill="${theme.online.tint}" stroke="${theme.online.ink}" stroke-width="1.4"/>
    <circle cx="${x - 32}" cy="${ONLINE_Y}" r="5" fill="${theme.online.ink}">
      <animate attributeName="r" values="5;13" dur="1.6s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="0.6;0" dur="1.6s" repeatCount="indefinite"/>
    </circle>
    <circle cx="${x - 32}" cy="${ONLINE_Y}" r="5" fill="${theme.online.ink}"/>
    <text x="${x + 8}" y="${ONLINE_Y + 5}" text-anchor="middle" font-size="14" font-weight="700" fill="${theme.online.ink}">Online</text>
  </g>`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}" viewBox="0 0 ${WIDTH} ${HEIGHT}" ${font} role="img" aria-label="Pairing, once: Berti starts pairing, the ticket board returns a code, you type the code and approve it in the browser, Berti asks for its key and gets it once. Connected, always on: Berti sends a heartbeat every 30 seconds and the ticket board sends work, or tells it it is paused or removed. The machine shows as Online.">
  <rect x="0.75" y="0.75" width="${WIDTH - 1.5}" height="${HEIGHT - 1.5}" rx="16" fill="${theme.panel}" stroke="${theme.panelStroke}" stroke-width="1.5"/>${band(pairingTop, pairingBottom, "Pairing · once")}${band(connectedTop, connectedBottom, "Connected · always on")}${lanes}
  <g>
    <animate attributeName="opacity" values="1;1;0;1;1" keyTimes="${times(0, at(HOLD), at(RESET), at(RESET + 0.01), 1)}" ${loop}/>${messages}${online}
  </g>
</svg>
`;
}

mkdirSync(out, { recursive: true });
for (const [name, theme] of Object.entries(THEMES)) {
  writeFileSync(join(out, `how-it-works-${name}.svg`), svg(theme));
}
console.log("Wrote docs/how-it-works-light.svg and docs/how-it-works-dark.svg");
