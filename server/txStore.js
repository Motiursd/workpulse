import fs from 'node:fs/promises';
import path from 'node:path';
import { AppError } from './errors.js';

let queue = Promise.resolve();

function runSerialized(fn) {
  const next = queue.then(fn, fn);
  queue = next.catch(() => {});
  return next;
}

export async function readDbSnapshot(dbPath) {
  try {
    const raw = await fs.readFile(dbPath, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      users: Array.isArray(parsed?.users) ? parsed.users : [],
      projects: Array.isArray(parsed?.projects) ? parsed.projects : [],
      tasks: Array.isArray(parsed?.tasks) ? parsed.tasks : [],
      savedAt: parsed?.savedAt || new Date().toISOString(),
    };
  } catch (err) {
    throw new AppError(`Failed to read database: ${err.message}`, 500, 'DB_READ_ERROR');
  }
}

export async function runDbTransaction(dbPath, mutator) {
  return runSerialized(async () => {
    const dir = path.dirname(dbPath);
    const tmpPath = `${dbPath}.${process.pid}.${Date.now()}.tmp`;
    const backupPath = `${dbPath}.bak`;

    const current = await readDbSnapshot(dbPath);
    const draft = structuredClone(current);

    let backupCreated = false;
    try {
      await fs.copyFile(dbPath, backupPath);
      backupCreated = true;

      const result = await mutator(draft);
      draft.savedAt = new Date().toISOString();

      const serialized = JSON.stringify(draft, null, 2);
      await fs.writeFile(tmpPath, serialized, 'utf8');
      await fs.rename(tmpPath, dbPath);

      return result;
    } catch (err) {
      await fs.rm(tmpPath, { force: true }).catch(() => {});
      if (backupCreated) {
        await fs.copyFile(backupPath, dbPath).catch(() => {});
      }
      if (err instanceof AppError) throw err;
      throw new AppError(`Transaction failed and rolled back: ${err.message}`, 500, 'TX_FAILED');
    } finally {
      await fs.rm(backupPath, { force: true }).catch(() => {});
    }
  });
}
