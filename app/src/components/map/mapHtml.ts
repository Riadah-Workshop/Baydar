import type { Boundary, Corner } from '../../lib/landShape';

export type MapInit = {
  center: Corner;
  zoom: number;
  points: Boundary;                                   // corners already chosen
  others: { name: string; corners: Boundary }[];     // the farmer's other lands, shown faintly (helps avoid duplicates)
  max: number;                                        // corners that can be added (4)
  view?: boolean;                                     // only look: no adding or dragging (the land with its measurements)
};
export type MapMsg = { type: 'ready' } | { type: 'error' } | { type: 'points'; points: Boundary };
export type MapCmd = { type: 'add'; lat: number; lon: number } | { type: 'center'; lat: number; lon: number; zoom?: number };

/**
 * A small Leaflet page: satellite view (Esri World Imagery) with place names, or street map (OpenStreetMap).
 * Tap to add a corner (up to `max`), drag a corner to move it. Corners are numbered and joined into the land, and
 * every side shows its length and the middle shows the area, like a measuring tool. With `view` it only shows them.
 * Talks to the app with postMessage: { source: 'baydar-map', type: 'points', points: [[lat, lon], ...] }.
 */
export function mapHtml(init: MapInit): string {
  return `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css">
<style>
html,body,#m{height:100%;margin:0;background:#1C2B22;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif}
.bar{position:absolute;z-index:1000;top:10px;right:10px;left:10px;display:flex;gap:6px;flex-wrap:wrap}
.bar button{font:700 14px inherit;font-family:inherit;border:0;border-radius:18px;padding:9px 14px;background:#fff;color:#1C2B22;box-shadow:0 1px 4px rgba(0,0,0,.35)}
.hint{position:absolute;z-index:1000;bottom:14px;right:10px;left:56px;text-align:center;font:700 15px inherit;font-family:inherit;color:#fff;
  background:rgba(12,35,26,.82);border-radius:14px;padding:10px 12px}
.n{background:#E5B45A;color:#1C2B22;border-radius:50%;width:28px;height:28px;line-height:28px;text-align:center;font:800 15px system-ui;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.5)}
.lbl{background:rgba(0,0,0,.55);color:#fff;border:0;box-shadow:none;font:600 12px system-ui}
.len{background:#fff;color:#1C2B22;border:0;border-radius:10px;box-shadow:0 1px 3px rgba(0,0,0,.45);font:800 12.5px system-ui;padding:2px 7px}
.len:before,.area:before{display:none}
/* Leaflet places labels from the left edge: keep the map itself left-to-right (labels stay Arabic) so they sit centred */
#m{direction:ltr}
.leaflet-tooltip{direction:rtl}
.area{background:rgba(12,35,26,.85);color:#fff;border:0;border-radius:12px;box-shadow:none;font:800 14px system-ui;padding:4px 10px}
</style></head><body><div id="m"></div>
<div class="bar">${init.view ? '' : '<button id="undo">تراجع</button><button id="clear">مسح</button>'}<button id="layer">خريطة الشوارع</button></div>
<div class="hint" id="hint">جارٍ تحميل الخريطة…</div>
<script src="https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
(function () {
  var INIT = ${JSON.stringify(init)};
  function post(o) { o.source = 'baydar-map'; var s = JSON.stringify(o);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s); else if (window.parent !== window) window.parent.postMessage(s, '*'); }
  var hint = document.getElementById('hint');
  if (!window.L) { hint.textContent = 'الخريطة تحتاج إلى الإنترنت. يمكنك المشي إلى الزوايا وتسجيلها بالـ GPS بدلها.'; post({ type: 'error' }); return; }
  var map = L.map('m', { zoomControl: false, attributionControl: true }).setView(INIT.center, INIT.zoom);
  L.control.zoom({ position: 'bottomleft' }).addTo(map);
  var sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19, attribution: 'Esri, Maxar, Earthstar Geographics' });
  var names = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { maxZoom: 19 });
  var osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' });
  var satOn = true; sat.addTo(map); names.addTo(map);
  document.getElementById('layer').onclick = function () {
    satOn = !satOn;
    if (satOn) { map.removeLayer(osm); sat.addTo(map); names.addTo(map); this.textContent = 'خريطة الشوارع'; }
    else { map.removeLayer(sat); map.removeLayer(names); osm.addTo(map); this.textContent = 'قمر صناعي'; }
  };
  INIT.others.forEach(function (o) {
    if (o.corners.length < 3) return;
    L.polygon(o.corners, { color: '#ffffff', weight: 1.5, dashArray: '5 4', fillOpacity: 0.08, interactive: false }).addTo(map)
      .bindTooltip(o.name, { permanent: true, direction: 'center', className: 'lbl' });
  });
  var VIEW = !!INIT.view;
  var pts = INIT.points.slice(), marks = [], lens = [];
  var poly = L.polygon([], { color: '#E5B45A', weight: 3, fillColor: '#E5B45A', fillOpacity: 0.25 }).addTo(map);
  function order(p) {
    var c = p.reduce(function (a, q) { return [a[0] + q[0] / p.length, a[1] + q[1] / p.length]; }, [0, 0]);
    return p.slice().sort(function (a, b) { return Math.atan2(a[0] - c[0], a[1] - c[1]) - Math.atan2(b[0] - c[0], b[1] - c[1]); });
  }
  // lengths of the sides and the area, like Google's measuring tool
  function m2(p) {
    var lat0 = p.reduce(function (a, q) { return a + q[0]; }, 0) / p.length, k = Math.cos(lat0 * Math.PI / 180), s = 0;
    for (var i = 0; i < p.length; i++) { var a = p[i], b = p[(i + 1) % p.length];
      s += (a[1] * k * 111320) * (b[0] * 110540) - (b[1] * k * 111320) * (a[0] * 110540); }
    return Math.abs(s) / 2;
  }
  // the same flat projection the app uses (landShape.ts), so the map, the land page and the KML file agree
  function dist(a, b) {
    var lat0 = pts.reduce(function (s, q) { return s + q[0]; }, 0) / pts.length, k = 111320 * Math.cos(lat0 * Math.PI / 180);
    return Math.round(Math.sqrt(Math.pow((b[1] - a[1]) * k, 2) + Math.pow((b[0] - a[0]) * 110540, 2)));
  }
  function metres(d) { return d >= 1000 ? (d / 1000).toFixed(2) + ' كم' : Math.round(d) + ' م'; }
  function dunams(a) { return (Math.round(a / 10) / 100) + ' دونم'; }
  function perimeter() { var s = 0; for (var i = 0; i < pts.length; i++) { if (pts.length < 3 && i === pts.length - 1) break; s += dist(pts[i], pts[(i + 1) % pts.length]); } return s; }
  function measure() {
    lens.forEach(function (t) { t.remove(); }); lens = [];
    var n = pts.length; if (n < 2) return;
    for (var i = 0; i < n; i++) {
      if (n < 3 && i === n - 1) break;
      var a = pts[i], b = pts[(i + 1) % n];
      lens.push(L.tooltip({ permanent: true, direction: 'center', className: 'len', interactive: false })
        .setLatLng([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]).setContent(metres(dist(a, b))).addTo(map));
    }
    if (n >= 3) {
      var c = pts.reduce(function (s, q) { return [s[0] + q[0] / n, s[1] + q[1] / n]; }, [0, 0]);
      lens.push(L.tooltip({ permanent: true, direction: 'center', className: 'area', interactive: false }).setLatLng(c).setContent(dunams(m2(pts))).addTo(map));
    }
  }
  function say() {
    if (VIEW) { hint.textContent = pts.length >= 3 ? (pts.length + ' زوايا · المحيط ' + metres(perimeter()) + ' · المساحة ' + dunams(m2(pts))) : 'لم تُحدد زوايا الأرض بعد'; return; }
    var left = Math.max(0, INIT.max - pts.length);
    hint.textContent = left ? ('اضغط على زاوية أرضك ' + (pts.length + 1) + ' من ' + INIT.max + ' · كبّر الخريطة لتكون أدق')
                            : 'تمت الزوايا. اسحب أي زاوية لتعديلها، ثم اضغط «احفظ الحدود».';
  }
  function changed() { post({ type: 'points', points: pts.map(function (p) { return [+p[0].toFixed(6), +p[1].toFixed(6)]; }) }); }
  function draw() {
    marks.forEach(function (m) { m.remove(); });
    marks = pts.map(function (p, i) {
      var m = L.marker(p, { draggable: !VIEW, icon: L.divIcon({ className: '', html: '<div class="n">' + (i + 1) + '</div>', iconSize: [34, 34], iconAnchor: [17, 17] }) }).addTo(map);
      m.on('drag', function (e) { pts[i] = [e.latlng.lat, e.latlng.lng]; poly.setLatLngs(pts); measure(); });
      m.on('dragend', function () { changed(); say(); });
      return m;
    });
    poly.setLatLngs(pts); measure(); say();
  }
  function add(lat, lon) {
    if (pts.length >= INIT.max) return;
    pts.push([lat, lon]); if (pts.length === INIT.max) pts = order(pts);
    draw(); changed();
  }
  if (!VIEW) {
    map.on('click', function (e) { add(e.latlng.lat, e.latlng.lng); });
    document.getElementById('undo').onclick = function () { pts.pop(); draw(); changed(); };
    document.getElementById('clear').onclick = function () { pts = []; draw(); changed(); };
  }
  window.baydar = function (m) {
    if (m.type === 'add') { add(m.lat, m.lon); map.setView([m.lat, m.lon], Math.max(map.getZoom(), 17)); }
    if (m.type === 'center') map.setView([m.lat, m.lon], m.zoom || 17);
  };
  window.addEventListener('message', function (e) {
    try { var m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; if (m && m.to === 'baydar-map') window.baydar(m); } catch (_) {}
  });
  draw();
  if (pts.length >= 2) map.fitBounds(pts, { padding: [70, 70], maxZoom: 18 });
  post({ type: 'ready' });
})();
</script></body></html>`;
}

export const parseMapMsg = (data: unknown): MapMsg | null => {
  try {
    const m = typeof data === 'string' ? JSON.parse(data) : data;
    return m && (m as { source?: string }).source === 'baydar-map' ? (m as MapMsg) : null;
  } catch { return null; }
};
