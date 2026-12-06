import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const registrationDurationMs = 10 * 24 * 60 * 60 * 1000;

export function openDatabase() {
  const path = process.env.DATABASE_PATH ?? './data/santa.sqlite';
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const database = new DatabaseSync(path);
  try {
    database.exec('PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
    transaction(database, () => {
      const version = database.prepare('PRAGMA user_version').get()?.user_version;
      if (version === 0) {
        database.exec(`
          CREATE TABLE event (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            closes_at INTEGER NOT NULL,
            outcome TEXT CHECK (outcome IN ('drawn', 'insufficient')),
            average_budget INTEGER,
            code_seed TEXT NOT NULL
          ) STRICT;

          CREATE TABLE participant (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            name_key TEXT NOT NULL,
            wishes TEXT NOT NULL,
            budget INTEGER NOT NULL CHECK (budget BETWEEN 500 AND 1500 AND budget % 50 = 0),
            code_hash TEXT NOT NULL UNIQUE,
            submission_hash TEXT NOT NULL UNIQUE,
            original_payload_hash TEXT NOT NULL
          ) STRICT;

          CREATE TABLE assignment (
            giver_id INTEGER PRIMARY KEY REFERENCES participant(id),
            recipient_id INTEGER NOT NULL UNIQUE REFERENCES participant(id),
            CHECK (giver_id <> recipient_id)
          ) STRICT;

          PRAGMA user_version = 1;
        `);
      } else if (version !== 1 && version !== 2 && version !== 3) {
        throw new Error('Unsupported SQLite schema version.');
      }
      if (version === 0 || version === 1) {
        database.exec(`
          ALTER TABLE participant ADD COLUMN gift_url TEXT NOT NULL DEFAULT '';
          PRAGMA user_version = 2;
        `);
      }
      if (version === 0 || version === 1 || version === 2) {
        database.exec(`
          ALTER TABLE assignment ADD COLUMN revealed_at INTEGER;
          PRAGMA user_version = 3;
        `);
      }
    });
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}

export function registrationDeadline(now: number): number {
  const configured = process.env.REGISTRATION_CLOSES_AT;
  if (!configured) return now + registrationDurationMs;
  const deadline = Date.parse(configured);
  if (!/(Z|[+-]\d{2}:\d{2})$/i.test(configured) || !Number.isFinite(deadline)) {
    throw new Error('REGISTRATION_CLOSES_AT must be an ISO 8601 date with a time zone.');
  }
  return deadline;
}

export function transaction<T>(database: DatabaseSync, run: () => T): T {
  database.exec('BEGIN IMMEDIATE');
  try {
    const result = run();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    database.exec('ROLLBACK');
    throw error;
  }
}
