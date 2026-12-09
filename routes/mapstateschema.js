// What Origo's share map (storeMethod: 'saveStateToServer') saves, see permalinkstore.js in Origo:
//   { layers, center, zoom, legend, feature, pin, map, controls: { draw, measure } }
// plus keys that plugins add with sharemap.addParamsToGetMapState (extraKeys).
//
// The schema is narrow so that /mapstate only stores map states. The content of drawn features
// (GeoJSON with properties and text) can't be narrowed down; it is limited by the size and the
// number of saves, see mapstate.js.

const text = (maxLength) => ({ type: 'string', maxLength });

// Coordinates from the measure tool: numbers or lists of coordinates, a few levels down.
const coordinates = {
  $id: 'coordinates',
  anyOf: [
    { type: 'number' },
    { type: 'array', maxItems: 10000, items: { $ref: 'coordinates' } }
  ]
};

function createSchema(extraKeys = []) {
  return {
    type: 'object',
    additionalProperties: false,
    properties: {
      // "name,v=1,s=0,o=100" per visible layer
      layers: { type: 'array', maxItems: 1000, items: text(1000) },
      center: { type: 'string', maxLength: 100, pattern: '^-?\\d+(\\.\\d+)?,-?\\d+(\\.\\d+)?$' },
      zoom: { type: 'string', maxLength: 30, pattern: '^-?\\d+(\\.\\d+)?$' },
      legend: text(200),
      feature: text(1000),
      pin: { type: 'string', maxLength: 100, pattern: '^-?\\d+(\\.\\d+)?,-?\\d+(\\.\\d+)?$' },
      map: text(500),
      controls: {
        type: 'object',
        additionalProperties: false,
        properties: {
          draw: {
            type: 'object',
            additionalProperties: false,
            properties: {
              layers: {
                type: 'array',
                maxItems: 100,
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['features'],
                  properties: {
                    id: text(200),
                    title: text(500),
                    visible: { type: 'boolean' },
                    // GeoJSON FeatureCollection as text, checked in mapstate.js
                    features: { type: 'string' }
                  }
                }
              },
              // Older Origo with the draw plugin: the drawn features as GeoJSON directly
              features: {
                type: 'array',
                items: { type: 'object', required: ['type'], properties: { type: { const: 'Feature' } } }
              }
            }
          },
          measure: {
            type: 'object',
            additionalProperties: false,
            properties: {
              length: { $ref: 'coordinates' },
              area: { $ref: 'coordinates' },
              elevation: { $ref: 'coordinates' },
              buffer: { $ref: 'coordinates' },
              bufferRadius: { type: 'array', maxItems: 10000, items: { type: 'number' } },
              showSegmentLabels: { type: 'boolean' },
              isActive: { type: 'boolean' }
            }
          }
        }
      },
      // Plugins decide what they save under their key.
      ...Object.fromEntries(extraKeys.map((key) => [key, {}]))
    }
  };
}

module.exports = { createSchema, coordinates };
