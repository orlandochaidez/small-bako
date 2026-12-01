# 🌴 Small Bako — Downtown Bakersfield miniature city

**NEW:** Public-ready live photorealistic viewer starter is in [`photoreal/`](photoreal/) (Cesium frontend + Google Cloud Run proxy with Secret Manager). See [`photoreal/DEPLOY.md`](photoreal/DEPLOY.md) for the required one-time Cloud Run setup. The public page deliberately shows a setup message until the backend URL is configured; no API key is committed and visitors will not enter one.

A Bakersfield miniature-city project built using OpenStreetMap data, illustrated Canvas 2D rendering, and an optional Three.js or Google 3D viewer. Separate from the Porterville project.

## Main illustrated map (v1.3)
The front page `index.html` displays an original, isometric, illustrated downtown map generated from the repository's `data/downtown.json` OSM snapshot by `illustrated.js`. No image generation API, Google Tiles API, or Google tile-derived artwork is used to produce it.

- Pan by dragging, zoom with scroll/buttons, click the top of buildings for their names, and jump to the mapped Fox Theater or Padre Hotel.
- **v1.3:** more hand-drawn decorations, all generated free from our original Canvas code: clipped roof skylights, illustrated solar panels, rooftop hatches, geometric flower murals on select façades, small fictional storefront signs, street lamps and planters near mapped roads. These are artistic additions and not a surveyed inventory, or actual store names. Tile manifest v4 causes the illustration to rebake and avoids reusing old cached tile art.
- **v1.2:** a separate `labels.js` Canvas overlay shows real named OSM streets from `data/downtown.json`, with collision-avoidance, and badges for selected OSM-mapped landmarks. Toggle with **Hide labels / Show labels**. Labels are rendered dynamically on top of baked tiles so label density stays legible as you pan and zoom. No Google API key required. The map snapshot contains 31 distinct OSM road names; landmark labels only appear for mapped features.
- **v1.1:** stylized crosswalks at selected OSM road junctions are part of the static artwork. A separate `traffic.js` canvas animates small cars along mapped road segments at runtime, with an on/off button and reduced-motion preference respected. All road markings and cars are decorative simulations, not survey-accurate crosswalk records or live traffic data.
- v1.0 adds distinct building styles, storefront awnings and windows, façade trim, rooftop machinery and parapet accents, and special illustrated sign/roof palettes for OSM-mapped **Majestic Fox Theater** (way 59516616) and **Padre Hotel** (way 59480517). These are stylized interpretations, not measured architectural reconstructions.
- v0.9 adds deterministic decorative palm trees and parked cars along selected streets. These are illustration props and **not** actual surveyed tree or parked-vehicle locations. The same graphics are baked into the tile artwork when the baking workflow runs.
- **Save illustration** exports the currently visible map as a PNG.
- Building footprint outlines use OSM geometry; heights are estimated where missing. Colors, roofs, windows, and shadows are original procedural artistic approximations, not photographic survey data.
- A GitHub Actions workflow now **bakes a 4×4 atlas of 768-pixel PNG tiles** from this same Canvas illustration using a headless Chromium browser. The script is `scripts/bake_tiles.cjs` and the workflow is `.github/workflows/bake-tiles.yml`.
- Once the workflow commits the v4 `tiles/manifest.json` and 16 updated PNG files, the main viewer automatically uses the pre-rendered tile atlas at normal zoom and seamlessly falls back to the live drawing engine at close zoom or whenever tile assets are unavailable.
- Click **Save illustration** to export a PNG from the browser. GitHub Actions can be manually rerun to regenerate the shared tile atlas after code or OSM edits.
- These first tiles use one fixed render resolution, not a complete multi-resolution pyramid. Building quality, tiling levels, and better labels remain future work.
- The previous interactive Three.js miniature remains in `three.html`, and Google photorealistic tiles remain optional at `google-3d.html`.



## Photorealistic aerial view (live, no Google content storage)
Open `google-3d.html` for an aerial view similar in perspective to a photographed miniature city. The page uses **CesiumJS** with live Google Photorealistic 3D Tiles and now defaults to a north-up orthographic camera tilted about 48° downward. Use **Aerial**, **Perspective**, **Closer**, and **Wider**; **Hide controls** keeps the view uncluttered.

