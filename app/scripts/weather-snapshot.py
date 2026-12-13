"""Trial page only: save a MET Norway forecast for each governorate into dist/weather-snapshot.json.
The hosted trial cannot reach outside sites, so it shows this dated snapshot; the real app fetches live data."""
import json, re, sys, time, urllib.request
from datetime import datetime, timezone

dist = sys.argv[1] if len(sys.argv) > 1 else 'dist'
src = open('src/content/governorates.ts', encoding='utf-8').read()
points = [(float(a), float(b)) for a, b in re.findall(r"lat: ([\d.]+), lon: ([\d.]+)", src)]
out = {'savedAt': datetime.now(timezone.utc).isoformat(), 'source': 'api.met.no locationforecast 2.0 compact', 'points': {}}
for lat, lon in points:
    lat2, lon2 = round(lat, 2), round(lon, 2)
    req = urllib.request.Request(f'https://api.met.no/weatherapi/locationforecast/2.0/compact?lat={lat2}&lon={lon2}',
                                 headers={'User-Agent': 'Baydar/1.0 (free farmers app; trial snapshot)'})
    data = json.load(urllib.request.urlopen(req, timeout=30))
    data['properties']['timeseries'] = data['properties']['timeseries'][:90]
    out['points'][f'{lat2:g},{lon2:g}'] = data
    time.sleep(0.3)
json.dump(out, open(f'{dist}/weather-snapshot.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('snapshot', len(out['points']), 'points', out['savedAt'])
