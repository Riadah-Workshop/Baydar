# Desktop walkthrough of the real website build: npm run build:web, serve dist with a single-page fallback
# (python3 tests/spa_server.py dist 8091), then: python3 tests/desktop.py
import asyncio, sys
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8091'
import os
S = os.path.join(os.path.dirname(__file__), 'shots/')
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 860})
        page = await ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'open-meteo' not in m.text and '429' not in m.text else None)
        async def shot(n): await page.screenshot(path=S + n + '.png')
        async def login(phone):
            await page.goto(BASE); await page.wait_for_timeout(2500)
            await page.get_by_text('تسجيل الدخول', exact=True).filter(visible=True).first.click(); await page.wait_for_timeout(800)
            await page.get_by_label('رقم الهاتف', exact=True).last.fill(phone)
            await page.get_by_label('كلمة السر', exact=True).last.fill('Baydar#2026')
            await page.get_by_text('دخول', exact=True).filter(visible=True).first.click(); await page.wait_for_timeout(2500)
        async def logout():
            await page.get_by_role('menuitem', name='حسابي').click(); await page.wait_for_timeout(700)
            await page.get_by_text('تسجيل الخروج', exact=True).filter(visible=True).first.click(); await page.wait_for_timeout(1000)

        await page.goto(BASE); await page.wait_for_timeout(3000)
        assert await page.get_by_text('من البذرة إلى البيدر', exact=True).count(), 'landing hero'
        assert await page.get_by_text('كل ما تعمل به، في مكان واحد', exact=True).count(), 'features'
        await shot('d01_landing')
        await page.mouse.wheel(0, 1400); await page.wait_for_timeout(500); await shot('d02_landing_more')

        await login('0911111111')
        assert await page.get_by_role('menuitem', name='أرضي').count(), 'sidebar on desktop'
        assert not await page.get_by_role('tab', name='أرضي').count(), 'no bottom tabs on desktop'
        await page.get_by_text('المصدر', exact=False).first.wait_for(timeout=20000)
        await shot('d03_home')
        await page.get_by_role('menuitem', name='أرضي').click(); await page.wait_for_timeout(900)
        await page.get_by_text('كرم الزيتون الجديد', exact=True).filter(visible=True).first.click(); await page.wait_for_timeout(1500)
        await shot('d04_land')
        await page.get_by_text('مجسم الأرض ثلاثي الأبعاد وخطة الزراعة', exact=True).filter(visible=True).first.click()
        await page.get_by_text('الكميات المطلوبة', exact=True).filter(visible=True).first.wait_for(timeout=20000)
        await page.wait_for_timeout(1500); await shot('d05_plan')
        # direct link + refresh on an inner address must work on the real website
        await page.goto(BASE + '/herd'); await page.wait_for_timeout(3000)
        assert await page.get_by_role('menuitem', name='قطيعي').count(), 'deep link /herd loads the app'
        await shot('d06_herd_direct')
        await logout()
        await login('0922222222')
        await page.get_by_role('menuitem', name='مدجنتي').click(); await page.wait_for_timeout(1200)
        await page.get_by_text('العنبر 1', exact=True).filter(visible=True).first.click(); await page.wait_for_timeout(1500)
        await shot('d07_house')
        await logout()
        await login('0900000000')
        await page.get_by_role('menuitem', name='الإدارة').click(); await page.wait_for_timeout(1500)
        await shot('d08_admin')
        # phone width on the same site: bottom tabs come back
        await page.set_viewport_size({'width': 390, 'height': 844}); await page.wait_for_timeout(1200)
        assert await page.get_by_role('tab', name='الإدارة').count(), 'bottom tabs on phone width'
        await shot('d09_admin_phone')
        print('ERRORS:', errors[:8])
        print('DESKTOP OK')
        await b.close()
asyncio.run(main())