- Change the area center in `google-3d.html`: `centerLon=-119.0187, centerLat=35.3733`.
- Change the initial aerial field width in meters at `aerialWidth=800` (the Closer button can reduce this to 140 m). Height in `Cartesian3.fromDegrees(...,1500)` is camera altitude, not terrain elevation. Exact appearance varies with tiles and camera.
- The API key stays in your browser only if you opt in to Remember. It is never committed to GitHub.
- This mode **does not use a Node proxy, persistent Google tile cache, headless mass screenshot capture, or a DZI pyramid made from Google's imagery**. Google Maps Platform restricts storing/rehosting or repurposing Google content except as specifically permitted; consult the [official Map Tiles API policies](https://developers.google.com/maps/documentation/tile/policies).
- Unlike our OSM illustration pipeline, live Google tile requests may incur charges. Keep key restrictions and usage quotas configured.

## Optional Google Photorealistic 3D Tiles viewer
Visit `google-3d.html` (or click **Google 3D** in the miniature app) to enter your own **Google Maps Platform Map Tiles API** key. The viewer uses CesiumJS to stream tiles directly from Google, displays attribution, and does **not** save the key into the repository. An optional **Remember this key on this device** checkbox stores it in that browser's localStorage and automatically loads Google 3D on later visits (not encrypted or appropriate for a shared computer). Without opting in, it is not persisted. Requests transmit the browser-provided key directly to Google, where usage may be billable.

Enable Map Tiles API and billing in your Google Cloud project, restrict the key to the Map Tiles API and appropriate website HTTP referrers such as `https://orlandochaidez.github.io/*`, and configure usage quotas/budget alerts. Budget alerts are not hard spending caps. This optional viewer does not replace the OSM miniature app, which still runs without a key.

## Google 3D world editor
The optional `google-3d.html` viewer includes a basic world editor. After Google's live 3D tiles load:
1. Enter a name, choose an object type (landmark, tree marker, note, or placeholder building), and click **Place on map**.
2. Click visible 3D surfaces to place georeferenced objects. Use the object list to zoom to or remove objects.
3. Edits auto-save to this browser's localStorage. **Export world JSON** for a backup.
4. To publish a shared world, replace the repository's `world/world.json` with the exported JSON and commit it. Other visitors without local edits load that shared version.

The editor stores user-created object names/types and latitude, longitude, and elevations **only**. It neither saves nor redistributes Google's tiles. Local drafts do not automatically publish to GitHub. Clear this website's browser storage to return to the latest published world. The current objects are primitive markers and placeholders, not full landmark models; later versions can add glTF models and transformations.

## Geographic compass for isometric navigation

A small, always-on 🧭 compass rose floats on the map with **N/E/S/W** labels. The map uses a fixed isometric projection rather than a north-up plan view: geographic north projects **up and right, approximately 60° clockwise from screen up**. The needle and all four cardinal labels are positioned by the same coordinate transform that projects OSM street and building data, so they stay accurate while panning and zooming. Clicking the compass opens a short explanation; click again or press Escape to close. The widget scales down on narrow screens and is keyboard accessible.

This is a **map orientation indicator only**—it does not use the device magnetometer, GPS heading, or rotate the map. Its independent overlay does not become part of pre-rendered tile artwork, and changing it does not require rebaking the map. `window.smallBakoCompassState()` provides the calculated north angle for browser tests.

## Full-corridor pre-rendered map tiles (v5)

The main illustrated map now prefers a **70-tile WebP atlas (10 columns × 7 rows, 768 px each, baked at 1.6x)** covering the actual OSM mapped area from Downtown Bakersfield through Brundage Lane. Tile images are drawings produced by our own Canvas map renderer from OpenStreetMap geometry; not satellite imagery, commercial aerial photos, or inferred live building observations.

