// Shared map (/mapstate): only Origo's map states are accepted, what is saved is returned as JSON,
// and errors when reading answer the request instead of stopping the server.
//   npm run test:mapstate
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const express = require('express');
const conf = require('../../conf/config');

let dir;
let savedMapState;
const servers = [];

before(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mapstate-'));
  savedMapState = conf.mapState;
  conf.mapState = { storagePath: dir };
});

after(() => {
  servers.forEach((s) => s.close());
  conf.mapState = savedMapState;
  fs.rmSync(dir, { recursive: true, force: true });
});

async function start(options = {}) {
  const { createMapstateRouter, getOptions } = require('../mapstate');
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use('/mapstate', createMapstateRouter({ ...getOptions({}), saveLimit: { max: 1000, windowMinutes: 1 }, ...options }));
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  servers.push(server);
  return `http://localhost:${server.address().port}/mapstate`;
}

let base;
before(async () => { base = await start(); });

const post = (url, body, headers = { 'Content-Type': 'application/json; charset=utf-8' }) => fetch(url, {
  method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body)
});

async function save(state, url = base) {
  const res = await post(url, state);
  assert.equal(res.status, 200, await res.clone().text());
  assert.match(res.headers.get('content-type'), /^application\/json/);
  return (await res.json()).mapStateId;
}

async function rejected(state, status, message, url = base) {
  const res = await post(url, state);
  assert.equal(res.status, status, JSON.stringify(state).slice(0, 200));
  if (message) assert.match((await res.json()).error, message);
}

function assertJson(res) {
  assert.match(res.headers.get('content-type'), /^application\/json/);
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
}

const featureCollection = JSON.stringify({
  type: 'FeatureCollection',
  features: [{ type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2] }, properties: { style: 'x', text: 'Here' } }]
});

// As Origo saves a map state with drawn features and measurements.
const origoState = {
  layers: ['background,v=1,s=0,o=100', 'addresses,v=1,s=1,o=80,th=a~b'],
  center: '617000,6920000',
  zoom: '7.5',
  legend: 'expanded,visibleLayersViewActive',
  feature: 'addresses.42',
  pin: '617010,6920010',
  map: 'index',
  controls: {
    draw: { layers: [{ id: 'draw-1', title: 'Draw layer', visible: true, features: featureCollection }] },
    measure: {
      length: [[[1, 2], [3, 4]]], area: [[[[1, 2], [3, 4], [5, 6], [1, 2]]]], buffer: [[1, 2]], bufferRadius: [10], showSegmentLabels: false, isActive: true
    }
  },
  origofilteretuna: { layer: 'addresses', filter: "name = 'a'" }
};

test('the map state is returned as JSON', async () => {
  const id = await save(origoState);
  let res = await fetch(`${base}/${id}`);
  assert.equal(res.status, 200);
  assertJson(res);
  assert.deepEqual(await res.json(), origoState);

  // Older Origo with the draw plugin: the drawn features directly under controls.draw.features.
  const features = [{ type: 'Feature', geometry: { type: 'Point', coordinates: [1, 2] }, properties: {} }];
  const oldState = { layers: ['a'], controls: { draw: { features } } };
  const old = await save(oldState);
  res = await fetch(`${base}/${old}`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), oldState);
});

test('only map states are accepted', async () => {
  await rejected({ other: 'some data' }, 400, /must NOT have additional properties: other/);
  await rejected({ layers: 'a' }, 400, /\/layers must be array/);
  await rejected({ center: 'not coordinates' }, 400, /\/center must match pattern/);
  await rejected({ zoom: 7 }, 400, /\/zoom must be string/);
  await rejected({ controls: { other: {} } }, 400, /additional properties: other/);
  await rejected({ controls: { measure: { length: ['text'] } } }, 400);
  await rejected({ controls: { draw: { features: 'text' } } }, 400, /\/controls\/draw\/features must be array/);
  await rejected({ controls: { draw: { layers: [{ features: 'not json' }] } } }, 400, /is not JSON/);
  await rejected({ controls: { draw: { layers: [{ features: '{"data":"x"}' }] } } }, 400, /not a GeoJSON FeatureCollection/);
  await rejected({ layers: ['x'.repeat(2000)] }, 400, /must NOT have more than 1000 characters/);
  await rejected([1, 2], 400, /JSON object/);
  await rejected('layers=a', 400);
  const text = await post(base, 'a', { 'Content-Type': 'text/plain' });
  assert.equal(text.status, 400);
  assert.equal(fs.readdirSync(dir).length, 2, 'only the two map states from the previous test');
});

