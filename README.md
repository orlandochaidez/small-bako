# 🌴 Small Bako — Downtown Bakersfield miniature city

An experimental stylized 3D city viewer built with **Three.js** and **OpenStreetMap**. Separate from the Porterville project.

## Run locally
Run `python3 -m http.server 8000` in this directory, then visit http://localhost:8000.

## Deploy
In GitHub repository **Settings → Pages**, choose **Deploy from a branch**, branch **main**, folder **/(root)**. The expected URL is https://orlandochaidez.github.io/small-bako/ once Pages is enabled and deployed.

## Controls
Left-drag pans; right-drag rotates; scroll/pinch zooms. Buttons reset the camera, reload data, and toggle simulated cars.

## Data and limitations
Real downtown building footprints and roads are fetched from the public Overpass API. Height values are estimated where missing. Trees are decorative; cars are simulated, not real traffic. If Overpass is unavailable, a clearly marked **illustrative demo grid** is displayed. Requires internet access for the Three.js CDN and OSM data. Public Overpass is rate-limited and not suitable as a production backend; a static self-hosted data snapshot is a future improvement.

No Google key, paid API, or OpenAI API is used. OpenStreetMap data © OpenStreetMap contributors, licensed under ODbL: https://www.openstreetmap.org/copyright. Three.js is MIT-licensed.
