import { pool } from './db.js';

function getQueryText(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (typeof entry.sql === 'string') return entry.sql;
  if (typeof entry.text === 'string') return entry.text;
  return null;
}

export async function withTransaction(fnOrQueries) {
  if (!pool) {
    throw new Error(
      'DATABASE_URL is not configured in .env. Please add your PostgreSQL connection string.'
    );
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let result;
    if (typeof fnOrQueries === 'function') {
      result = await fnOrQueries(client);
    } else if (Array.isArray(fnOrQueries)) {
      const results = [];
      for (const entry of fnOrQueries) {
        if (typeof entry === 'function') {
          results.push(await entry(client));
        } else if (typeof entry === 'string') {
          results.push(await client.query(entry));
        } else {
          const queryText = getQueryText(entry);
          const params = Array.isArray(entry?.params) ? entry.params : [];
          if (!queryText) {
            throw new TypeError('Invalid transaction operation in runTransaction().');
          }
          results.push(await client.query(queryText, params));
        }
      }
      result = results;
    } else {
      throw new TypeError('withTransaction/runTransaction expects a callback function or query array.');
    }

    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export const runTransaction = withTransaction;

export default { withTransaction, runTransaction };
