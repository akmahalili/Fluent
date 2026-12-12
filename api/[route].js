'use strict';
/* One Vercel function serves every /api/<name> route (the free Hobby plan limits the number of functions).
   Each route's code lives in handlers/<name>.js; the static require calls let Vercel bundle them. */
const { json } = require('../lib/ai');
const { keepAlive } = require('../lib/keepalive');
const ROUTES = {
  status: () => require('../handlers/status'),
  check: () => require('../handlers/check'),
  phrase: () => require('../handlers/phrase'),
  translate: () => require('../handlers/translate'),
  feedback: () => require('../handlers/feedback')
};

function routeName(req) {
  const q = req.query && req.query.route;
  if (typeof q === 'string' && q) return q;
  const m = String(req.url || '').split('?')[0].match(/\/api\/([a-z]+)\/?$/i);
  return m ? m[1] : '';
}

module.exports = async function handler(req, res) {
  const name = routeName(req);
  if (!Object.prototype.hasOwnProperty.call(ROUTES, name)) return json(res, 404, { error: 'Not found.' });
  const stop = keepAlive(req, res);
  try {
    return await ROUTES[name]()(req, res);
  } catch (e) {
    if (!res.writableEnded) json(res, 500, { error: 'Server error.' });
  } finally {
    stop();
  }
};
module.exports.ROUTES = Object.keys(ROUTES);
