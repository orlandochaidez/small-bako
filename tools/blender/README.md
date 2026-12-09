# Small Bako — Blender hybrid tile prototype

This is an **isolated experiment**. It does not replace the production map, its tiles, or any interactive GIS layers.

## Visual target
- Preserve actual OSM building footprints and street alignment; never invent parcel geometry.
- Semi-realistic buildings, colorful stylized materials, soft ambient occlusion, orthographic/isometric camera.
- Keep property explorer, zoning, business labels, bus routes, and live aircraft as browser overlays, not baked into art.
- Use Blender for static scenery; animate cars, weather, and transit in the browser.

## First test
1. Export a small downtown GeoJSON of **building polygons**, centered near the Fox Theatre / Padre Hotel. Coordinates must be WGS84 longitude/latitude.
2. Run the script below with Blender in background mode. Example:
   ```bash
   blender -b -t 4 --python tools/blender/render_buildings.py -- --input downtown-buildings.geojson --output preview.png
   ```
3. Compare with the existing tiles at the **same camera angle, bounds, and zoom**. This prototype is a *scene preview*, **not yet a tile pyramid**.
4. Before production: add roads, terrain, tile grid, image margins to prevent seams, multiple zoom levels, WebP conversion, cache versioning, and map-coordinate alignment tests.

## Acceptance gates
- Geographic footprint accuracy and no displacement against clickable buildings.
- No breaking changes to the current site.
- Smooth mobile panning/zooming and bounded download sizes.
- No API keys in client assets or repository.
- A/B preview and explicit approval before replacing the default layer.

## Rendering notes
A static image tile cannot animate. Keep dynamic objects in a separate georeferenced canvas/WebGL layer. Building heights are estimated unless authoritative height data is supplied. Avoid treating artistic facade details as factual building data.
