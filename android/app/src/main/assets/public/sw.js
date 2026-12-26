/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-afac4cd2'], (function (workbox) { 'use strict';

  self.skipWaiting();
  workbox.clientsClaim();
  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "pwa-maskable-512x512.png",
    "revision": "71281c12123f49515c988c2e63f878fc"
  }, {
    "url": "pwa-512x512.png",
    "revision": "973f47b13b5ea9d9566c3e9d00650bfa"
  }, {
    "url": "pwa-192x192.png",
    "revision": "7d90b2d4f6f936285bda09f42fe922d1"
  }, {
    "url": "manifest.webmanifest",
    "revision": "028f1070065571fc5892411ef1573ee5"
  }, {
    "url": "index.html",
    "revision": "73f441027df091e5b88f4c7eec803ac2"
  }, {
    "url": "icon.svg",
    "revision": "827812de0a44cb3dd249ba858403f39d"
  }, {
    "url": "favicon.ico",
    "revision": "71f0645ffa432399af12ee87fb3cbd1f"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "97ec15de3db6d794122e819706ef4126"
  }, {
    "url": "src/assets/images/veh_land_cruiser_1798294857302.jpg",
    "revision": "f96c0ad61c763a8854743aec64679cbe"
  }, {
    "url": "src/assets/images/veh_hilux_4x4_1798294859328.jpg",
    "revision": "24e69d41571af190a92357310b2f1a50"
  }, {
    "url": "src/assets/images/veh_hiace_minibus_1798294859149.jpg",
    "revision": "7f9fbb39c470a17486ab8cfee5f883c2"
  }, {
    "url": "src/assets/images/veh_corolla_sedan_1798294857070.jpg",
    "revision": "ebc00066995d6a72216998ff5eb7354a"
  }, {
    "url": "src/assets/images/veh_compact_city_1798294858123.jpg",
    "revision": "970a2414fe05e1ec77803cca3d33b8ad"
  }, {
    "url": "src/assets/images/hero_madagascar_fleet_1798294856804.jpg",
    "revision": "ac41a8a45a6cbda3835d75fe84a7f44f"
  }, {
    "url": "assets/workbox-window.prod.es5-XocebZZQ.js",
    "revision": null
  }, {
    "url": "assets/purify.es-tjoRqKlB.js",
    "revision": null
  }, {
    "url": "assets/index.es-C3I20SmZ.js",
    "revision": null
  }, {
    "url": "assets/index-CiWB2A3i.css",
    "revision": null
  }, {
    "url": "assets/index-Bdm5ZDcz.js",
    "revision": null
  }, {
    "url": "assets/html2canvas-D4rBGYdR.js",
    "revision": null
  }, {
    "url": "assets/aistudio/image_9d077444.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_8ec5cba4.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_2660e1b3.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_0606464e.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "97ec15de3db6d794122e819706ef4126"
  }, {
    "url": "favicon.ico",
    "revision": "71f0645ffa432399af12ee87fb3cbd1f"
  }, {
    "url": "icon.svg",
    "revision": "827812de0a44cb3dd249ba858403f39d"
  }, {
    "url": "manifest.webmanifest",
    "revision": "24bdb42c3d40241afcbc043b23ff6019"
  }, {
    "url": "pwa-192x192.png",
    "revision": "7d90b2d4f6f936285bda09f42fe922d1"
  }, {
    "url": "pwa-512x512.png",
    "revision": "973f47b13b5ea9d9566c3e9d00650bfa"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "71281c12123f49515c988c2e63f878fc"
  }, {
    "url": "manifest.webmanifest",
    "revision": "028f1070065571fc5892411ef1573ee5"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html")));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 10,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
