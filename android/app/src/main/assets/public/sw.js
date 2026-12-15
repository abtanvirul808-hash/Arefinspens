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
    "url": "registerSW.js",
    "revision": "1872c500de691dce40960bb85481de07"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "7fb70ef73ba31986b08b2fc4706b8886"
  }, {
    "url": "pwa-512x512.png",
    "revision": "f1d7eee35ec5346ca83801720043a7ca"
  }, {
    "url": "pwa-192x192.png",
    "revision": "2dc2512205a94352ad87962204252fc4"
  }, {
    "url": "offline.html",
    "revision": "0dc0b05c99017236a7d462900896ae68"
  }, {
    "url": "index.html",
    "revision": "9686a893819c32a6f03dad67cc9ece00"
  }, {
    "url": "favicon.png",
    "revision": "45b07dc5f6b52e7eb07a89c7911c54ea"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "975f4d8bac148a8ef941cc1a2b69b46d"
  }, {
    "url": "assets/web-Pr6Q4RaA.js",
    "revision": null
  }, {
    "url": "assets/web-DvKMONG9.js",
    "revision": null
  }, {
    "url": "assets/web-CVdQh7EW.js",
    "revision": null
  }, {
    "url": "assets/vendor-react-Bzkohmba.js",
    "revision": null
  }, {
    "url": "assets/vendor-icons-a9WjdTgN.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-firestore-B5umO-jy.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-auth-CO-Wlxne.js",
    "revision": null
  }, {
    "url": "assets/rolldown-runtime-WkwZ5CU-.js",
    "revision": null
  }, {
    "url": "assets/index-BwrYn0sf.css",
    "revision": null
  }, {
    "url": "assets/index-B226sCWh.js",
    "revision": null
  }, {
    "url": "assets/fuzzySearch-CjzZdyHy.js",
    "revision": null
  }, {
    "url": "assets/esm-DXIWXtWR.js",
    "revision": null
  }, {
    "url": "assets/esm-DOdo5xK2.js",
    "revision": null
  }, {
    "url": "assets/esm-Cf1sMHxE.js",
    "revision": null
  }, {
    "url": "assets/esm-CKvOQI_u.js",
    "revision": null
  }, {
    "url": "assets/TrackOrderPage-CTKF6118.js",
    "revision": null
  }, {
    "url": "assets/StoreOverlays-CE8wSRjz.js",
    "revision": null
  }, {
    "url": "assets/SecondaryPages-CQuFpY0n.js",
    "revision": null
  }, {
    "url": "assets/SearchOverlay-CKlXy4Qu.js",
    "revision": null
  }, {
    "url": "assets/SafeImage-ELx0vaQA.js",
    "revision": null
  }, {
    "url": "assets/ProductDetailsPage-BhuFkfRb.js",
    "revision": null
  }, {
    "url": "assets/EmailVerificationGate-l2BhYx7U.js",
    "revision": null
  }, {
    "url": "assets/CheckoutPage-C-p4GfyE.js",
    "revision": null
  }, {
    "url": "assets/CataloguePage-VMg954ZS.js",
    "revision": null
  }, {
    "url": "assets/CartPage-x0XK8fSQ.js",
    "revision": null
  }, {
    "url": "assets/CartItemVariantEditor-KXxRbnxE.js",
    "revision": null
  }, {
    "url": "assets/AuthActionScreen-BmoLDZSF.js",
    "revision": null
  }, {
    "url": "assets/AdminModal-Cohyc_xd.js",
    "revision": null
  }, {
    "url": "assets/aistudio/screenshot_2_f292911a.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_e5cb8ffa.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_caeb35f4.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_c9b58b1e.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_aed575f6.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_aa8f8290.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_81df0092.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_73aae6ee.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_2f268a04.png",
    "revision": null
  }, {
    "url": "assets/aistudio/image_27a66c77.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Sleek_Yellow_Gradient_Pen_on_Marble_eb1cb6af.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Red_Pen_Nib_and_Cube_Emblem.png",
    "revision": null
  }, {
    "url": "assets/aistudio/RADIANT HD Pen on Marble.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Golden_Pen_Nib_and_Cube_Emblem_9335b381.png",
    "revision": null
  }, {
    "url": "assets/aistudio/CoralCaID Pen on Marble Elegance.png",
    "revision": null
  }, {
    "url": "assets/aistudio/Arefin_s_Pen_Neon_Homepage_f0a52358.png",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "975f4d8bac148a8ef941cc1a2b69b46d"
  }, {
    "url": "favicon.png",
    "revision": "45b07dc5f6b52e7eb07a89c7911c54ea"
  }, {
    "url": "offline.html",
    "revision": "0dc0b05c99017236a7d462900896ae68"
  }, {
    "url": "pwa-192x192.png",
    "revision": "2dc2512205a94352ad87962204252fc4"
  }, {
    "url": "pwa-512x512.png",
    "revision": "f1d7eee35ec5346ca83801720043a7ca"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "7fb70ef73ba31986b08b2fc4706b8886"
  }, {
    "url": "manifest.json",
    "revision": "39a53d6077c581dbaa35786daa6094d6"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("index.html"), {
    denylist: [/^\/api\//]
  }));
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
