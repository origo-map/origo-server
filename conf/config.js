module.exports = {
  mapState: {
    'storagePath': 'OrigoMapState' // Path to map state storage. Current path will save map state to a folder named OrigoMapState in the origo-server directory.
  },
  getInskrivning: {
    url: "https://api.lantmateriet.se/distribution/produkter/inskrivning/v3",
    url_token: "https://api.lantmateriet.se/token",
    consumer_key: '',
    consumer_secret: '',
    scope: 'inskrivning_direkt_v3_read'
  },
  getAkt: {
    url_token: "https://api.lantmateriet.se/token",
    consumer_key: '',
    consumer_secret: '',
    scope: 'am_application_scope default'
  },
  proxy: {
    // Whitelist for /proxy?url=. Protocol and host must match exactly, and the path must
    // start with the given path. An empty list denies all requests.
    // Example: 'https://karta.example.se/geoserver/'
    allowedUrls: []
  },
  session: {
    // Secret used to sign the session ID cookie. Change this to a random string in production.
    secret: "xxxxx",
  },
  'lmproxy-ver': {
    url: "http://maps-ver.lantmateriet.se/",
    auth: {
      user: 'xxxxx',
      pass: 'xxxxx'
    }
  },
  lmproxy: {
    url: "http://maps.lantmateriet.se/",
    auth: {
      user: 'xxxxx',
      pass: 'xxxxx'
    }
  },
  lmbuilding: {
    url: 'https://api.lantmateriet.se/distribution/produkter/byggnad/v3',
    url_token: "https://apimanager.lantmateriet.se/oauth2/token",
    url_revoke: "https://apimanager.lantmateriet.se/oauth2/revoke",
    consumer_key: 'xxxxx',
    consumer_secret: 'xxxxx',
    scope: 'byggnad_direkt_v3_read'
  },
  lmelevation: {
    url: "https://api.lantmateriet.se/distribution/produkter/markhojd/v1",
    url_token: "https://apimanager.lantmateriet.se/oauth2/token",
    url_revoke: "https://apimanager.lantmateriet.se/oauth2/revoke",
    consumer_key: 'xxxxx',
    consumer_secret: 'xxxxx',
    scope: 'markhojd_direkt_v1_read'
  },
  lmsearchplacename: {
    url: "https://api.lantmateriet.se/distribution/produkter/ortnamn/v2.2",
    url_token: "https://api.lantmateriet.se/token",
    consumer_key: 'xxxxx',
    consumer_secret: 'xxxxx',
    scope: 'ortnamn_direkt_read'
  },
  lmsearchestate: {
    url: "https://api.lantmateriet.se/distribution/produkter/registerbeteckning/v5/",
    url_token: "https://api.lantmateriet.se/token",
    consumer_key: 'xxxxx',
    consumer_secret: 'xxxxx',
    scope: 'registerbeteckning_direkt_v5_read'
  },
  lmsearchaddress: {
    url: "https://api.lantmateriet.se/distribution/produkter/belagenhetsadress/v4.2",
    url_token: "https://api.lantmateriet.se/token",
    consumer_key: 'xxxxx',
    consumer_secret: 'xxxxx',
    scope: 'belagenhetsadress_direkt_v42_read'
  },
  lmgetestate: {
    url: "https://api.lantmateriet.se/distribution/produkter/fastighetsamfallighet/v3.1",
    url_token: "https://api.lantmateriet.se/token",
    consumer_key: 'xxxxx',
    consumer_secret: 'xxxxx',
    scope: 'fastighetochsamfallighet_direkt_v31_read'
  },
  lmservices: {
    apps: {
      defaultApp: {
        url: 'https://api.lantmateriet.se/',
        url_token: "https://apimanager.lantmateriet.se/oauth2/token",
        url_revoke: "https://apimanager.lantmateriet.se/oauth2/revoke",
        consumer_key: 'XXXXXXXXXXXXXXXXXXXXXXXXXXX',
        consumer_secret: 'XXXXXXXXXXXXXXXXXXXXXXXXXXX',
        scope: 'belagenhetsadress_direkt_v42_read byggnad_direkt_v3_read fastighetochsamfallighet_direkt_v31_read gemensamhetsanlaggning_direkt_v21_read inskrivning_direkt_v3_read markreglerande_bestammelse_direkt_v2_read rattighet_direkt_v21_read taxering_direkt'
      }
    },
    services: {
      belagenhetsadress: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/belagenhetsadress/v4.2'
      },
      byggnad: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/byggnad/v3'
      },
      fastighetsamfallighet: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/fastighetsamfallighet/v3.1'
      },
      gemensamhetsanlaggning: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/gemensamhetsanlaggning/v2.1'
      },
      inskrivning: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/inskrivning/v3'
      },
      markreglerandebestammelse: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/markreglerandebestammelse/v2'
      },
      rattighet: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/rattighet/v2.1'
      },
      taxering: {
        app: 'defaultApp',
        url: 'https://api.lantmateriet.se/distribution/produkter/taxering/v3'
      }
    }
  },
  lmcommunityassociation: {
    url: "https://api.lantmateriet.se/distribution/produkter/samfallighetsforening/v2.2",
    url_ga: "https://api.lantmateriet.se/distribution/produkter/gemensamhetsanlaggning/v2.1",
    url_fs: "https://api.lantmateriet.se/distribution/produkter/fastighetsamfallighet/v3.1",
    url_token: "https://apimanager.lantmateriet.se/oauth2/token",
    url_revoke: "https://apimanager.lantmateriet.se/oauth2/revoke",
    consumer_key: 'xxxxx',
    consumer_secret: 'xxxxx',
    grant_type: 'client_credentials',
    scope: 'samfallighetsforening_direkt_v22_read gemensamhetsanlaggning_direkt_v21_read fastighetochsamfallighet_direkt_v31_read',
  },
  cors: {
    origin: '*',
    methods: ['GET', 'PUT', 'POST', 'OPTIONS', 'PATCH', 'DELETE'],
    headers: 'X-Requested-With,content-type',
    credentials: true,
    optionsSuccessStatus: 200 // some legacy browsers (IE11, various SmartTVs) choke on 204
  },
  'iotproxy': {
    services: [
      {
        name: "temperature",
        url: "https://example.com/ngsi-ld/v1/entities?type=WeatherObserved&attrs=temperature",
        title: "Temperature",
        properties: ['temperature', 'dateObserved']
      }
    ]
  },
  'overpass': {
    queries: [
      {
        name: "amenityFuelBBox",
        query: "[out:json];node(62.1,16.2,63.0,17.8)[amenity=fuel];out;",
        title: "Get all amenity:fuel for bbox around Sundsvall",
        options: "{}"
      }
    ]
  },
  'tvapi': {
    services: [
      {
        name: 'situation',
        url: 'https://api.trafikinfo.trafikverket.se/v2/data.json',
        title: 'Situationer i Västernorrland',
        query: '<REQUEST><LOGIN authenticationkey="xxxxx"/><QUERY runtime="true" objecttype="Situation" schemaversion="1.4"><FILTER><IN name="Deviation.CountyNo" value="22" /></FILTER></QUERY></REQUEST>',
        type: 'Situation'
      }
    ]
  },
  'convertToGeojson': {
    converts: [
      {
        name: 'example',
        url: 'https://example.com/getitems',
        title: 'Example, points',
        arrayOfObjects: 'example',
        geometry: 'point',
        geometry_type: 'Point',
        geometry_format: 'Array',
        properties: ['title', 'description', 'restrictions', 'level', 'start', 'end'],
        encoding: 'iso-8859-1'
      }
    ]
  },
  auth: {
    openidIssuer: 'https://openid-provider/.well-known/openid-configuration',
    redirect_uri: 'https://karta.xxx.se',
    http_timeout: 10000,
    client_id: 'xxxxx',
    client_secret: process.env.AUTH_CLIENT_SECRET,
    display_name: 'samaccountname',
    clients: {
      my_client: 'https://www.myclient.se',
      my_other_client: 'https://www.myotherclient.com'
    },
    scope: 'openid email roles',
  //   ad_url: 'ldaps://ad.example.se',
  //   ad_base_dn: 'dc=example,dc=se',
  //   ad_username: 'svc-origoserver@example.se',
  //   ad_password: process.env.AD_PASSWORD,
  //   ad_ca_file: 'conf/ad-ca.pem',
  //   ad_cache_minutes: 15,
  //   ad_group: 'Origoserver-redigerare',
  //   username_claim: 'sub'
  },
  ngpDetaljplan: {
    url_base: "https://api.lantmateriet.se/",
    client_key: 'xxxxx',
    client_secret: 'xxxxx',
    grant_type: 'client_credentials',
    scope: 'am_application_scope default',
    query: '{"feature.typ": {"eq": "detaljplan"}, "detaljplan.objektidentitet": {"eq": "$planid$"}, "detaljplan.status": {"in": ["laga kraft"]}}'
  },
  // Attachments for features in layers, at /origoserver/attachment/. Only enabled when attachment
  // exists. See CONFIG.md for all options.
  // attachment: {
  //   filepath: "C:\\attachment\\",
  //   layers: ['my_layer'], // the layers that may have attachments
  //   uploadLimit: { max: 100, windowMinutes: 15 } // uploads per IP address without require_login
  // },
  behindProxy: {
    trustProxy: false, // Configure express for use behind proxy. If true, the client’s IP address is understood as the left-most entry in the X-Forwarded-For header (should generally be avoided in production). For other options, see https://expressjs.com/en/guide/behind-proxies.html.
    trimForwardedPorts: false // When trusting a source IP forwarded by a proxy, remove port numbers. Otherwise a client may bypass the rate-limiter by changing its port number.
  }
}
