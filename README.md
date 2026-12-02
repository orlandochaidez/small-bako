# 🌴 Small Bako — Downtown Bakersfield miniature city

The main illustrated city is hosted on GitHub Pages. The independent, key-free [`three.html`](three.html) miniature viewer also remains available. **The former Google 3D / photoreal paid-API viewers have been retired for security and cost control.**

A Bakersfield miniature-city project built using OpenStreetMap data, illustrated Canvas 2D rendering, and an optional key-free Three.js viewer. Separate from the Porterville project.

## ☰ Clean-map navigation and closable information panels (December 2026)

Small Bako's crowded bottom controls have been moved into a single **☰ Menu** button in the bottom-right corner, **closed by default** on desktop and phones. The scrollable, compact drawer groups every existing button into **Explore & Property**, **Appearance & Labels**, **Movement & Vehicles**, and **View & Share**, retaining the original feature IDs, pressed states, official GIS/zoning filters, live data, and event handlers. Touch the backdrop, tap **×**, press Escape, or choose a feature to close the drawer. Map panning, pinch-to-zoom and keyboard `0` reset still work. No extra UI framework or paid mapping API is needed.

The **top-left Small Bako search/compass panel** has its own **×**; the **live Bakersfield weather panel** has a separate **×** next to its older collapse control. Closing one has no effect on the other or on current layer/vehicle selections. Small, accessible **🔎 Map info** and **🌤️ Weather** corner buttons restore them. The menu also contains **✨ Clean map**, which closes both panels and dismisses any open building/business card without altering mapped GIS layers, and **↩ Show panels** to reopen them. If both panels are hidden, even the extra attribution bubble is hidden for an unobstructed map (source credits remain accessible through official linked data and the README). The three compact restore/menu buttons remain available.

Header/weather visibility choices are stored locally in the visitor's own browser, not in GitHub and not in the APN watchlist. They persist after refresh and are never used to disable background weather updates, real parcel selection, saved notes or other map logic. Weather still has its independent expand/collapse behavior for narrower screens. `ui-layout.js` uses the compact menu launcher rather than the hidden drawer for footer offsets and measures only visible panels to prevent mobile overlap. `scripts/test_clean_map_ui.cjs` and `.github/workflows/test-clean-map-ui.yml` verify desktop/phone menu behavior, panel dismissal/restoration, local preferences, controls, camera preservation and zoning integration. Existing browser test scripts were updated for the new button locations.

## Main illustrated map (current)

