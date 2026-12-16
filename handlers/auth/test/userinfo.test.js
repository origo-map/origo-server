// Where the user's claims come from: the userinfo endpoint (default) or the id token
// (conf.auth.user_info_source 'id_token'). Covers /access_token, /login + /callback and Bearer
// tokens.
// The config and openidIssuer are replaced and the login service's keys are served from a local
// server, so the test needs no login service.
//   npm run test:auth
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const path = require('path');
const jose = require('jose');
const { TokenSet } = require('openid-client');

const handlers = path.resolve(__dirname, '../..');

function stub(file, exports) {
  const filename = require.resolve(file);
  require.cache[filename] = { id: filename, filename, loaded: true, exports };
}

const conf = {
  auth: {
    client_id: 'origo',
    redirect_uri: 'https://karta.example/',
    callback_uri: 'https://karta.example/origoserver/auth/callback',
    display_name: 'name',
    http_timeout: 2000
  }
};
stub(path.join(handlers, '../conf/config'), conf);

// The fake login service: userinfo calls are counted, and its keys are served by jwksServer.
const ISSUER = 'https://login.example';
let userinfoCalls = 0;
let resets = [];
const client = {
  issuer: { issuer: ISSUER, jwks_uri: null },
  async userinfo(accessToken) {
    userinfoCalls += 1;
    if (accessToken === 'unknown') {
      throw Object.assign(new Error('invalid_token'), { response: { statusCode: 401 } });
    }
    return { sub: 'from-endpoint', name: 'Endpoint User' };
  },
  async grant() {
    return new TokenSet({ access_token: 'at', id_token: idToken, refresh_token: 'rt', expires_in: 300 });
  },
  callbackParams: () => ({ code: 'c', state: 'st' }),
  callbackError: null,
  callbackArgs: null,
  async callback(redirectUri, params, checks) {
    this.callbackArgs = { redirectUri, params, checks };
    if (this.callbackError) throw this.callbackError;
    return new TokenSet({ access_token: 'at', id_token: idToken, expires_in: 300 });
  },
  authorizationUrl(params) {
    return `${ISSUER}/authorize?${new URLSearchParams(params)}`;
  }
};
const isNetworkError = (err) => Boolean(err) && !err.response && (Boolean(err.code) || /timed out/i.test(err.message || ''));
stub(path.join(handlers, 'auth/openidIssuer'), {
  getOpenidClient: async () => client,
  isNetworkError,
  resetOnNetworkError: (err, endpoint) => {
    if (!isNetworkError(err)) return false;
    resets.push(endpoint);
    return true;
  }
});

const { userinfoFromTokenSet } = require('../userinfo');
const { userFromRequest } = require('../bearer');
const access_token = require('../access_token');
const callback = require('../callback');
const login = require('../login');
const { safeReturnTo } = login;

let key;
let otherKey;
let idToken;
let jwksServer;

before(async () => {
  key = await jose.generateKeyPair('RS256');
  otherKey = await jose.generateKeyPair('RS256');
  const jwk = { ...(await jose.exportJWK(key.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };
  jwksServer = http.createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ keys: [jwk] }));
  });
  await new Promise((resolve) => jwksServer.listen(0, '127.0.0.1', resolve));
  client.issuer.jwks_uri = `http://127.0.0.1:${jwksServer.address().port}/keys`;
  idToken = await sign({ aud: 'origo', name: 'Token User' });
});

after(() => jwksServer.close());

beforeEach(() => {
  userinfoCalls = 0;
  resets = [];
  delete conf.auth.user_info_source;
  delete conf.auth.bearer_audience;
  client.callbackError = null;
  client.callbackArgs = null;
});

function sign(claims, { privateKey = key.privateKey, kid = 'k1', exp = '5m' } = {}) {
  return new jose.SignJWT({ sub: 'from-token', ...claims })
    .setProtectedHeader({ alg: 'RS256', kid })
    .setIssuer(ISSUER)
    .setIssuedAt()
    .setExpirationTime(exp)
    .sign(privateKey);
}

const bearer = (token) => ({ headers: { authorization: `Bearer ${token}` } });

