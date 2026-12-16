const conf = require('../../conf/config');
const openidIssuer = require('./openidIssuer');
const { userinfoFromTokenSet } = require('./userinfo');
const { safeReturnTo } = require('./login');

// GET /auth/callback
// The login service sends the user here after a login started with /auth/login. The answer is
// checked against the state, nonce and code verifier in the session, and the user is then kept
// in a new session.
module.exports = async function callback(req, res) {
  const session = req.session;
  if (!session || !session.oidc_state || !session.code_verifier) {
    return res.status(400).send('Ingen inloggning pågår i den här sessionen. Börja om från inloggningen.');
  }
  const checks = {
    state: session.oidc_state,
    nonce: session.oidc_nonce,
    code_verifier: session.code_verifier
  };
  const returnTo = safeReturnTo(session.returnTo);
  // Used once, also if the login fails.
  delete session.oidc_state;
  delete session.oidc_nonce;
  delete session.code_verifier;
  delete session.returnTo;

  let endpoint = 'token_endpoint';
  try {
    const client = await openidIssuer.getOpenidClient();
    const params = client.callbackParams(req);
    const tokenSet = await client.callback(conf.auth.callback_uri, params, checks);
    endpoint = 'userinfo_endpoint';
    const userinfo = await userinfoFromTokenSet(client, tokenSet);

    // A new session id after the login, so that an id known before the login can't be used.
    await new Promise((resolve, reject) => session.regenerate((err) => (err ? reject(err) : resolve())));
    req.session.tokenSet = tokenSet;
    req.session.userinfo = userinfo;
    req.session.loggedInUser = userinfo.sub;
    await new Promise((resolve, reject) => req.session.save((err) => (err ? reject(err) : resolve())));

    return res.redirect(returnTo);
  } catch (e) {
    // OPError: the login service answered with an error, e.g. access_denied.
    // RPError: the answer didn't pass the checks (state, nonce, id token).
    console.error('callback error', e.name, e.message || e);
    if (openidIssuer.resetOnNetworkError(e, endpoint) || openidIssuer.isNetworkError(e)) {
      return res.status(502).send('Kunde inte nå inloggningstjänsten');
    }
    if (e.name === 'OPError' || e.name === 'RPError') {
      return res.status(401).send('Inloggningen misslyckades. Börja om från inloggningen.');
    }
    return res.status(500).send('callback error');
  }
};