The public website is [Small Bako](https://orlandochaidez.github.io/small-bako/). It draws real OSM road centerlines and building outlines from `data/downtown.json` with original miniature-style Canvas artwork. The city runs from Downtown to Brundage Lane.

- **Move around:** drag or touch to pan; mouse wheel, pinch, or `+`/`−` buttons to zoom. The compass rose shows true geographic north in the fixed isometric projection.
- **Places and details:** tap buildings, real named businesses, mapped street names and bus-stop markers for more information. The landmark buildings are still clickable and searchable; their dedicated shortcut buttons, along with Downtown and Brundage shortcuts, have been removed for a cleaner toolbar. The Full Area button and zoom controls remain.
- **Efficient artwork:** the current atlas is **v5: 70 lazy-loaded WebP tiles**, not the previous 16 PNG tiles. Sharp live vectors render automatically up close, while tiles accelerate browsing at normal zoom.
- **Live information:** reported aircraft, bus and train positions are separate, timestamped observations. Additional cars, buses, trains, trees and weather visuals are illustrated or simulated and never presented as live GPS positions.
- **Artwork vs reality:** streets and footprints come from OSM, but most building heights, colors, rooftop details and decorative vehicles are approximations rather than surveys. Use Street Check to inspect the OSM source.

See the dedicated sections below for the atlas, interactive layers, weather, and compass. Older versions exist in Git history for rollback; historical Google 3D content must NOT be redeployed.

## Google 3D API retirement and REQUIRED Google Cloud shutdown (December 2026)

The Google tile-backed 3D experiments have been **disabled in the published GitHub Pages source**:

- `google-3d.html` and `photoreal/index.html` are inert retirement pages: no Cesium library, Google API key input, map tile loading, or backend call.
- `three.html` no longer offers a Google 3D button, and the normal illustrated map uses no Google Maps API.
- `photoreal/app.js` and `photoreal/config.js` no longer contain a tile proxy address or Google API calls.
- The repository's `photoreal/server/index.mjs` has been replaced with a safe **HTTP 410** response for every request and **does not read any API key**. This source change affects **future deployments only**, not a previously deployed Cloud Run instance.
- Visiting `google-3d.html` now attempts to clear the old browser-stored API key on that device (`small-bako-tiles-key-v1`). Browser cache or old versions and Git history can still exist.

**Critical: A previously deployed public Google Cloud Run service does NOT shut down when GitHub Pages source changes.** The previously configured Cloud Run service was named `small-bako-tiles` in the `us-west2` region. The old server permitted requests with **no Origin header** (CORS is not an authentication system), so simply hiding the page is NOT enough to prevent malicious/non-browser API consumption. Its configuration used the Google Cloud secret/environment variable `GOOGLE_MAP_TILES_API_KEY`. No real API-key value was embedded in the inspected frontend source, but the backend secret could still be active.

**The Google Cloud account owner must complete BOTH actions to stop this paid service:**

1. **Immediately revoke/delete the old Maps Platform API key** in [Google Cloud Credentials](https://console.cloud.google.com/apis/credentials). If the key is used anywhere else, replace it there with a newly restricted key before revoking it. Check recent API usage and billing.
2. **Delete the retired `small-bako-tiles` service** in [Google Cloud Run](https://console.cloud.google.com/run) (`us-west2`), or first lock it down by requiring authenticated invocations as an emergency containment step. Confirm its public endpoint no longer serves tile requests. Existing deployments are outside the GitHub repository and cannot be disabled by edits here.

Do not recommit keys, re-enable the tile proxy, or redeploy old Git history. Public source removal is **not** Google Cloud key revocation or a guarantee about past billing. The main Small Bako weather, planes, routes, businesses, GIS parcels, zoning, and saved-property watchlist do not depend on this paid Google 3D service.

## Repository cleanup audit (December 1, 2026)

Small Bako's active `main` tree contains **127 files totaling approximately 3.7 MiB**. Most bytes are actual map resources: `data/downtown.json` (~2.06 MB), `data/businesses.json` (~154 KB), and the **70 WebP atlas files (~1.21 MiB combined)**. The old v4 PNG tiles are **already removed** (zero current PNG atlas files). The v5 tile images must remain in the repository for fast browsing and its 70-tile integrity checks.

All three remote branches serve a purpose: `main` publishes the website; `aircraft-feed` and `transit-feed` publish position snapshots without rebuilding GitHub Pages. Deleting either feed branch would break the corresponding live data connection.

The key-free `three.html` + `main.js` remains optional. The paid Google 3D and photoreal viewers have **now been intentionally retired**; any legacy source or editor files should not be redeployed. Shutting down the remote Google Cloud Run deployment and revoking the API key still requires separate Google Cloud account actions.

The repository's larger reported Git storage includes historical commits, which are useful rollback points. Deleting a current file does **not** delete it from Git history; rewriting Git history to reclaim storage can break refs and should not be done casually. The safe housekeeping policy is to remove clearly obsolete generated artifacts or inaccurate documentation, retain live resources and backups, and periodically audit for new redundant files.

## 🎨 Color Studio — illustrative city art controls (December 2026)

The **🎨 Colors** control in Small Bako's bottom toolbar opens a compact, optional artistic palette editor in the header. It provides four reusable looks: **Classic** (the original untouched color map), **Color Pop** (default for new visitors), **Golden**, and **Pastel**. A **Color intensity** slider (0–100%, initial 70%) changes the overall base illustration's vibrancy, and **Add playful rooftop color accents** selectively shades *illustrative, untagged flat roofs* using deterministic pastel hues. Known tagged roof colors/shapes and specific landmarks are deliberately exempt, so an official paint/color annotation is not overwritten. Rooftop accents are decorative paint over the existing georeferenced isometric building geometry, NOT evidence of real roof color.

The palette works equally on the cached **70 WebP tiles** and on close-range live vectors, without downloading extra real-estate data or forcing a new atlas bake. The selected theme, intensity and rooftop toggle persist **in browser-local storage**, and **Classic** restores the original appearance. The **Done** control collapses the editor while keeping colors active. On small screens the editor compacts the weather panel and folds competing zoning controls; the underlying zoning layer remains enabled if already selected. **Save illustration** exports the chosen color treatment and rooftop accents in the PNG.

**Source separation:** Only the original illustrated map base canvas is color-filtered. Real **official zoning legend colors, parcel outlines, agency-published GET bus route colors, business text, weather data and map positions remain untouched**. The creative palettes complement, rather than alter, the existing time-of-day lighting. `color-studio.js` implements the isolated layer; `scripts/test_color_studio.cjs` tests mobile/desktop layout, all four themes, real GIS overlay color isolation, stored preferences and screenshot export. This feature does **not** claim surveyed facade/roof colors or alter the physical map geometry.

## Optional source-backed zoning display (December 2026)

Small Bako has an **🏘️ Zoning** button in the bottom control bar. **The layer is OFF by default** and the `data/zoning.json` snapshot is only fetched the first time someone enables it. The filter panel lives inside the existing compact header, alongside the compass/search field, with non-exclusive category checkboxes for **Residential, Commercial, Industrial, Mixed-use, Public/Civic, Open Space, and Other/Unknown**. Each checkbox is optional, can be changed independently, and **Select all** restores the full view. Hide zoning again to restore the uncluttered miniature city. No zoning downloads or rendering run by default, and the existing parcel/business/GET route toggles keep working independently.

**Verified data:** `data/zoning.json` contains **508 genuine municipal zoning polygons** (about 159 KB) from the [City of Bakersfield official LandUse Zoning GIS layer](https://gis.bakersfieldcity.us/webmaps/rest/services/General/LandUse/MapServer/7). Records carry the actual source `ZONE` code, `DESCRIPTION`, `JURISDICTION`, and `STATUS`. Each official district boundary is clipped and simplified *only for illustration* inside Downtown–Brundage. Broad category color groups are convenience labels **not** official allowed-use conclusions. When zoning is enabled, clicking a mapped district shows its real code and description, and building cards/Property Explorer parcel cards receive an explicitly **point-sampled** zone entry. A tax parcel can cross multiple zoning districts. Missing/outside-source locations are not assigned a fabricated code.

`scripts/fetch_zoning.py` downloads the original ArcGIS GeoJSON and validates complete coverage, boundaries and compact size. `.github/workflows/refresh-zoning.yml` updates the data monthly and after importer edits while keeping prior data if the City GIS feed fails. `zoning.js` is a separate translucent transparent overlay, requiring no WebP map atlas rewrite. `scripts/test_zoning.cjs` tests desktop/mobile mode default-off, lazy-loading, checkbox filtering, source-backed zone codes, popup content, and hiding/reopening. The zoning overlay is **not a survey, recorded zoning certificate, building permit approval, or legal determination**; check official City planning/zoning records before any investment or construction decision.

## ⭐ Parcel watchlist and private investor research (December 2026)

**⭐ Watchlist** in the bottom toolbar is an optional, default-closed saved-APN research panel. Enable **🏠 Property Explorer**, click any genuine cadastral parcel, and choose **☆ Save parcel to watchlist**. Saved polygons have a subtle lavender outline (the selected parcel remains orange), and the toolbar displays the saved parcel count. The watchlist can be opened even when Property Explorer is off. Choose **Edit research** for each saved APN to record manually verified owner/title research status and notes, deal stage (Research, Contact, Due diligence, Offer, Passed), estimated target offer/resale, and free-form due-diligence notes. **Locate on map** navigates back to the mapped parcel and re-enables Property Explorer when needed. You can remove any entry.

For an APN you save, the watchlist lazily reads the existing official `data/zoning.json` snapshot *without turning the zoning overlay on*. It attaches a **point-sampled** City GIS zoning code and description (or explicitly reports no mapped district for the sampled point), along with a verification link. This does **not** mean that a whole lot has the same permitted use, that the land is buildable, or that an owner identity was confirmed. The property editor links to Kern County's Assessor search for independent title/owner checks; **no automatic owner lookup or owner guessing occurs**.

**Storage and portability:** Saved APNs, personally typed notes and status are held in your browser's `localStorage` under `small-bako-parcel-watchlist-v1`, **not sent to GitHub, a cloud account, or external mapping services**. Map and zoning snapshots remain public; only the user's explicit choice to save a parcel fetches the static zoning snapshot. Back up using **Backup JSON** and restore with **Import JSON** (maximum 500 APNs, explicit confirmation on overwriting existing research). **Export CSV** is available for spreadsheets, with spreadsheet formula-prefix protection and a leading-apostrophe convention to preserve eight-digit APNs; JSON is the lossless backup. Clearing browser data or using a different device will not synchronize saved notes. Browser storage is not encrypted and is not suitable for highly sensitive owner/contact records on shared computers.

**Tests:** `scripts/test_property_watchlist.cjs` exercises desktop/mobile save, sampled zoning, local persistence after refresh, edit stages/notes, CSV/JSON export, backup import, removal and navigation. `.github/workflows/test-property-watchlist.yml` runs Playwright Chromium for changes to these modules. The core illustration, official GIS parcel geometry, live transit and default map startup remain unchanged.

## 🏡 Optional vacant land screening (December 2026)

The **🏠 Property Explorer** toolbar control opens a small **Land finder** section in the header. Its **Only lots with no mapped building footprint** checkbox and **Minimum approximate lot size** dropdown are **optional** and OFF / All sizes by default. Gold-highlighted APN parcels are research candidates with no building footprint detected from the map's source-backed OSM + City GIS building snapshot; other APN boundaries remain green. Selecting any parcel shows the official Kern County-assigned APN, source-mapped street address if supplied, approximate area, building-footprint status, and links back to the official Assessor search and City cadastral layer. A click-to-copy APN button remains available. You can close Property Explorer without changing the base illustration, and its data only loads on demand.

**The source-backed importer is upgraded to include all valid City of Bakersfield GIS APNs intersecting the existing Downtown–Brundage mini-city boundary**, not only building-associated parcels. It spatially intersects mapped building footprints with original GIS polygons, rejects tiny geometry overlaps, clips and lightly simplifies *only the displayed outlines*, and deduplicates APNs. It caps the published static data at 3.5 MB to keep GitHub Pages light. The official `scripts/fetch_property_outlines.py` pipeline runs through `.github/workflows/refresh-property-explorer.yml` monthly and when the importer changes, with an offline geometric unit test plus strict bounds, counts and classifications before publication.

**Data refresh safety:** Until an expanded snapshot publishes, the existing 2,413 building-associated outlines remain usable; the candidate-only checkbox stays disabled and the panel says expanded GIS data is pending. The filter never guesses vacancy from old, unclassified data. Official GIS APNs and approximate boundaries are not surveyed title lines. **No mapped footprint ≠ confirmed vacant or developable land.** Sheds, mobile structures, unmapped buildings, active uses, easements, access, zoning and restrictions require on-site and official-record verification. No personal owner data or tax-bill mailing contacts are collected or published.

## Property Explorer and published GET bus route lines (December 2026)

**🏠 Property Explorer:** Tap the **Property Explorer** button to overlay **2,768 published City of Bakersfield cadastral parcel boundaries (as of the December 2, 2026 snapshot)** in the current Downtown-to-Brundage footprint, directly linked to Kern County APNs. Click an outline to see the APN, published parcel site address where present, approximate lot size, assessor lookup link, and explicit warning that these are GIS approximations rather than legal surveys or verified title ownership. The source is [City of Bakersfield GIS Cadastre](https://gis.bakersfieldcity.us/webmaps/rest/services/General/Cadastre/MapServer/1). No owner names or mailing addresses are ingested; a parcel is not necessarily the same as a building or business. `scripts/fetch_property_outlines.py` now collects all valid APNs in the corridor, flags parcels lacking mapped building footprints as screening candidates, simplifies display outlines only, and maintains a strict 3.5 MB output cap; the December 2 snapshot contains 2,768 APNs and 240 potential unbuilt lots (about 658 KB). The independent transparent overlay only fetches the geometry when the mode is enabled and does not require repainting the underlying 70 WebP atlas. Refreshed monthly or after APN import by `.github/workflows/refresh-property-explorer.yml`.

**🚌 Real GET route lines:** The **GET routes** control adds **10 official scheduled bus route geometries** that intersect the miniature (from GET published `shapes.txt`, joined to `trips.txt` and `routes.txt` using the actual route and shape IDs, never straight-line approximations between bus stops). Each line uses the agency's published route color. The **Published GET route** dropdown in the Bako transit panel filters to individual route numbers. The data is clipped to the existing map edges and preserves disconnected sections. This is a STATIC published route overlay, **not current bus locations, live arrivals, guaranteed service, or simulated bus tracks**. The actual bus GPS layer remains independently labeled. `scripts/fetch_get_route_shapes.py` has strict source validation and a 750 KB cap; current `data/get-route-shapes.json` is about 10 KB. `.github/workflows/refresh-get-routes.yml` checks GET's official GTFS feed monthly; it fails safely rather than inventing routes if `shapes.txt` is unavailable.

Both layers are toggled independently from the bottom controls, support small screens, and are tested using `scripts/test_property_get_routes.cjs` on desktop and mobile.

## Unified real-data search and actual mapped street details (December 2026)

**🔎 Search:** The compact header field searches only the existing Downtown Bakersfield–Brundage Lane illustrated corridor; it does **not** claim whole-city address/geocoding coverage. Suggestions include named OSM street centerlines, OSM/City GIS named buildings, the existing 521 OSM/Overture mapped businesses and their posted addresses, plus official Kern County-assigned parcel APNs and mapped parcel addresses. The `search.js` index uses local static data and lazy-loads the 558 KB `data/building-parcels.json` only for number/APN queries. Search never invents an address or requests a third-party geocoder. Choose a hit to smoothly navigate to the real coordinate, with motion-reduction support and pan cancellation, then inspect the actual business or parcel card. Open search with **/** or **Ctrl/Cmd+K**, arrow through matches, press Enter to visit, Escape to dismiss. Real-time owner names are not in the underlying municipal APN export.

**🚦 Source-mapped downtown details:** `data/street-details.json` contains 211 KB of genuine OpenStreetMap node/way coordinates within the exact same corridor: **89 traffic-signal nodes, 125 crossing nodes, 8 stop nodes, 2 building entrances, 1,576 mapped trees, 42 crossing paths, 20 other walking paths, 67 mapped sidewalk paths, and 145 surface parking polygons** in the bounded initial snapshot. `street-details.js` renders their simplified visual indicators on a *separate transparent canvas* over the existing 70 WebP tiles. No tile rebake is needed for this overlay; the map remains lightweight, even with the **🚦 Hide/Show street details** toggle. **Only mapped features appear on this layer**; where OSM does not provide a feature, we leave that detail unclaimed. Signal icons are not live signal-state information; crossings, painted stripes, pavements, and building entrances are approximate artwork. Older decorative palms/cars elsewhere on the illustrated map remain decorative, not surveyed street furnishings.

`.github/workflows/refresh-street-details.yml` refreshes the static OSM source layer monthly and when the importer changes, with proper ODbL attribution. The full-end-to-end `scripts/test_search_street.cjs` checks business/road/address/APN search, the navigation marker, desktop and mobile layouts, and source-attributed signal fixture toggle. No personal owner-data exports or heavy tiled map dependencies were added.

## Real property records: assessor parcel numbers, not guessed owners

Click a mapped building to open **Property & parcel facts**, in addition to the existing footprint/height provenance. Small Bako's new `data/building-parcels.json` matches actual building polygons to official Kern County-assigned APNs from the **City of Bakersfield GIS Cadastre / Parcels** public layer ([source](https://gis.bakersfieldcity.us/webmaps/rest/services/General/Cadastre/MapServer/1)). The importer `scripts/fetch_building_parcels.py` requests public parcel polygons in paginated strips and uses Shapely *polygon intersections*, not closest-address guesses. It distinguishes buildings wholly on a single parcel from buildings that overlap multiple assessed land parcels. A building is not a tax parcel, and neither is necessarily a single owner.

The current snapshot covers **3,921 of 3,981 mapped source footprints** with sufficiently unambiguous parcel intersections: 3,641 single-parcel matches and 280 multiple-parcel matches. The unassociated buildings do not show made-up APNs. The dataset is approximately 558 KB and loads **only when somebody opens a building card** (rather than slowing the initial map startup). Records display APNs, approximate parcel area, mapped site addresses when available, map coverage, and a one-click APN copy control; an official assessor property-search link lets visitors check the real record. Source geometry and associations can be stale or approximate.

**Owner names cannot be inferred from these public GIS fields.** This particular City parcel layer includes APN, ATN and mapping attributes but not current owner identities. [Kern County Assessor GIS data](https://www.kerncounty.com/government/departments/assessor-recorder/property/mapping-gis/gis-data) describes additional owner/assessee and tax-roll tables available through its official dataset program, with access and pricing terms; if obtained appropriately, those can be joined by APN after checking terms and refresh dates. The public Small Bako repository deliberately does **not** bulk republish individual owners' names, personal tax-bill mailing addresses, phone numbers, or guesses based on occupant/business names. A business's name does not prove that it owns the building or land.

`.github/workflows/refresh-parcels.yml` updates the compact official APN associations after the mapped building dataset changes and on a monthly schedule. `scripts/test_live_layers.cjs` checks source-backed APNs at the Fox Theater and Padre Hotel, a building spanning several parcels, source links, and explicit no-owner-data disclaimers. Official sources: [City of Bakersfield Parcel layer](https://gis.bakersfieldcity.us/webmaps/rest/services/General/Cadastre/MapServer/1), [Kern County property search](https://www.kerncounty.com/government/departments/assessor-recorder/property/assessor-property-search), [Kern County assessor GIS data](https://www.kerncounty.com/government/departments/assessor-recorder/property/mapping-gis/gis-data).

## Official Bakersfield building footprints and more real place names

The current map combines **3,771 OSM building footprints** with **210 additional, non-overlapping City of Bakersfield GIS polygons**, for **3,981 mapped building outlines** in the Downtown–Brundage corridor. City source: [Bakersfield GIS / General / Buildings](https://gis.bakersfieldcity.us/webmaps/rest/services/General/Buildings/MapServer/0), specifically the public *Building General Structure Existing Site* layer. The script `scripts/merge_city_gis_buildings.py` downloads published GeoJSON features in bounded strips, rejects invalid and overlapping polygons using Shapely, prioritizes genuine missing downtown geometry, and preserves every OSM building. It caps new additions at 1,100 and enforces a 5.2 MB dataset ceiling so the project stays light on GitHub. City data may come from aerial mapping of past years, not a guaranteed current on-site inventory.

Some City GIS footprints include mapped number of stories or a facility name, which we attribute separately from OSM in building details; unknown heights remain **illustrative**. Never treat a facility name or a mapped building as proof that a business is currently operating. The importer preserves official provenance and its `SOURCE_DAT` when supplied. `.github/workflows/refresh-city-buildings.yml` refreshes this on a monthly schedule and after the OSM refresh. `.github/workflows/bake-tiles.yml` regenerates WebP artwork after building imports; until the atlas matches the new dataset, the browser uses current vector rendering rather than stale imagery.

The map also displays collision-avoiding, **clickable real business / organization names** directly on the streets from the existing **521 OSM and Overture** source-attributed mapped-place records. Use **📍 Hide place names / Show place names** without opening the full Businesses panel. Labels are capped by zoom and screen size; selecting a name opens the place details, its source, and directions. No fake store names, invented addresses or claims that every listed business is still open.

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
- Fox Theater remains a mapped, clickable building; the old landmark shortcut buttons were removed from the illustrated map toolbar.
- All building footprints, roads and available names are loaded from `data/downtown.json`, refreshed by `.github/workflows/refresh-map.yml` with `scripts/fetch_osm.py`.
- Building heights are estimated when OSM has no height data; roofs, windows, cars, trees and theater façade are decorative approximations.

## Data and limitations
The displayed geometry uses a static snapshot of OpenStreetMap building footprints and roads. Missing heights are estimated; trees and cars are simulated, not surveyed. A clearly marked illustration grid is used if the local dataset cannot be loaded. Requires internet access for the Three.js CDN, but does not request Overpass on each page view.

No Google key, paid API, or OpenAI API is used. OpenStreetMap data © OpenStreetMap contributors (ODbL): https://www.openstreetmap.org/copyright. Three.js is MIT-licensed.
