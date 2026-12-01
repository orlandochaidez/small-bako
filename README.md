# 🌴 Small Bako — Downtown Bakersfield miniature city

An experimental stylized 3D city viewer built with **Three.js** and **OpenStreetMap**. Separate from the Porterville project.

## Optional Google Photorealistic 3D Tiles viewer
Visit `google-3d.html` (or click **Google 3D** in the miniature app) to enter your own **Google Maps Platform Map Tiles API** key. The viewer uses CesiumJS to stream tiles directly from Google, displays attribution, and does **not** save the key into the repository. An optional **Remember this key on this device** checkbox stores it in that browser's localStorage and automatically loads Google 3D on later visits (not encrypted or appropriate for a shared computer). Without opting in, it is not persisted. Requests transmit the browser-provided key directly to Google, where usage may be billable.

Enable Map Tiles API and billing in your Google Cloud project, restrict the key to the Map Tiles API and appropriate website HTTP referrers such as `https://orlandochaidez.github.io/*`, and configure usage quotas/budget alerts. Budget alerts are not hard spending caps. This optional viewer does not replace the OSM miniature app, which still runs without a key.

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
