const conf = require('../../conf/config');

// Where the logged-in user's claims are read from, set with conf.auth.user_info_source:
//   'userinfo_endpoint' (default) - the userinfo endpoint of the login service.
//   'id_token'                    - the claims in the id token. Saves one call per login and
//                                   works with login services without a userinfo endpoint,
//                                   e.g. Microsoft Entra ID.
const useIdToken = () => Boolean(conf.auth) && conf.auth.user_info_source === 'id_token';

// The user's claims for a token set from the token endpoint (code or refresh token).
// The id token comes directly from the token endpoint over TLS, which OpenID Connect Core
// 3.1.3.7 accepts in place of checking its signature.
async function userinfoFromTokenSet(client, tokenSet) {
  if (!useIdToken()) {
    return client.userinfo(tokenSet.access_token);
  }
  if (!tokenSet.id_token) {
    throw new Error("user_info_source is 'id_token' but the login service sent no id token (is 'openid' in scope?)");
  }
  return tokenSet.claims();
}

module.exports = {
  useIdToken,
  userinfoFromTokenSet
};
