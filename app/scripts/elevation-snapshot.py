"""Trial page only: Copernicus GLO-90 elevation (via Open-Meteo) for the demo plots, saved into dist/elevation-snapshot.json.
Same grid as src/lib/elevation.ts: origin = mean of the corners, bounds + max(20 m, 20%) margin, 10 x 10 points."""
import json, math, os, sys, time, urllib.error, urllib.request

dist = sys.argv[1] if len(sys.argv) > 1 else 'dist'
PLOTS = {  # corners of the demo plots in src/lib/api/demoBackend.ts
    'land-1': [(36.6510, 40.3705), (36.6512, 40.3733), (36.6526, 40.3732), (36.6525, 40.3704)],
    'land-2': [(33.72505, 36.09075), (33.72545, 36.09210), (33.72620, 36.09190), (33.72590, 36.09050)],
}
N = 10
out = {'source': 'Copernicus GLO-90 via api.open-meteo.com/v1/elevation', 'grids': []}
for name, corners in PLOTS.items():
    lat0 = sum(c[0] for c in corners) / len(corners); lon0 = sum(c[1] for c in corners) / len(corners)
    mlon = 111320 * math.cos(math.radians(lat0)); mlat = 110540
    xs = [(c[1] - lon0) * mlon for c in corners]; ys = [(c[0] - lat0) * mlat for c in corners]
    pad = max(20, 0.2 * max(max(xs) - min(xs), max(ys) - min(ys)))
    box = dict(minX=min(xs) - pad, maxX=max(xs) + pad, minY=min(ys) - pad, maxY=max(ys) + pad)
    lats, lons = [], []
    for j in range(N):
        for i in range(N):
            x = box['minX'] + (box['maxX'] - box['minX']) * i / (N - 1); y = box['minY'] + (box['maxY'] - box['minY']) * j / (N - 1)
            lats.append(round(lat0 + y / mlat, 6)); lons.append(round(lon0 + x / mlon, 6))
    url = 'https://api.open-meteo.com/v1/elevation?latitude=' + ','.join(map(str, lats)) + '&longitude=' + ','.join(map(str, lons))
    cache = os.path.join(os.path.dirname(__file__), 'elevation-cache.json')
    saved = json.load(open(cache)) if os.path.exists(cache) else {}
    if name in saved and len(saved[name]) == N * N:
        el = saved[name]  # elevation does not change: reuse, and spare the free service
    else:
        for attempt in range(5):
            try:
                el = json.load(urllib.request.urlopen(url, timeout=30))['elevation']; break
            except (urllib.error.HTTPError, urllib.error.URLError) as e:
                if attempt == 4 or (isinstance(e, urllib.error.HTTPError) and e.code != 429): raise
                time.sleep(10 * (attempt + 1))
        saved[name] = el
        json.dump(saved, open(cache, 'w'))
    z = [el[r * N:(r + 1) * N] for r in range(N)]
    out['grids'].append({'lat': lat0, 'lon': lon0, 'grid': {'source': 'snapshot', 'n': N, **box, 'z': z}})
    print(name, 'relief', max(el) - min(el), 'm')
json.dump(out, open(f'{dist}/elevation-snapshot.json', 'w'), separators=(',', ':'))