- **Fast panning and moderate zoom:** The base map draws nearby decoded tile images rather than reconstructing thousands of polygon walls, storefront awnings, parked cars and foliage at every navigation frame. Individual image requests are lazy-loaded in closest-first order, limited to five concurrent downloads and a bounded decoded-image cache. The user never downloads all 70 tiles just to see Downtown.
- **No holes or blank areas:** The map keeps its original live vector renderer as a fallback until all visible tiles have loaded, if the atlas is stale/missing, when the viewport extends beyond the atlas, or when zoomed closer than the native bake resolution (about 1.7x). At close zoom, the original live OSM geometry and detailed facades remain sharp. The real streets and buildings still support clickable details, Street Check, pan/pinch and export.
- **Unchanged live layers:** Real aircraft, timestamped bus/train observations, GET stop markers, OSM railways, miniature motion, storefront signs, weather, and Bakersfield daytime lighting are still independent overlays on the original map coordinate system. The selected Street Check road highlight draws on top of baked streets.
- **Automatic rebuilds:** The GitHub Actions workflow \`.github/workflows/bake-tiles.yml\` regenerates compressed WebP from the same renderer and OSM snapshot when mapping code or road/building data changes, and after the real OSM refresh workflow finishes. The bake script writes a source SHA-256 fingerprint to \`tiles/manifest.json\` and validates whole-map geographic coverage; it commits tile images only after image, integrity and full interactive browser tests pass. Once baked, v4 PNG atlas files are retired.
- **Debug state:** \`window.smallBakoTileState()\` exposes atlas availability, live-vs-tile render mode, visible/loaded images, cache/network counts and bake fingerprint. \`window.smallBakoRenderStats()\` includes tile frame counts and retains all original vector-renderer counters.

First visits still download the required mapping data for precise object picking and live overlay geometry. Rendering and tile-image caching primarily reduce repeat navigation work; actual startup speed depends on connection, device and browser cache.

## Rendering and navigation performance (new)

The illustrated city now runs a faster lightweight draw path without removing real map features or changing the underlying OpenStreetMap geometry.

- **Viewport culling:** isometric bounding boxes for roads and buildings are calculated once when loading the OSM snapshot. The base canvas no longer spends frames drawing blocks offscreen or recomputing the 3,769-building paint order. Building clicking uses the same cached order and bounds.
- **Smooth scroll/pinch:** wheel zoom follows the actual pixel/line delta instead of jumping about 19% every wheel event. Pointer moves, pinches, and map-view notifications are coalesced into browser animation frames.
- **Responsive gesture detail:** while the user drags or scrolls, the renderer temporarily omits expensive decorative trees, rooftop structures and building façade subdetails; after about 185 ms idle it automatically redraws at full detail.
- **Retina and overlays:** the base-map high-DPI draw resolution is capped at 1.5x; illustrated cars, buses and trains run at up to ~30 FPS instead of painting on every monitor refresh. Decorative night light glows reuse a small cached canvas sprite.
- **Load/revisit:** the large OSM file, directory, scheduled GET stop file and railway geometry use normal browser caching rather than forcing a fresh download on every page load. Fresh observed airplane/transit feeds and weather still retain their independent freshness checks.
- **Street labels:** names and midpoint anchors are indexed when the road snapshot becomes ready instead of recalculating every time the camera moves.

The renderer exposes `window.smallBakoRenderStats()` for non-user-facing diagnostics (visible road/building count, render count, quick interaction frames, latest draw duration, zoom and backing pixel ratio). Browser regression tests verify offscreen geometry is actually culled, small wheel deltas zoom smoothly and the full-detail idle redraw returns. No performance benchmark guarantees a specific device's FPS; slower phones and hardware still vary.

## Agency stops, route connections and Bakersfield daylight

**Real GET bus stop markers:** The `🚏 Hide/Show stops` control in the live-transit panel toggles published Golden Empire Transit stops, with stop/platform IDs, official scheduled route associations and names. Tapping a marker shows published route badges and a link to GET service information; clicking `📍 Downtown hub` zooms to a real Downtown Transit Center platform. Nearby bus stops are drawn at the feed's exact provided positions (no inferred curb placement, no promised arrivals). Stop clusters expand when you zoom in.

**Source and updates:** `scripts/fetch_transit_stops.py` downloads the agency's official static GTFS archive (stops.txt, routes.txt, trips.txt, stop_times.txt) and joins scheduled trips to published stop-route connections. `.github/workflows/refresh-transit-stops.yml` updates `data/transit-stops.json` weekly when successful; failed refreshes retain the previous map. Live bus markers, if observed, link reported GTFS route IDs to agency route short/long names. Clicking a real vehicle shows its last reported position, timestamp, and speed/trip if supplied; this is **not** a stop ETA.

**Nearby Amtrak station:** Bakersfield Amtrak (BFD), 601 Truxtun Avenue, is east of the current miniature's mapped footprint. The panel links to [Amtrak's actual BFD station](https://www.amtrak.com/stations/bfd.html) but deliberately does not draw the station at a false position on an unmapped block. The Downtown Transit Center is actually within the mapped area.

**Clock-aware day/night:** `time-lighting.js` overlays a creative warm-sunset and cool-night miniature look; local clock uses the IANA `America/Los_Angeles` time zone. Auto mode follows real Bakersfield time and today's Open-Meteo estimated sunrise/sunset, with a clearly labeled approximate-clock fallback if live weather is unavailable. Day/Sunset/Night are explicit manual **creative previews**, not current conditions. Small streetlight-like glows are stylized road art, not verified lamp positions or actual streetlight operation. This is independent of the existing weather animation, cars, aircraft and businesses.

## Buses, trains and planes — observed positions vs miniature movement

The illustrated front page now has separate 🚌 Buses, 🚆 Trains and ✈️ Aircraft switches. These overlays work alongside panning, zooming, weather, businesses and the existing illustrated miniature. They are not for navigation or actual arrival information.

**Observed aircraft:** the original adsb.lol/adsb.fi community receiver snapshots (ODbL) are refreshed by the aircraft-feed branch about every five minutes; symbols require recent georeferenced observations and can disappear when no aircraft are reported.

**Observed buses:** scripts/fetch_transit.py reads the published GTFS-Realtime vehicle positions from [Golden Empire Transit](https://get.connexionz.net/rtt/public/utility/gtfsrealtime.aspx/vehicleposition) and attempts the [Kern Transit](https://api.goswift.ly/real-time/kern-transit/gtfs-rt-vehicle-positions) feed. The Kern Transit feed may require credentials (HTTP 401); no Kern locations are invented if unavailable. Only recently observed vehicle positions are shown.

**Observed trains:** the unofficial community project [Amtraker](https://amtraker.com) supplies reported Amtrak train positions (ODC-By 1.0). This is not an official Amtrak developer data service or a guarantee all trains are tracked. The train observations are never extrapolated into fictional future positions.

**Scene animation:** Original miniature buses move on actual OSM street centerlines and illustrated model trains move along actual [OSM](https://www.openstreetmap.org/copyright) mapped railway tracks. The independent 🎨 Show/Hide model motion switch controls these. They are artistic simulations — NOT the observed GET routes, actual active train services, live schedules, traffic congestion, or GPS fixes. The scripts/fetch_rails.py extractor publishes data/railways.json before model trains can animate.

**Outage and freshness:** .github/workflows/transit-refresh.yml publishes compact observations to the transit-feed branch every ~5 minutes, subject to GitHub scheduling delays. Old snapshots expire. If a live feed is unavailable, no observed vehicle is fabricated. The separate miniature animations can still run over real map geometry. Integration tests run from .github/workflows/test-live-map.yml.

## Illustrated real-name storefronts (new)
  
The **🏬 Mini storefront signs** option inside the Businesses panel paints original tiny awnings, doors, windows, and name placards above georeferenced OSM/Overture point markers at closer zoom. Press **✨ Showcase** to jump to a mapped example (the OSM-mapped Padre Hotel building). Click an illustrated sign to open its real mapped business details, or turn the artwork off to return to ordinary pins and names. Art is drawn at runtime, not baked into the basemap.

**Accuracy boundary:** These miniature façades, awnings, painted name placards, colors and icons are fictional stylized artwork; they are **not real signs, storefront photographs, licensed logos, verified tenants or surveyed entrances**. The names and point coordinates come from mapped source data. Cards only follow a building centroid when that building's OSM way ID or normalized mapped building name matches the place; otherwise the card remains visibly tethered to the **mapped point**, not an assumed neighboring building. We never guess a storefront's building from proximity alone.

The storefront drawing and strict matching live in `storefront-art.js`, with browser and unit regression tests in `scripts/test_live_layers.cjs` and `scripts/test_storefront_art.cjs`. Collision avoidance, a cap on illustrated signs per viewport and close-zoom thresholds keep the map legible.

## Real mapped businesses (expanded directory)

Use **🏪 Businesses** in the illustrated map to browse named point locations. This is a map directory, not a verification of current trading status, exact storefront entrances, or actual building signage.

- Sources: OpenStreetMap (ODbL) and high-confidence Overture Maps Places (source-dependent CDLA Permissive / Apache licenses). The merged JSON records their source and identifiers. Attribution is visible in place detail panels. Overture documents potential duplicate/junk records and its confidence scores as *existence* estimates, not proof a place is open.
- Geographic scope remains the same OSM illustration footprint: 35.3525–35.3792 N, -119.0265–-119.0115 W (Downtown through Brundage Lane). Distant Bakersfield neighborhoods are not silently dropped into the downtown map.
- The importer in `scripts/merge_overture_places.py` requires >=0.95 Overture existence confidence, excludes explicitly closed records, checks names/coordinates, and deduplicates against nearby OSM points. This filter is conservative but not perfect.
- Business features: search by name/address/type; filter food, shops, services, hotels, culture and civic; cluster nearby pins when zoomed out; display real mapped names at close zoom; click for source/details, directions, website or phone where mapped; save favorites locally on your own device; export the current filtered list to CSV.
- The refresh workflow `.github/workflows/refresh-businesses.yml` runs weekly and on changes to the importer. It downloads an updated OSM extract when available, uses the official Overture client to extract the current places release, and publishes only after validation. The site reads the last committed `data/businesses.json` and does not perform third-party bulk map-data downloads in visitors' browsers.
- No displayed hours, business ratings, occupied storefront assignments or unverified business logo artwork are inferred from this dataset. Google Maps Directions is a link to coordinates, not a Google Places data source.

## Run locally
Run `python3 -m http.server 8000` in this directory, then visit http://localhost:8000.

## Deploy
In GitHub repository **Settings → Pages**, choose **Deploy from a branch**, branch **main**, folder **/(root)**. The expected URL is https://orlandochaidez.github.io/small-bako/ once Pages is enabled and deployed.

## Controls
Left-drag pans; right-drag rotates; scroll/pinch zooms. Buttons reset the camera, reload data, and toggle simulated cars.

## v0.6 miniature architecture
- Procedurally place storefront awnings and doors, ground-floor display windows, façade trim, and simple parapet lips on selected buildings.
- Share geometry and batch repeated details with GPU instancing; layouts are illustrative and derived from OSM footprints, not verified façade measurements.
- Fox Theater location, OSM geometry, building picking, traffic toggle, and orthographic camera are retained.

## v0.5 miniature city visual system
- Orthographic isometric-style camera with zoom controls and responsive framing.
- Soft warm fill lighting, pastel roofs, shared building material palettes and merged rooftop/silhouette outline geometry.
- GPU-instanced windows and rooftop equipment, reducing draw calls for repeated objects.
- Fox Theater button and clickable building names remain available.
- All building footprints, roads and available names are loaded from `data/downtown.json`, refreshed by `.github/workflows/refresh-map.yml` with `scripts/fetch_osm.py`.
- Building heights are estimated when OSM has no height data; roofs, windows, cars, trees and theater façade are decorative approximations.

## Data and limitations
The displayed geometry uses a static snapshot of OpenStreetMap building footprints and roads. Missing heights are estimated; trees and cars are simulated, not surveyed. A clearly marked illustration grid is used if the local dataset cannot be loaded. Requires internet access for the Three.js CDN, but does not request Overpass on each page view.

No Google key, paid API, or OpenAI API is used. OpenStreetMap data © OpenStreetMap contributors (ODbL): https://www.openstreetmap.org/copyright. Three.js is MIT-licensed.
