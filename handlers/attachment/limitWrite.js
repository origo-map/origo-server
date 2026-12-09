// Limits uploading and deleting attachments to the layers that have attachments, and without
// login (require_login) the number of uploads per IP address.
//
//   layers      - the layers that may have attachments, e.g. ['my_layer']. Other layers get 404
//                 when uploading and deleting. Without layers every layer is allowed, as before.
//   uploadLimit - how many files an IP address may upload, { max, windowMinutes }. Default
//                 { max: 100, windowMinutes: 15 }. Only used when require_login isn't true.

const rateLimit = require('express-rate-limit');

const DEFAULT_UPLOAD_LIMIT = { max: 100, windowMinutes: 15 };

function allowedLayers(attachmentConf = {}) {
  if (Array.isArray(attachmentConf.layers)) return attachmentConf.layers.map(String);
  return null;
}

function createLayerCheck(attachmentConf = {}) {
  const layers = allowedLayers(attachmentConf);
  if (!layers) return (req, res, next) => next();
  const allowed = new Set(layers);
  return function requireAllowedLayer(req, res, next) {
    if (allowed.has(req.params.layer)) return next();
    return res.status(404).json({ error: 'Lagret har inga bilagor' });
  };
}

function createUploadLimiter(attachmentConf = {}, conf = {}) {
  if (attachmentConf.require_login === true) return (req, res, next) => next();
  const { max, windowMinutes } = { ...DEFAULT_UPLOAD_LIMIT, ...(attachmentConf.uploadLimit || {}) };
  return rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler: (req, res) => res.status(429).json({
      addAttachmentResult: {
        objectId: null, globalId: null, success: false, error: { description: 'För många uppladdade filer, försök igen senare' }
      }
    }),
    // The same key as the common rate limit in app.js.
    ...(conf.behindProxy?.trimForwardedPorts && {
      keyGenerator: (req) => req.ip.match(/\[?((\d+\.?){4}|((:?[a-z0-9]{0,8}){2,8}))\]?/i, '$1')[1]
    })
  });
}

module.exports = { allowedLayers, createLayerCheck, createUploadLimiter };
