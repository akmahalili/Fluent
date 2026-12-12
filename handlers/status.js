'use strict';
const { json, configured, validCode, available, provider, PROVIDERS } = require('../lib/ai');

/* Tells the app whether AI is set up and whether its access code is right. Never returns secrets. */
module.exports = async function status(req, res) {
  if (req.method !== 'GET') return json(res, 405, { error: 'Method not allowed.' });
  const on = configured() && validCode(req);
  return json(res, 200, {
    aiEnabled: on,
    configured: configured(),
    providers: on ? available() : Object.fromEntries(PROVIDERS.map(p => [p, false])),
    defaultProvider: on ? provider() : null
  });
};
