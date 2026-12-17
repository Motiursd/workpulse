import 'dotenv/config';

const port = Number(process.env.PORT || 5000);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('Set PORT in .env to a number between 1 and 65535.');
}

const rawClientUrl = String(process.env.CLIENT_URL || 'http://localhost:5173')
  .replace(/[\r\n]+/g, '')
  .trim();

if (!URL.canParse(rawClientUrl)) {
  throw new Error('Set CLIENT_URL in .env, for example http://localhost:5173.');
}

const url = new URL(rawClientUrl);

if (!['http:', 'https:'].includes(url.protocol)) {
  throw new Error('CLIENT_URL must be an HTTP(S) origin without a path or trailing slash.');
}

const clientUrl = url.origin;

const accessTokenSecret =
  process.env.ACCESS_TOKEN_SECRET || 'dev-workpulse-access-secret-change-me';
const refreshTokenSecret =
  process.env.REFRESH_TOKEN_SECRET || 'dev-workpulse-refresh-secret-change-me';
const accessTokenExpiresIn = process.env.ACCESS_TOKEN_EXPIRES_IN || '15m';
const refreshTokenExpiresIn = process.env.REFRESH_TOKEN_EXPIRES_IN || '7d';
const parsedSaltRounds = Number(process.env.BCRYPT_SALT_ROUNDS || 10);
const bcryptSaltRounds =
  Number.isInteger(parsedSaltRounds) && parsedSaltRounds >= 4 && parsedSaltRounds <= 15
    ? parsedSaltRounds
    : 10;

export {
  port,
  clientUrl,
  accessTokenSecret,
  refreshTokenSecret,
  accessTokenExpiresIn,
  refreshTokenExpiresIn,
  bcryptSaltRounds,
};
