// Excel export for Origo's search list and info window (exportUrl). Takes { layerName: [object, ...] }
// and answers with an xlsx file with a header row and one row per object for each layer.
//
// The file is created in memory and sent directly, so that concurrent exports don't share a file.
var express = require('express');
var fs = require('fs');
var path = require('path');
var router = express.Router();
var excel = require('exceljs');
var cors = require('cors')

router.use(cors());

// Earlier versions wrote the export to public/temp.xlsx; remove a file left over from them.
for (const file of new Set([path.join(__dirname, '../public/temp.xlsx'), path.resolve('public/temp.xlsx')])) {
  fs.rm(file, { force: true }, (err) => { if (err) console.log('excelcreator: could not remove ' + file + ': ' + err.message); });
}

router.post('/', postHandler);

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// Cell values: numbers, strings and booleans as they are, anything else as text.
function cell(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'string') return value;
  return JSON.stringify(value);
}

async function postHandler(req, res, next) {
  const layers = req.body;
  if (!isObject(layers) || !Object.values(layers).every((rows) => Array.isArray(rows) && rows.every(isObject))) {
    return res.status(400).json({ error: 'Send { layerName: [object, ...] } as JSON' });
  }

  try {
    const workbook = new excel.Workbook();
    const sheet = workbook.addWorksheet('MySheet');

    Object.entries(layers).forEach(([layerName, rows]) => {
      sheet.addRow([layerName]);
      // The properties of all objects, in the order they first appear, so that the columns match
      // even when the objects have different properties.
      const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
      sheet.addRow(columns);
      rows.forEach((row) => sheet.addRow(columns.map((column) => cell(row[column]))));
      sheet.addRow(); // add an empty row between each layer
    });

    const buffer = await workbook.xlsx.writeBuffer();
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="ExportedFeatures.xlsx"',
      'Cache-Control': 'no-store'
    });
    return res.send(Buffer.from(buffer));
  } catch (err) {
    return next(err);
  }
}

module.exports = router;