test('keys from plugins are set by extraKeys', async () => {
  const url = await start({ extraKeys: ['swiper'] });
  await save({ swiper: { layer: 'a' } }, url);
  await rejected({ origofilteretuna: {} }, 400, /additional properties: origofilteretuna/, url);
});

test('the size and the number of saves are limited', async () => {
  const url = await start({ maxSize: 2000, saveLimit: { max: 3, windowMinutes: 1 } });
  const big = { layers: Array.from({ length: 100 }, (_, i) => `layer${i},v=1,s=0,o=100`) };
  await rejected(big, 413, /at most 2000 bytes/, url);
  await save({ zoom: '1' }, url);
  await save({ zoom: '2' }, url);
  const res = await post(url, { zoom: '3' });
  assert.equal(res.status, 429);
  assert.match((await res.json()).error, /Too many/);
  // Opening map states isn't counted.
  const id = await save(origoState);
  assert.equal((await fetch(`${url}/${id}`)).status, 200);
});

test('a map state saved before the schema check is returned as JSON', async () => {
  const id = 'b1d2c3e4-5f60-4a7b-8c9d-0e1f2a3b4c5d';
  const saved = { text: '<p>text</p>' };
  fs.writeFileSync(path.join(dir, `mapstate-${id}.json`), JSON.stringify(saved));
  const res = await fetch(`${base}/${id}`);
  assertJson(res);
  assert.deepEqual(await res.json(), saved);
});

test('an empty map state is saved and returned', async () => {
  const id = await save({});
  const res = await fetch(`${base}/${id}`);
  assert.deepEqual(await res.json(), {});
});

test('invalid and missing ids', async () => {
  for (const url of ['/..%2F..%2Fpackage', '/abc']) {
    assert.equal((await fetch(`${base}${url}`)).status, 400, url);
  }
  const missing = '7f1c2a54-3b9e-4d1a-9c6e-2f8b5a0d4e31';
  assert.equal((await fetch(`${base}/${missing}`)).status, 404);

  // A damaged file gives 500, not a crash.
  const broken = 'a3d5e6f7-1b2c-4d3e-8f90-1a2b3c4d5e6f';
  fs.writeFileSync(path.join(dir, `mapstate-${broken}.json`), '{not json');
  assert.equal((await fetch(`${base}/${broken}`)).status, 500);
});

test('map states not opened in maxAgeDays days are removed', async () => {
  const { removeOldMapstates } = require('../mapstate');
  const oldId = await save({ zoom: '1' });
  const usedId = await save({ zoom: '2' });
  const longAgo = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000);
  fs.utimesSync(path.join(dir, `mapstate-${oldId}.json`), longAgo, longAgo);
  fs.utimesSync(path.join(dir, `mapstate-${usedId}.json`), longAgo, longAgo);
  fs.writeFileSync(path.join(dir, 'other-file.txt'), 'left alone');
  fs.utimesSync(path.join(dir, 'other-file.txt'), longAgo, longAgo);

  // Opening the link makes it new again.
  assert.equal((await fetch(`${base}/${usedId}`)).status, 200);
  await new Promise((resolve) => { setTimeout(resolve, 100); });

  const removed = await removeOldMapstates(365);
  assert.deepEqual(removed, [`mapstate-${oldId}.json`]);
  assert.equal((await fetch(`${base}/${oldId}`)).status, 404);
  assert.equal((await fetch(`${base}/${usedId}`)).status, 200);
  assert.ok(fs.existsSync(path.join(dir, 'other-file.txt')));
});