function fakeRes() {
  return {
    statusCode: 200,
    body: undefined,
    redirectedTo: undefined,
    status(code) { this.statusCode = code; return this; },
    send(body) { this.body = body; return this; },
    json(body) { this.body = body; return this; },
    redirect(to) { this.redirectedTo = to; return this; }
  };
}

test('by default the claims come from the userinfo endpoint', async () => {
  const tokenSet = new TokenSet({ access_token: 'at', id_token: idToken });
  assert.equal((await userinfoFromTokenSet(client, tokenSet)).sub, 'from-endpoint');
  assert.equal(userinfoCalls, 1);
});

test("with 'id_token' the claims come from the id token", async () => {
  conf.auth.user_info_source = 'id_token';
  const tokenSet = new TokenSet({ access_token: 'at', id_token: idToken });
  const claims = await userinfoFromTokenSet(client, tokenSet);
  assert.equal(claims.sub, 'from-token');
  assert.equal(claims.name, 'Token User');
  assert.equal(userinfoCalls, 0);
});

test("with 'id_token' a token set without id token is an error", async () => {
  conf.auth.user_info_source = 'id_token';
  await assert.rejects(userinfoFromTokenSet(client, new TokenSet({ access_token: 'at' })), /no id token/);
});

test("/access_token with 'id_token' returns the display name from the id token", async () => {
  conf.auth.user_info_source = 'id_token';
  const req = { body: { code: 'c' }, session: {} };
  const res = fakeRes();
  await access_token(req, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.displayname, 'Token User');
  assert.equal(req.session.loggedInUser, 'from-token');
  assert.equal(userinfoCalls, 0);
});

test('/access_token by default still uses the userinfo endpoint', async () => {
  const req = { body: { code: 'c' }, session: {} };
  const res = fakeRes();
  await access_token(req, res);
  assert.equal(res.body.displayname, 'Endpoint User');
  assert.equal(userinfoCalls, 1);
});

// A session like express-session's: regenerate gives a new, empty session.
function fakeSession(values = {}) {
  const req = {};
  const make = (vals) => Object.assign({
    regenerate(cb) { req.session = make({}); req.regenerated = true; cb(); },
    save(cb) { cb(); }
  }, vals);
  req.session = make(values);
  return req;
}

const loginState = () => ({
  oidc_state: 'st', oidc_nonce: 'n', code_verifier: 'cv', returnTo: '/map'
});

test('/login starts a new session and keeps state, nonce and code verifier in it, with PKCE', async () => {
  const req = Object.assign(fakeSession({ userinfo: { sub: 'earlier' } }), { query: { returnTo: '/map?x=1' } });
  const res = fakeRes();
  await login(req, res);
  assert.ok(req.regenerated);
  assert.equal(req.session.userinfo, undefined);
  const url = new URL(res.redirectedTo);
  assert.equal(url.searchParams.get('redirect_uri'), conf.auth.callback_uri);
  assert.equal(url.searchParams.get('state'), req.session.oidc_state);
  assert.equal(url.searchParams.get('nonce'), req.session.oidc_nonce);
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.ok(req.session.code_verifier);
  assert.notEqual(url.searchParams.get('code_challenge'), req.session.code_verifier);
  assert.equal(req.session.returnTo, '/map?x=1');
});

test('/login without callback_uri is not configured', async () => {
  const callbackUri = conf.auth.callback_uri;
  delete conf.auth.callback_uri;
  try {
    const res = fakeRes();
    await login({ ...fakeSession(), query: {} }, res);
    assert.equal(res.statusCode, 500);
    assert.equal(res.redirectedTo, undefined);
  } finally {
    conf.auth.callback_uri = callbackUri;
  }
});

test('only a path on this server is used to return to', () => {
  assert.equal(safeReturnTo('/map?x=1#y'), '/map?x=1#y');
  for (const value of ['//other.example', '/\\other.example', 'https://other.example', 'map', '', undefined, ['/a']]) {
    assert.equal(safeReturnTo(value), '/', String(value));
  }
});

test('/callback checks the answer against the session and starts a new session', async () => {
  const req = fakeSession(loginState());
  const res = fakeRes();
  await callback(req, res);
  assert.equal(res.redirectedTo, '/map');
  assert.equal(client.callbackArgs.redirectUri, conf.auth.callback_uri);
  assert.deepEqual(client.callbackArgs.checks, { state: 'st', nonce: 'n', code_verifier: 'cv' });
  assert.equal(req.regenerated, true);
  assert.equal(req.session.userinfo.sub, 'from-endpoint');
  assert.equal(req.session.loggedInUser, 'from-endpoint');
  assert.equal(req.session.oidc_state, undefined);
});

