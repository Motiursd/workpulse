import assert from 'node:assert/strict';

const root = new URL(process.argv[2]);


async function read(path, type) {
  const res = await fetch(
    new URL(path, root),
    {
      redirect: 'error',
      signal: AbortSignal.timeout(15000)
    }
  );

  assert.equal(
    res.status,
    200,
    path + ' HTTP ' + res.status
  );

  assert.match(
    res.headers.get('content-type') || '',
    type
  );

  return res;
}


for (const path of [
  '/health',
  '/api/health'
]) {
  const body = await (
    await read(path, /application\/json/)
  ).json();

  assert.equal(body.status, 'ok');

  assert.equal(
    body.database,
    'connected',
    path + ' DB status missing'
  );

  console.log('PASS', path);
}


for (const path of [
  '/',
  '/login',
  '/register',
  '/projects'
]) {
  const html = await (
    await read(path, /text\/html/)
  ).text();

  const url = html.match(
    /src="(\/assets\/[^"]+\.js)"/
  )?.[1];

  assert.ok(
    url,
    'Missing Vite bundle on ' + path
  );

  const js = await (
    await read(url, /javascript/)
  ).text();

  assert.ok(
    !js.includes('http://localhost:5000/api'),
    'Local API in production build'
  );

  console.log('PASS', path, url);
}


const guest = await fetch(
  new URL('/api/projects', root),
  {
    redirect: 'error',
    signal: AbortSignal.timeout(15000)
  }
);

assert.equal(
  guest.status,
  401,
  'Guest access must be blocked'
);

console.log('SMOKE_OK');