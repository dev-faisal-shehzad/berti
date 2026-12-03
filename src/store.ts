import { chmodSync, closeSync, mkdirSync, openSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";

export type Level = "info" | "warn" | "error";
export const LEVELS: Level[] = ["info", "warn", "error"];

export interface LogLine {
  id: number;
  at: string;
  level: Level;
  message: string;
}

export interface ListQuery {
  limit?: number;
  offset?: number;
  beforeId?: number;
  afterId?: number;
  levels?: Level[];
  q?: string;
  from?: string;
  to?: string;
}

const KEEP_DAYS = 30;
const KEEP_LINES = 100_000;
const PRUNE_EVERY = 500;
const MAX_LIMIT = 500;

/** Loads node:sqlite without the "experimental" warning Node prints for it, which would land in every log. */
function sqlite(): typeof import("node:sqlite") {
  const emit = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    if (String(warning).includes("SQLite")) return;
    return (emit as (...args: unknown[]) => void).call(process, warning, ...rest);
  }) as typeof process.emitWarning;
  try {
    return createRequire(import.meta.url)("node:sqlite");
  } finally {
    process.emitWarning = emit;
  }
}

/** The machine's own history in <config dir>/runner.db: log lines now, settings later. */
export class Store {
  private added = 0;

  constructor(private readonly db: DatabaseSync) {
    db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA busy_timeout = 2000;
      CREATE TABLE IF NOT EXISTS logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at TEXT NOT NULL,
        level TEXT NOT NULL,
        message TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS logs_at ON logs (at);
    `);
  }

  add(level: Level, message: string, at: Date = new Date()): void {
    this.db.prepare("INSERT INTO logs (at, level, message) VALUES (?, ?, ?)").run(at.toISOString(), level, message);
    if (++this.added % PRUNE_EVERY === 0) this.prune();
  }

  /** Newest first. `total` counts every line the filters match; `more` says whether older ones follow this page. */
  list(query: ListQuery): { lines: LogLine[]; more: boolean; total: number } {
    const where: string[] = [];
    const args: (string | number)[] = [];
    const levels = (query.levels ?? []).filter((level) => LEVELS.includes(level));
    if (levels.length) {
      where.push(`level IN (${levels.map(() => "?").join(", ")})`);
      args.push(...levels);
    }
    if (query.q?.trim()) {
      where.push("message LIKE ? ESCAPE '\\'");
      args.push(`%${query.q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    }
    if (query.from) {
      where.push("at >= ?");
      args.push(new Date(query.from).toISOString());
    }
    if (query.to) {
      where.push("at < ?");
      args.push(new Date(query.to).toISOString());
    }
    const filtered = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const { n: total } = this.db.prepare(`SELECT COUNT(*) AS n FROM logs ${filtered}`).get(...args) as { n: number };
    if (query.beforeId) {
      where.push("id < ?");
      args.push(query.beforeId);
    }
    if (query.afterId) {
      where.push("id > ?");
      args.push(query.afterId);
    }
    const limit = Math.min(Math.max(query.limit ?? 200, 1), MAX_LIMIT);
    const offset = Math.max(query.offset ?? 0, 0);
    const sql = `SELECT id, at, level, message FROM logs ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY id DESC LIMIT ? OFFSET ?`;
    const rows = this.db.prepare(sql).all(...args, limit + 1, offset) as unknown as LogLine[];
    return { lines: rows.slice(0, limit), more: rows.length > limit, total };
  }

  /** The newest line starting with one of the prefixes: what the runner last said about its connection. */
  lastStartingWith(prefixes: string[]): LogLine | null {
    if (!prefixes.length) return null;
    const sql = `SELECT id, at, level, message FROM logs WHERE ${prefixes.map(() => "substr(message, 1, length(?)) = ?").join(" OR ")}
      ORDER BY id DESC LIMIT 1`;
    const args = prefixes.flatMap((prefix) => [prefix, prefix]);
    return (this.db.prepare(sql).get(...args) as LogLine | undefined) ?? null;
  }

  counts(): Record<Level, number> {
    const result: Record<Level, number> = { info: 0, warn: 0, error: 0 };
    const rows = this.db.prepare("SELECT level, COUNT(*) AS n FROM logs GROUP BY level").all() as {
      level: Level;
      n: number;
    }[];
    for (const row of rows) if (row.level in result) result[row.level] = row.n;
    return result;
  }

  /** Drops lines older than 30 days, then the oldest past the cap. */
  prune(now: Date = new Date(), keepLines = KEEP_LINES): void {
    const cutoff = new Date(now.getTime() - KEEP_DAYS * 86_400_000).toISOString();
    this.db.prepare("DELETE FROM logs WHERE at < ?").run(cutoff);
    this.db
      .prepare("DELETE FROM logs WHERE id <= (SELECT id FROM logs ORDER BY id DESC LIMIT 1 OFFSET ?)")
      .run(keepLines);
  }

  close(): void {
    this.db.close();
  }
}

export const storePath = (dir: string) => join(dir, "runner.db");

/** Opens the store, or null when this Node or this folder can't hold one (the caller falls back to the text log). */
export function openStore(dir: string): Store | null {
  try {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    const path = storePath(dir);
    // Private to this user, like the old log file; SQLite gives its -wal and -shm files the same mode.
    closeSync(openSync(path, "a", 0o600));
    chmodSync(path, 0o600);
    const store = new Store(new (sqlite().DatabaseSync)(path));
    store.prune();
    return store;
  } catch {
    return null;
  }
}
