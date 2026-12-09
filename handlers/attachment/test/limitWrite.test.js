// Only layers with attachments can be changed, and without login uploads are limited per IP address.
//   npm run test:attachment
const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { allowedLayers, createLayerCheck, createUploadLimiter } = require('../limitWrite');

async function start(attachmentConf) {
  const app = express();
  app.post('/:layer/:object/addAttachment', createLayerCheck(attachmentConf), createUploadLimiter(attachmentConf), (req, res) => res.json({ ok: true }));
  app.post('/:layer/:object/deleteAttachments/', createLayerCheck(attachmentConf), (req, res) => res.json({ ok: true }));
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  return { server, base: `http://localhost:${server.address().port}` };
}

test('the layers come from layers', () => {
  assert.deepEqual(allowedLayers({ layers: ['a', 'b'] }), ['a', 'b']);
  assert.equal(allowedLayers({}), null);
});

test('other layers get 404', async (t) => {
  const { server, base } = await start({ layers: ['my_layer'] });
  t.after(() => server.close());
  assert.equal((await fetch(`${base}/my_layer/12/addAttachment`, { method: 'POST' })).status, 200);
  assert.equal((await fetch(`${base}/my_layer/12/deleteAttachments/`, { method: 'POST' })).status, 200);
  let res = await fetch(`${base}/other/file1/addAttachment`, { method: 'POST' });
  assert.equal(res.status, 404);
  assert.match((await res.json()).error, /inga bilagor/);
  res = await fetch(`${base}/other/file1/deleteAttachments/`, { method: 'POST' });
  assert.equal(res.status, 404);
  // Case matters, as in the directory names.
  assert.equal((await fetch(`${base}/MY_LAYER/12/addAttachment`, { method: 'POST' })).status, 404);
});

test('without layers every layer is allowed', async (t) => {
  const { server, base } = await start({});
  t.after(() => server.close());
  assert.equal((await fetch(`${base}/any/layer/addAttachment`, { method: 'POST' })).status, 200);
});

test('without login uploads are limited per IP address', async (t) => {
  const { server, base } = await start({ uploadLimit: { max: 2, windowMinutes: 1 } });
  t.after(() => server.close());
  const upload = () => fetch(`${base}/a/1/addAttachment`, { method: 'POST' });
  assert.equal((await upload()).status, 200);
  assert.equal((await upload()).status, 200);
  const res = await upload();
  assert.equal(res.status, 429);
  const body = await res.json();
  assert.equal(body.addAttachmentResult.success, false);
  assert.match(body.addAttachmentResult.error.description, /För många/);
});

test('with login uploads are not limited', async (t) => {
  const { server, base } = await start({ require_login: true, uploadLimit: { max: 1, windowMinutes: 1 } });
  t.after(() => server.close());
  for (let i = 0; i < 3; i += 1) {
    assert.equal((await fetch(`${base}/a/1/addAttachment`, { method: 'POST' })).status, 200);
  }
});
