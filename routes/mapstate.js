// Origo's share map with storeMethod: 'saveStateToServer'. POST / saves the map state and answers
// with an id, GET /:id returns it.
//
// Saving needs no login, so that every visitor of the map can share. To keep it to map states:
//   - only map states with Origo's shape are accepted (mapstateschema.js), plus keys from plugins
//     in mapState.extraKeys
//   - a map state can be at most mapState.maxSize bytes
//   - each IP address can save at most mapState.saveLimit.max times per windowMinutes
//   - with mapState.maxAgeDays, map states that haven't been opened in that many days are removed
const fs = require("fs");
const path = require("path");
const { v4: uuidV4, validate: uuidValidate, version: uuidVersion } = require('uuid');
const Ajv = require('ajv');
const rateLimit = require('express-rate-limit');
const origoConfig = require('../conf/config');
const express = require('express');
const { createSchema, coordinates } = require('./mapstateschema');

const DAY = 24 * 60 * 60 * 1000;
const DEFAULTS = {
    // The filter plugin (origofilteretuna) saves under its name.
    extraKeys: ['origofilteretuna'],
    // A normal map state is a few kB; many drawn features can make it a few tens of kB.
    maxSize: 100 * 1024,
    saveLimit: { max: 30, windowMinutes: 15 },
    // Off by default, so that old shared links keep working.
    maxAgeDays: 0
};

function getOptions(conf = origoConfig.mapState || {}) {
    return {
        extraKeys: Array.isArray(conf.extraKeys) ? conf.extraKeys : DEFAULTS.extraKeys,
        maxSize: Number(conf.maxSize) > 0 ? Number(conf.maxSize) : DEFAULTS.maxSize,
        saveLimit: { ...DEFAULTS.saveLimit, ...(conf.saveLimit || {}) },
        maxAgeDays: Number(conf.maxAgeDays) > 0 ? Number(conf.maxAgeDays) : DEFAULTS.maxAgeDays
    };
}

function getStorageDir() {
    if (!origoConfig) {
        throw new Error("No configuration found for server");
    }
    if (!origoConfig.mapState || !origoConfig.mapState.storagePath || origoConfig.mapState.storagePath.length == 0) {
        throw new Error("No path for storing mapState found in configuration");
    }
    const storageDir = path.resolve(origoConfig.mapState.storagePath);
    if (!fs.existsSync(storageDir)) {
        fs.mkdirSync(storageDir, { recursive: true });
    }
    return storageDir;
}

function getFileName (mapstateId) {
    if (typeof mapstateId == "undefined") {
        throw new Error("mapstateId is not defined");
    }
    const storageDir = getStorageDir();
    const fileName = path.resolve(storageDir, "mapstate-" + mapstateId + ".json");
    if (!fileName.startsWith(storageDir + path.sep)) {
        throw new Error("Invalid mapstateId");
    }
    return fileName;
}

// The features of a draw layer are a GeoJSON FeatureCollection as text.
function checkDrawLayers(state) {
    const layers = state.controls?.draw?.layers || [];
    for (let i = 0; i < layers.length; i += 1) {
        let geojson;
        try {
            geojson = JSON.parse(layers[i].features);
        } catch (e) {
            return `controls.draw.layers[${i}].features is not JSON`;
        }
        if (geojson?.type !== 'FeatureCollection' || !Array.isArray(geojson.features)
            || !geojson.features.every((f) => f?.type === 'Feature')) {
            return `controls.draw.layers[${i}].features is not a GeoJSON FeatureCollection`;
        }
    }
    return null;
}

function createValidator(extraKeys) {
    const ajv = new Ajv({ allErrors: false });
    ajv.addSchema(coordinates);
    const validate = ajv.compile(createSchema(extraKeys));
    return (state) => {
        if (!validate(state)) {
            const [error] = validate.errors;
            const where = error.instancePath || 'mapstate';
            const detail = error.keyword === 'additionalProperties' ? `${error.message}: ${error.params.additionalProperty}` : error.message;
            return `${where} ${detail}`;
        }
        return checkDrawLayers(state);
    };
}

// The same key as the common rate limit in app.js.
function createSaveLimiter({ max, windowMinutes }) {
    return rateLimit({
        windowMs: windowMinutes * 60 * 1000,
        limit: max,
        standardHeaders: 'draft-7',
        legacyHeaders: false,
        message: { error: 'Too many saved map states, try again later' },
        ...(origoConfig.behindProxy?.trimForwardedPorts && { keyGenerator: (req) => {
            return req.ip.match(/\[?((\d+\.?){4}|((:?[a-z0-9]{0,8}){2,8}))\]?/i, "$1")[1]; // Client ip without port
        }})
    });
}

// Removes map states that haven't been opened in maxAgeDays days. The file's modification time is
// set when the map state is opened, so links that are used are kept.
async function removeOldMapstates(maxAgeDays, now = Date.now()) {
    const storageDir = getStorageDir();
    const removed = [];
    for (const name of await fs.promises.readdir(storageDir)) {
        if (!/^mapstate-[0-9a-f-]{36}\.json$/.test(name)) continue;
        const file = path.join(storageDir, name);
        const { mtimeMs } = await fs.promises.stat(file);
        if (now - mtimeMs > maxAgeDays * DAY) {
            await fs.promises.unlink(file);
            removed.push(name);
        }
    }
    if (removed.length) console.log(`mapstate: removed ${removed.length} map states not opened in ${maxAgeDays} days`);
    return removed;
}

