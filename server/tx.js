import { query } from './db.js';

export async function runTransaction(queries, queryFn = query) {
  await queryFn('BEGIN');
  try {
    const results = [];
    for (const item of queries) {
      const sql = typeof item === 'string' ? item : item.sql;
      const params = typeof item === 'string' ? [] : item.params || [];
      results.push(await queryFn(sql, params));
    }
    await queryFn('COMMIT');
    return results;
  } catch (err) {
    await queryFn('ROLLBACK').catch(() => {});
    throw err;
  }
}

export async function withTransaction(work, queryFn = query) {
  await queryFn('BEGIN');
  try {
    const result = await work(queryFn);
    await queryFn('COMMIT');
    return result;
  } catch (err) {
    await queryFn('ROLLBACK').catch(() => {});
    throw err;
  }
}
