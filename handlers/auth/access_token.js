const openidIssuer = require('./openidIssuer');
const conf = require('../../conf/config');
const { useIdToken, userinfoFromTokenSet } = require('./userinfo');

module.exports = async function access_token(req, res) {
  // Which endpoint the current call goes to, for the log if it fails.
  let endpoint = 'token_endpoint';
  try {
    const client = await openidIssuer.getOpenidClient();
    const code = req.body.code;
    const refresh_token = req.body.refresh_token;
    let token_set = null;
    if (code && code.length && refresh_token && refresh_token.length) {
      res.status(400).send('Bad Request: Send either code or refresh token. Not both.');
    } else if (code && code.length) {
      token_set = await client.grant({
        grant_type: 'authorization_code',
        code: code,
        redirect_uri: conf.auth.redirect_uri
      });
      req.session.tokenSet = token_set;
    } else if (refresh_token && refresh_token.length) {
      token_set = await client.grant({
        grant_type: 'refresh_token',
        refresh_token: refresh_token
      });
    } else {
      res.status(400).send('Bad Request: Neither code nor refresh token found.');
    }
    if (token_set !== null) {
      if (!useIdToken()) endpoint = 'userinfo_endpoint';
      const user_info = await userinfoFromTokenSet(client, token_set);
      req.session.userinfo = user_info;
      req.session.loggedInUser = user_info.sub;
      res.json({
        authenticated: true,
        access_token: token_set.access_token,
        refresh_token: token_set.refresh_token,
        id_token: token_set.id_token,
        expires_at: token_set.expires_at,
        displayname: user_info[conf.auth.display_name]
      });
    }
  } catch (e) {
    console.error('access_token error', e);
    openidIssuer.resetOnNetworkError(e, endpoint);
    const rawBodyForLog = JSON.stringify(req.body) || String(req.body);
    const safeBodyForLog = rawBodyForLog
      .replace(/[\x00-\x1F\x7F]/g, ' ')
      .slice(0, 2000);
    console.error('body', safeBodyForLog);
    res.status(500).send('access_token error');
  }
};