test("/callback with 'id_token' puts the id token's claims in the session", async () => {
  conf.auth.user_info_source = 'id_token';
  const req = fakeSession(loginState());
  const res = fakeRes();
  await callback(req, res);
  assert.equal(res.redirectedTo, '/map');
  assert.equal(req.session.userinfo.sub, 'from-token');
  assert.equal(userinfoCalls, 0);
});

test('/callback without a login started in the session gives 400', async () => {
  const req = fakeSession({});
  const res = fakeRes();
  await callback(req, res);
  assert.equal(res.statusCode, 400);
  assert.equal(client.callbackArgs, null);
});

test('/callback that fails the checks gives 401 and the login state is used up', async () => {
  client.callbackError = Object.assign(new Error('state mismatch'), { name: 'RPError' });
  const req = fakeSession(loginState());
  const res = fakeRes();
  await callback(req, res);
  assert.equal(res.statusCode, 401);
  assert.equal(req.session.userinfo, undefined);
  assert.equal(req.session.oidc_state, undefined);
  assert.equal(req.session.code_verifier, undefined);
});

test('/callback when the login service times out gives 502', async () => {
  client.callbackError = Object.assign(new Error('outgoing request timed out after 10000ms'), { name: 'RPError' });
  const res = fakeRes();
  await callback(fakeSession(loginState()), res);
  assert.equal(res.statusCode, 502);
  assert.deepEqual(resets, ['token_endpoint']);
});

test('Bearer by default is checked with the userinfo endpoint', async () => {
  assert.equal((await userFromRequest(bearer('known'))).sub, 'from-endpoint');
  assert.equal(await userFromRequest(bearer('unknown')), null);
  assert.equal(await userFromRequest({ headers: {} }), null);
});

test("Bearer with 'id_token' is checked locally against the login service's keys", async () => {
  conf.auth.user_info_source = 'id_token';
  const claims = await userFromRequest(bearer(await sign({ aud: 'origo' })));
  assert.equal(claims.sub, 'from-token');
  assert.equal(userinfoCalls, 0);
});

test("Bearer with 'id_token' that isn't valid gives null", async () => {
  conf.auth.user_info_source = 'id_token';
  const invalid = {
    'wrong audience': await sign({ aud: 'someone-else' }),
    expired: await sign({ aud: 'origo' }, { exp: Math.floor(Date.now() / 1000) - 60 }),
    'signed with another key': await sign({ aud: 'origo' }, { privateKey: otherKey.privateKey }),
    'unknown key id': await sign({ aud: 'origo' }, { privateKey: otherKey.privateKey, kid: 'k2' }),
    'not a JWT': 'opaque-access-token'
  };
  for (const [why, token] of Object.entries(invalid)) {
    assert.equal(await userFromRequest(bearer(token)), null, why);
  }
  assert.deepEqual(resets, []);
});

test('bearer_audience replaces client_id as the required audience', async () => {
  conf.auth.user_info_source = 'id_token';
  conf.auth.bearer_audience = 'api://origo';
  assert.equal((await userFromRequest(bearer(await sign({ aud: 'api://origo' })))).sub, 'from-token');
  assert.equal(await userFromRequest(bearer(await sign({ aud: 'origo' }))), null);
});

test("Bearer with 'id_token' throws if the keys can't be fetched", async () => {
  conf.auth.user_info_source = 'id_token';
  const token = await sign({ aud: 'origo' });
  const jwksUri = client.issuer.jwks_uri;
  // A port nobody listens on.
  const closed = http.createServer();
  await new Promise((resolve) => closed.listen(0, '127.0.0.1', resolve));
  const port = closed.address().port;
  await new Promise((resolve) => closed.close(resolve));
  client.issuer.jwks_uri = `http://127.0.0.1:${port}/keys`;
  try {
    await assert.rejects(userFromRequest(bearer(token)));
    assert.deepEqual(resets, ['jwks_uri']);
  } finally {
    client.issuer.jwks_uri = jwksUri;
  }
});
