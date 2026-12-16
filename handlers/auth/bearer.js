const crypto = require('crypto');
const jose = require('jose');
const conf = require('../../conf/config');
const openidIssuer = require('./openidIssuer');
const { useIdToken } = require('./userinfo');

const CACHE_MS = 5 * 60 * 1000;
const CACHE_MAX_ENTRIES = 1000;

// sha256(token) -> { at, userinfo }
const cache = new Map();

function bearerToken(req) {
  const match = (req.headers.authorization || '').match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : null;
}

// The login service's keys, fetched from its jwks_uri when needed and then cached by jose.
let jwks = null;
let jwksUri = null;

function keySet(issuer) {
  if (!issuer.jwks_uri) {
    throw new Error("user_info_source is 'id_token' but the login service has no jwks_uri");
  }
  if (!jwks || jwksUri !== issuer.jwks_uri) {
    jwksUri = issuer.jwks_uri;
    jwks = jose.createRemoteJWKSet(new URL(jwksUri), {
      timeoutDuration: (conf.auth && conf.auth.http_timeout) || 5000
    });
  }
  return jwks;
}

// Errors from jose that mean the keys couldn't be fetched or used, i.e. a problem on the login
// service's side rather than with the token. Other jose errors (bad signature, wrong issuer or
// audience, expired, not a JWT, unknown key, ...) mean that the token is not valid.
const KEY_ERRORS = ['ERR_JWKS_TIMEOUT', 'ERR_JWKS_INVALID', 'ERR_JOSE_GENERIC'];
const isInvalidTokenError = (err) =>
  Boolean(err) && typeof err.code === 'string'
  && /^ERR_J(OSE|WE|WK|WKS|WS|WT)_/.test(err.code) && !KEY_ERRORS.includes(err.code);

// With user_info_source 'id_token' the token is checked locally as a JWT: signed with one of
// the login service's keys, issued by it, not expired and with this server as audience
// (conf.auth.bearer_audience, default client_id). Returns its claims, or null if it isn't valid.
async function userFromJwt(token) {
  const client = await openidIssuer.getOpenidClient();
  const { issuer } = client;
  try {
    const { payload } = await jose.jwtVerify(token, keySet(issuer), {
      issuer: issuer.issuer,
      audience: conf.auth.bearer_audience || conf.auth.client_id
    });
    return payload;
  } catch (err) {
    if (isInvalidTokenError(err)) return null;
    openidIssuer.resetOnNetworkError(err, 'jwks_uri');
    throw err;
  }
}

// Validates the token in the Authorization header and returns the user's claims, or null if
// the token is missing or not valid. Throws if the login service can't be reached.
// By default the user is fetched from the login service's userinfo endpoint, and the answer is
// cached for a while so that not every request goes to the login service. With
// user_info_source 'id_token' the token is checked locally instead, see userFromJwt.
async function userFromRequest(req) {
  const token = bearerToken(req);
  if (!token) return null;
  if (useIdToken()) return userFromJwt(token);

  const key = crypto.createHash('sha256').update(token).digest('hex');
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.userinfo;

  const client = await openidIssuer.getOpenidClient();
  let userinfo;
  try {
    userinfo = await client.userinfo(token);
  } catch (err) {
    const status = err.response && err.response.statusCode;
    if (status >= 400 && status < 500) {
      cache.delete(key);
      return null;
    }
    openidIssuer.resetOnNetworkError(err, 'userinfo_endpoint');
    throw err;
  }

  if (cache.size >= CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value);
  cache.set(key, { at: Date.now(), userinfo });
  return userinfo;
}

module.exports = {
  userFromRequest
};
