'use strict';

/* =========================================================================
   0. Appearance from the OFFDESK OS
   =========================================================================
   The OS holds one Appearance setting (system, offdesk, offdesk-dark, light,
   dark or 1984) and hands it to the board two ways: a ?theme= parameter on
   load, and an {type:'offdesk:theme', theme} message each time it changes.
   The value becomes data-theme on <html>, which board.css and Tenon already
   read, and which the script at the top of index.html turns into the theme's
   classes (offdesk is the OFFDESK theme in light, offdesk-dark in dark);
   `system` removes the attribute, which is the OFFDESK theme following
   prefers-color-scheme. The
   board has no appearance setting of its own, so there is no choice to keep.
   Opened on its own, with no parameter and no parent frame, this does nothing.
   "Theme" in the rest of Bench means a group of tasks under a bucket, which is
   why nothing here uses the word beyond the wire format.

   Loaded first, so the palette is set before the board paints. Wrapped so it
   adds no globals to the scripts that follow. */
(function () {
  const VALID = ['system', 'offdesk', 'offdesk-dark', 'light', 'dark', '1984'];

  function applyAppearance(value) {
    if (VALID.indexOf(value) === -1) return;
    const root = document.documentElement;
    if (value === 'system') delete root.dataset.theme;
    else root.dataset.theme = value;
  }

  const framed = window.parent !== window;

  /* The OS's origin, when the browser will say: the frame's parent. */
  function osOrigin() {
    try {
      if (location.ancestorOrigins && location.ancestorOrigins.length) return location.ancestorOrigins[0];
    } catch (e) { /* fall through */ }
    try { return document.referrer ? new URL(document.referrer).origin : ''; } catch (e) { return ''; }
  }

  const fromUrl = new URLSearchParams(location.search).get('theme');
  if (fromUrl !== null) applyAppearance(fromUrl);

  if (framed) {
    window.addEventListener('message', function (event) {
      if (event.source !== window.parent) return;
      const origin = osOrigin();
      if (origin && origin !== 'null' && event.origin !== origin) return;
      const data = event.data;
      if (!data || data.type !== 'offdesk:theme') return;
      applyAppearance(data.theme);
    });
  }
})();
