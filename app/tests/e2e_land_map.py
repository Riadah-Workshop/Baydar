# Lands on the map: pick 4 corners, no duplicate by name or place, Google/KML. Run against tests/spa_server.py dist 8091 after npm run build:web-trial.
import asyncio, json
from playwright.async_api import async_playwright
N = [[36.5, 40.75], [36.5, 40.75112], [36.5009, 40.75112], [36.5009, 40.75]]
OVER = [[36.50005, 40.75004], [36.50004, 40.7511], [36.50088, 40.75108], [36.50086, 40.75003]]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox']); page = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2); errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        # the map library comes from a CDN; serve the same file locally when the CDN cannot be reached from the test machine
        import os
        LEAF = os.environ.get('LEAFLET_DIR', '/tmp/leafletpkg/package/dist')
        if os.path.isdir(LEAF):
            async def leaflet(route):
                name = route.request.url.split('/dist/')[-1].split('?')[0]
                f = os.path.join(LEAF, name)
                if os.path.isfile(f): await route.fulfill(path=f, content_type='text/css' if f.endswith('.css') else 'application/javascript')
                else: await route.abort()
            await page.context.route('https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/**', leaflet)
        async def tap(t): await page.get_by_text(t, exact=True).filter(visible=True).last.click(); await page.wait_for_timeout(700)
        async def pick(points):
            await page.wait_for_selector('iframe[title="خريطة الأرض"]', timeout=8000)
            fr = page.frame_locator('iframe[title="خريطة الأرض"]')
            # stand in for the farmer tapping on the map (the map library loads from the internet)
            h = await page.query_selector('iframe[title="خريطة الأرض"]'); f = await h.content_frame()
            await f.evaluate('pts => window.parent.postMessage(JSON.stringify({source:"baydar-map",type:"points",points:pts}),"*")', points)
            await page.wait_for_timeout(500)
        async def new_land(name):
            await page.get_by_role('tab', name='أرضي').first.click(); await page.wait_for_timeout(800)
            await page.get_by_text('＋ أضف أرضاً أخرى', exact=True).filter(visible=True).last.click(); await page.wait_for_timeout(1000)
            await page.get_by_label('اسم الأرض', exact=True).last.fill(name)
        await page.goto('http://localhost:8091'); await page.wait_for_timeout(2500)
        await tap('تسجيل الدخول')
        await page.get_by_label('رقم الهاتف', exact=True).last.fill('0911111111')
        await page.get_by_label('كلمة السر', exact=True).last.fill('Baydar#2026')
        await tap('دخول'); await page.wait_for_timeout(1500)
        # 1. a new land picked on the map
        await new_land('حقل الخابور')
        await tap('🗺 حدّد زوايا الأرض الأربع على الخريطة')
        await pick(N)
        txt = await page.locator('text=المساحة نحو').first.inner_text(); print('picker:', txt)
        await page.screenshot(path='/tmp/e2eshots/map_picker.png')
        await tap('احفظ الحدود')
        assert await page.get_by_text('محددة بـ 4 زوايا', exact=False).filter(visible=True).count()
        area = await page.get_by_label('المساحة بالدونم (اختياري)', exact=True).last.input_value(); print('area field:', area)
        await tap('احفظ واعرض التوصيات'); await page.wait_for_timeout(1500)
        await page.screenshot(path='/tmp/e2eshots/land_page_map.png', full_page=True)
        assert await page.get_by_text('الأرض على الخريطة', exact=True).filter(visible=True).count()
        assert await page.get_by_text('افتح موقع الأرض في خرائط قوقل (قمر صناعي)', exact=True).filter(visible=True).count()
        # all the corners together in Google Maps: a closed walk through the 4 corners
        async with page.expect_popup() as pop:
            await tap('📍 كل الزوايا كنقاط في خرائط قوقل')
        g = (await pop.value).url; print('google:', g[:140])
        assert g.startswith('https://www.google.com/maps/dir/?api=1&origin=36.50000,40.75000&destination=36.50000,40.75000&waypoints='), g
        await (await pop.value).close()
        # the land full screen with every corner and the measurements
        await tap('📐 اعرض كل الزوايا والقياسات على الخريطة'); await page.wait_for_timeout(2500)
        assert await page.get_by_text('36.500900, 40.750000', exact=False).filter(visible=True).count(), 'corner list'
        h = (await page.query_selector_all('iframe[title="خريطة الأرض"]'))[-1]; f = await h.content_frame()
        labels = await f.evaluate("() => [...document.querySelectorAll('.len,.area,.n')].map(e => e.textContent)")
        print('map labels:', labels)
        if labels:  # the map library loaded: corners numbered, sides measured, area in the middle
            assert sorted([x for x in labels if x.isdigit()]) == ['1', '2', '3', '4'], labels
            assert sum(1 for x in labels if x.endswith(' م')) == 4 and any(x.endswith('دونم') for x in labels), labels
            assert not await f.query_selector('#undo'), 'look only'
        await page.screenshot(path='/tmp/e2eshots/land_viewer.png')
        await tap('إغلاق')
        # 2. same name refused
        await new_land(' حقل الخابور ')
        await tap('احفظ واعرض التوصيات'); await page.wait_for_timeout(800)
        assert await page.get_by_text('عندك أرض اسمها «حقل الخابور». اختر اسماً آخر لهذه الأرض.', exact=True).filter(visible=True).count(), 'name'
        # 3. same place, other name refused
        await page.get_by_label('اسم الأرض', exact=True).last.fill('حقل آخر')
        await tap('🗺 حدّد زوايا الأرض الأربع على الخريطة'); await pick(OVER); await tap('احفظ الحدود')
        await tap('احفظ واعرض التوصيات'); await page.wait_for_timeout(800)
        assert await page.get_by_text('هذه الأرض مسجلة مسبقاً باسم «حقل الخابور»', exact=False).filter(visible=True).count(), 'place'
        await page.screenshot(path='/tmp/e2eshots/land_dup.png')
        # 4. the next field over is fine
        await tap('🗺 عدّل الحدود على الخريطة'); await pick([[36.499, 40.75], [36.499, 40.75112], [36.4999, 40.75112], [36.4999, 40.75]]); await tap('احفظ الحدود')
        await tap('احفظ واعرض التوصيات'); await page.wait_for_timeout(1500)
        assert await page.get_by_text('الأرض على الخريطة', exact=True).filter(visible=True).count(), 'second land saved'
        # 5. KML download
        async with page.expect_download() as d:
            await tap('الشكل كاملاً بالقياسات في قوقل إيرث (KML)')
        dl = await d.value; path = await dl.path(); k = open(path, encoding='utf-8').read(); print('kml:', dl.suggested_filename, '<Polygon>' in k, 'دونم</name>' in k)
        assert '<Polygon>' in k and 'دونم</name>' in k and '<name>4</name>' in k
        print('errors', errs); await b.close()
asyncio.run(main())
