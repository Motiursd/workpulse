import 'dotenv/config';

const port = Number(process.env.PORT);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('Set PORT in .env to a number between 1 and 65535.');
}

const clientUrl = process.env.CLIENT_URL;

if (!clientUrl || !URL.canParse(clientUrl)) {
  throw new Error('Set CLIENT_URL in .env, for example http://localhost:5173.');
}

const url = new URL(clientUrl);

if (!['http:', 'https:'].includes(url.protocol) || clientUrl !== url.origin) {
  throw new Error('CLIENT_URL must be an HTTP(S) origin without a path or trailing slash.');
}

export { port, clientUrl };