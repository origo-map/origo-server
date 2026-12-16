const { generators } = require('openid-client');
const conf = require('../../conf/config');
const openidIssuer = require('./openidIssuer');

// Only a path on this server may be used to return to after the login: it must start with one
// "/", and not with "//" or "/\", which the browser reads as another host.
function safeReturnTo(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || /^\/[/\\]/.test(value)) {
    return '/';
  }
  return value;
}

// GET /auth/login?returnTo=/path
// Starts a login where the server itself handles the answer from the login service
// (/auth/callback) and keeps the user in the session. state, nonce and a PKCE code verifier
// are kept in the session and checked by the callback.
async function login(req, res) {
  if (!conf.auth.callback_uri) {
    return res.status(500).send('Inloggning via servern är inte konfigurerad (callback_uri saknas i conf.auth)');
  }
  if (!req.session) {
    return res.status(500).send('Inloggning via servern kräver session i config');
  }
  try {
    const client = await openidIssuer.getOpenidClient();
    // A new session for each login, so that nothing from an earlier session follows along.
    // The callback starts yet another one once the user is logged in.
    await new Promise((resolve, reject) => req.session.regenerate((err) => (err ? reject(err) : resolve())));
    const code_verifier = generators.codeVerifier();
    req.session.oidc_state = generators.state();
    req.session.oidc_nonce = generators.nonce();
    req.session.code_verifier = code_verifier;
    req.session.returnTo = safeReturnTo(req.query.returnTo);
    return res.redirect(client.authorizationUrl({
      redirect_uri: conf.auth.callback_uri,
      response_type: 'code',
      scope: conf.auth.scope ?? 'openid',
      state: req.session.oidc_state,
      nonce: req.session.oidc_nonce,
      code_challenge: generators.codeChallenge(code_verifier),
      code_challenge_method: 'S256'
    }));
  } catch (e) {
    console.error('login error', e.message || e);
    openidIssuer.resetOnNetworkError(e, 'authorization_endpoint');
    return res.status(500).send('Kunde inte starta inloggningen');
  }
}

module.exports = login;
module.exports.safeReturnTo = safeReturnTo;