function scheduleCleanup(maxAgeDays) {
    const run = () => removeOldMapstates(maxAgeDays).catch((err) => console.log('mapstate: cleanup failed: ' + err.message));
    setTimeout(run, 60 * 1000).unref();
    setInterval(run, DAY).unref();
}

// Only accept UUIDv4 ids, prevents path traversal and log injection
function requireValidId(req, res, next) {
    const mapstateId = req.params["mapstateId"];
    if (!uuidValidate(mapstateId) || uuidVersion(mapstateId) !== 4) {
        return res.status(400).send('Invalid mapstateId');
    }
    return next();
}

// Reads the saved mapstate. Errors are sent to callback, never thrown: a throw in an fs callback
// is not caught by Express and stops the whole server.
function readMapstate(mapstateId, callback, { touch = false } = {}) {
    const fileName = getFileName(mapstateId);
    fs.readFile(fileName, function (err, data) {
        if (err) return callback(err);
        let json;
        try {
            json = JSON.parse(data);
        } catch (e) {
            return callback(e);
        }
        // A link that is used counts as new for maxAgeDays.
        if (touch) {
            const now = new Date();
            fs.utimes(fileName, now, now, () => {});
        }
        return callback(null, json);
    });
}

// What is read back is always sent as JSON with nosniff.
function sendJson(res, value) {
    res.set('X-Content-Type-Options', 'nosniff').type('json').send(JSON.stringify(value));
}

// The id is checked by requireValidId, but the line breaks are stripped anyway so that nothing from
// the request can add lines of its own to the log.
function logSafe(value) {
    return String(value).replace(/[\r\n]/g, '');
}

function sendReadError(res, mapstateId, err) {
    if (err.code === 'ENOENT') return res.status(404).send('Mapstate not found');
    console.log('mapstate %s: %s', logSafe(mapstateId), logSafe(err.message));
    return res.status(500).send('Could not read mapstate');
}

function createMapstateRouter(options = getOptions()) {
    const mapstateRouter = express.Router();
    const validate = createValidator(options.extraKeys);
    const saveLimiter = createSaveLimiter(options.saveLimit);
    if (options.maxAgeDays > 0) scheduleCleanup(options.maxAgeDays);

    mapstateRouter.use(function (req, res, next) {

      // Website you wish to allow to connect
      if (!res.header('Access-Control-Allow-Origin')) {
        res.setHeader('Access-Control-Allow-Origin', '*');
      }

      // Request methods you wish to allow
      if (!res.header('Access-Control-Allow-Methods')) {
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, PATCH, DELETE');
      }

      // Request headers you wish to allow
      if (!res.header('Access-Control-Allow-Headers')) {
        res.setHeader('Access-Control-Allow-Headers', 'X-Requested-With,content-type');
      }

      // Set to true if you need the website to include cookies in the requests sent
      // to the API (e.g. in case you use sessions)
      if (!res.header('Access-Control-Allow-Credentials')) {
        res.setHeader('Access-Control-Allow-Credentials', true);
      }

        // Pass to next layer of middleware
        next();
    });

    /* GET start page. */
    mapstateRouter.get('/', function (req, res) {
        res.render('index');
    });

    mapstateRouter.post('/', saveLimiter, function (req, res) {
        if (!req.is('application/json') || req.body === null || typeof req.body !== 'object' || Array.isArray(req.body)) {
            return res.status(400).json({ error: 'A map state is sent as a JSON object' });
        }
        const content = JSON.stringify(req.body);
        if (Buffer.byteLength(content) > options.maxSize) {
            return res.status(413).json({ error: `A map state can be at most ${options.maxSize} bytes` });
        }
        const error = validate(req.body);
        if (error) {
            return res.status(400).json({ error: `Not an Origo map state: ${error}` });
        }

        const mapstateId = uuidV4();
        return fs.writeFile(getFileName(mapstateId), content, function (err) {
            if (err) {
                console.log(err.message);
                res.status(500).send('Could not save mapstate');
            } else {
                console.log('mapstate file : ' + mapstateId + ' was written successfully.');
                res.json({ "mapStateId": mapstateId });
            }
        });
    });

    mapstateRouter.get('/:mapstateId', requireValidId, function (req, res) {
        const mapstateId = req.params["mapstateId"];
        readMapstate(mapstateId, function (err, json) {
            if (err) return sendReadError(res, mapstateId, err);
            console.log('mapstate file : %s was read successfully.', logSafe(mapstateId));
            return sendJson(res, json);
        }, { touch: true });
    });

    return mapstateRouter;
}

module.exports = createMapstateRouter();
module.exports.createMapstateRouter = createMapstateRouter;
module.exports.removeOldMapstates = removeOldMapstates;
module.exports.getOptions = getOptions;
