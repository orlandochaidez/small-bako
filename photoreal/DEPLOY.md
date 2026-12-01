# Small Bako Live Photoreal — deploy guide

This **temporary live Google 3D view** uses CesiumJS on GitHub Pages and a small Cloud Run Node.js proxy. Visitors never type an API key. Google 3D content is **not cached, screenshotted, rebaked, or stored**. The existing OSM illustrated map remains separate.

## Files
- `photoreal/index.html` — public viewer (the map at `https://orlandochaidez.github.io/small-bako/photoreal/`)
- `photoreal/styles.css` — screenshot-style dark panels and map controls
- `photoreal/app.js` — Cesium aerial camera + live Open-Meteo weather
- `photoreal/config.js` — public Cloud Run URL only, NEVER an API key
- `photoreal/server/index.mjs` — no-store authenticated tile relay
- `photoreal/server/Dockerfile` — Cloud Run runtime
- `photoreal/server/proxy.test.mjs` — simple URL rewrite tests

## 1. Google Cloud setup (once)
1. In [Google Cloud Console](https://console.cloud.google.com/), use your billing-enabled project with the **Map Tiles API** enabled. The service can incur charges, including on the temporary version.
2. In [APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials), create a **separate server-side Map Tiles API key** for the proxy. Restrict it to the **Map Tiles API**, not to HTTP referrers (those are for browser-initiated requests and will not match Cloud Run's server-originating calls). If you require IP restrictions, Cloud Run will need a dedicated fixed outbound IP/VPC configuration. Never put this key in GitHub or `config.js`.
3. In [Secret Manager](https://console.cloud.google.com/security/secret-manager), create a secret named `small-bako-tiles-key`, and paste the key as the secret's value.
4. In [Cloud Shell](https://shell.cloud.google.com/), run the commands below. You must be logged into the correct project and have permissions to deploy Cloud Run, build source, manage service accounts and secrets.

## 2. Deploy the backend from Cloud Shell
Use these commands one at a time:

```bash
gcloud config set project YOUR_GOOGLE_CLOUD_PROJECT_ID
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com
git clone https://github.com/orlandochaidez/small-bako.git
cd small-bako
PROJECT="$(gcloud config get-value project)"
gcloud iam service-accounts create small-bako-tiles-proxy --display-name="Small Bako Tiles Proxy"
gcloud secrets add-iam-policy-binding small-bako-tiles-key \
  --member="serviceAccount:small-bako-tiles-proxy@${PROJECT}.iam.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"

gcloud run deploy small-bako-tiles \
  --source photoreal/server \
  --region us-west2 \
  --allow-unauthenticated \
  --service-account="small-bako-tiles-proxy@${PROJECT}.iam.gserviceaccount.com" \
  --set-secrets="GOOGLE_MAP_TILES_API_KEY=small-bako-tiles-key:latest" \
  --min-instances=0 \
  --max-instances=2
```

If the service account already exists, skip the `gcloud iam service-accounts create` line. Cloud Build may request additional build permissions in a brand-new project; follow the Console's permission instructions.

After deployment, Cloud Run prints a service URL like `https://small-bako-tiles-xxxxx-uw.a.run.app`. Check `https://YOUR_CLOUD_RUN_URL/health` — it should report `{"ok":true,"configured":true}`. The health endpoint reports configuration only; it does not verify Google key access.

## 3. Connect the public map (once)
Open [photoreal/config.js on GitHub](https://github.com/orlandochaidez/small-bako/blob/main/photoreal/config.js), click Edit, and replace the empty string with **your Cloud Run service URL only**, e.g.:

```js
window.SMALL_BAKO_BACKEND = 'https://small-bako-tiles-xxxxx-uw.a.run.app';
```

Commit that one edit. Then open [Small Bako Live Photoreal](https://orlandochaidez.github.io/small-bako/photoreal/). Your visitors will never need to enter your Google API key. Do not place a Google API key in that file.

## 4. Test locally
If you want to test the backend locally, start it with a private shell environment variable (do not commit a .env file):

```bash
cd photoreal/server
npm test
GOOGLE_MAP_TILES_API_KEY="YOUR_SECRET_KEY" node index.mjs
```

Local `/health` then responds at `http://localhost:8080/health`. Do not share or commit shell transcripts containing keys.

## Cost & security
- **Google Tiles API calls may be billable.** Cloud Run, Secret Manager, network egress and builds may also incur charges. Free tiers are not guaranteed to cover production traffic.
- Set **Map Tiles API quotas** low enough for your budget and configure budget alerts before making the map public. Alerts are **not** hard spending caps.
- The server allows browser CORS from `https://orlandochaidez.github.io` and your site domain, and applies basic per-IP rate limiting, but a **public proxy is not protected from all abuse by CORS or these limits**. Monitor usage, use Cloud Armor/access controls as needed, and consider a stricter service-specific rate limit before promoting it widely. A server-side API key cannot be assumed perfectly protected if the public endpoint is open.
- Restrict the key to the Map Tiles API. For server IP allowlisting, configure fixed egress and IP restrictions; HTTP referrer restrictions usually won't work with the server-side key.
- Google's Map Tiles API [terms](https://developers.google.com/maps/documentation/tile/policies) prohibit broad prefetching, rehosting, offline caching and derived products except when explicitly permitted. The service disables proxy caching and serves only live tile requests, with attribution provided by Cesium.
- To stop usage, disable the Cloud Run service and/or the API key. Remove the Cloud Run URL from `config.js` to turn off the public viewer.

## Change the map view
In `photoreal/app.js` edit:
- `center={lon:-119.0187,lat:35.3733}` for the downtown coordinate.
- `width=1500` for initial orthographic field width in meters.
- `pitch:Cesium.Math.toRadians(-48)` for the aerial camera angle.
- `maximumScreenSpaceError:15` to trade visual detail for tile/network load.

This is **not** the permanent AI-illustration pipeline. The separate `illustrated.js` + GitHub Actions tile generator remains in place for your future licensed artwork.
