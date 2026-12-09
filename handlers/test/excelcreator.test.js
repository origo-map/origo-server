// The Excel export: the file is created in memory and sent directly, nothing is saved in public/.
//   npm run test:excelcreator
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const express = require('express');
const excel = require('exceljs');

const tempFile = path.join(__dirname, '../../public/temp.xlsx');

test('the export is sent as xlsx without being saved', async (t) => {
  // A file left over from earlier versions is removed.
  fs.writeFileSync(tempFile, 'old export');
  const app = express();
  app.use(express.json());
  app.use('/excelcreator', require('../excelcreator'));
  const server = await new Promise((resolve) => { const s = app.listen(0, () => resolve(s)); });
  t.after(() => server.close());
  const url = `http://localhost:${server.address().port}/excelcreator`;
  const post = (body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  const res = await post({
    Addresses: [{ name: 'Main Street 1', no: 1 }, { name: 'Square', extra: true, no: 2 }],
    Empty: [],
    Formulas: [{ text: '=HYPERLINK("http://example.com")', object: { a: 1 } }]
  });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  assert.match(res.headers.get('content-disposition'), /attachment; filename="ExportedFeatures.xlsx"/);
  assert.equal(res.headers.get('cache-control'), 'no-store');

  const workbook = new excel.Workbook();
  await workbook.xlsx.load(Buffer.from(await res.arrayBuffer()));
  const rows = [];
  workbook.getWorksheet('MySheet').eachRow({ includeEmpty: true }, (row) => rows.push(row.values.slice(1)));
  assert.deepEqual(rows, [
    ['Addresses'],
    ['name', 'no', 'extra'],
    ['Main Street 1', 1],
    ['Square', 2, true],
    [],
    ['Empty'],
    [],
    [],
    ['Formulas'],
    ['text', 'object'],
    // Text starting with = stays text, not a formula.
    ['=HYPERLINK("http://example.com")', '{"a":1}'],
  ]);

  assert.equal(fs.existsSync(tempFile), false, 'public/temp.xlsx does not exist');

  for (const body of [[1, 2], { layer: 'not a list' }, { layer: [1, 2] }, { layer: [null] }]) {
    assert.equal((await post(body)).status, 400, JSON.stringify(body));
  }
});
