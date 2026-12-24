import asyncio, os, re, sys
# Browser walkthrough of the demo build: npm run build:web-trial, serve dist on :8090, then: pip install playwright && playwright install chromium && python3 tests/e2e.py
from playwright.async_api import async_playwright

import os
BASE = os.environ.get('BAYDAR_URL', 'http://localhost:8090')
SHOTS = os.path.join(os.path.dirname(__file__), 'shots/')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, geolocation={'latitude': 36.6518, 'longitude': 40.3720, 'accuracy': 5}, permissions=['geolocation'])
        page = await ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' else None)
        page.on('response', lambda r: errors.append('404 ' + r.url) if r.status == 404 else None)
        page.on('dialog', lambda d: asyncio.ensure_future(d.accept()))

        async def shot(n): await page.screenshot(path=SHOTS + n + '.png')
        async def tap(text): await page.get_by_text(text, exact=True).first.click(); await page.wait_for_timeout(700)
        async def choose(label, option):
            # a drop-down: open it by its label, then pick the option from the sheet
            await page.get_by_role('button', name=re.compile('^' + re.escape(label) + ':')).filter(visible=True).last.click(); await page.wait_for_timeout(500)
            await page.get_by_role('button', name=option, exact=True).filter(visible=True).last.click(); await page.wait_for_timeout(500)

        async def login(phone):
            await page.goto(BASE); await page.wait_for_timeout(2500)
            await tap('تسجيل الدخول')
            await page.get_by_label('رقم الهاتف', exact=True).last.fill(phone)
            await page.get_by_label('كلمة السر', exact=True).last.fill('Baydar#2026')
            await tap('دخول'); await page.wait_for_timeout(1500)

        async def logout():
            await tap('حسابي'); await tap('تسجيل الخروج'); await page.wait_for_timeout(1000)

        await page.goto(BASE); await page.wait_for_timeout(3000); await shot('01_welcome')

        # wrong password
        await tap('تسجيل الدخول')
        await page.get_by_label('رقم الهاتف', exact=True).last.fill('0911111111')
        await page.get_by_label('كلمة السر', exact=True).last.fill('wrongpass1')
        await tap('دخول'); await page.wait_for_timeout(800)
        assert await page.get_by_text('رقم الهاتف أو كلمة السر غير صحيحة.').count(), 'wrong password message'
        await shot('02_bad_login')

        # farmer
        await login('0911111111'); await shot('03_home_farmer')
        assert await page.get_by_text('أرضي', exact=True).count(), 'farmer sees land tab'
        assert await page.get_by_text('قطيعي', exact=True).count(), 'farmer sees herd tab'
        assert not await page.get_by_text('الإدارة', exact=True).count(), 'farmer has no admin tab'
        await page.get_by_role('tab', name='أرضي').first.click(); await page.wait_for_timeout(800)
        await page.get_by_text('حقل تل تمر', exact=True).last.click(); await page.wait_for_timeout(800); await shot('04_land_detail')
        await page.get_by_text('الزيتون', exact=True).first.click(); await page.wait_for_timeout(600); await shot('05_olive_calendar')
        await page.get_by_role('tab', name='قطيعي').first.click(); await page.wait_for_timeout(800); await shot('06_herd')
        await page.get_by_text('SY-0214', exact=False).first.click(); await page.wait_for_timeout(800); await shot('07_animal')
        await page.get_by_role('tab', name='حسابي').first.click(); await page.wait_for_timeout(600)
        await shot('08_account')
        # account menu: each row opens its own screen
        for row, title in [('كلمة السر', 'كلمة السر الحالية'), ('تنزيل نسخة من بياناتي', 'نزّل نسخة من بياناتي'), ('الخصوصية', 'سياسة الخصوصية'), ('حذف الحساب', 'احذف حسابي نهائياً')]:
            await page.get_by_role('button', name=__import__('re').compile('^' + row)).filter(visible=True).first.click(); await page.wait_for_timeout(700)
            assert await page.get_by_text(title, exact=False).filter(visible=True).count(), f'{row} screen'
            await page.get_by_text('→ حسابي', exact=True).filter(visible=True).first.click(); await page.wait_for_timeout(600)
        assert not await page.get_by_label('كلمة السر الحالية', exact=True).filter(visible=True).count(), 'password fields hidden on the menu'
        # turn off livestock → herd tab disappears
        await page.get_by_role('button', name=__import__('re').compile('^نشاطاتي')).filter(visible=True).first.click(); await page.wait_for_timeout(700)
        await page.get_by_role('checkbox', name='أربي مواشي').filter(visible=True).first.click(); await page.wait_for_timeout(1000)
        assert not await page.get_by_role('tab', name='قطيعي').count(), 'herd tab hidden after disabling livestock'
        await page.get_by_role('checkbox', name='أربي مواشي').filter(visible=True).first.click(); await page.wait_for_timeout(1000)
        assert await page.get_by_role('tab', name='قطيعي').count(), 'herd tab back'
        await shot('08b_activities')
        await page.get_by_text('→ حسابي', exact=True).filter(visible=True).first.click(); await page.wait_for_timeout(600)
        await tap('تسجيل الخروج'); await page.wait_for_timeout(1000)

        # vet accepts the request
        await login('0933333333'); await shot('09_home_vet')
        assert not await page.get_by_role('tab', name='أرضي').count(), 'vet has no land tab'
        await page.get_by_role('tab', name='الطلبات').first.click(); await page.wait_for_timeout(800); await shot('10_vet_inbox')
        await page.get_by_text('حرارة مرتفعة', exact=False).first.click(); await page.wait_for_timeout(800)
        await tap('اقبل الطلب'); await page.wait_for_timeout(1000)
        assert await page.get_by_text('أبو محمد', exact=False).count(), 'vet sees requester after accept'
        await page.get_by_label('التشخيص والدواء', exact=True).last.fill('التهاب رئوي: مضاد حيوي 5 أيام')
        await page.get_by_label('فترة السحب بالأيام (لا يُباع الحليب أو اللحم خلالها)', exact=True).last.fill('7')
        await tap('احفظ في سجل الحيوان'); await page.wait_for_timeout(800); await shot('11_vet_treatment')
        await page.get_by_role('tab', name='حسابي').first.click(); await page.wait_for_timeout(600)
        await tap('تسجيل الخروج'); await page.wait_for_timeout(1000)

        # admin
        await login('0900000000'); await page.get_by_role('tab', name='الإدارة').first.click(); await page.wait_for_timeout(1000); await shot('12_admin')
        assert await page.get_by_text('بانتظار التوثيق', exact=False).count(), 'admin overview'
        await tap('وثّق'); await page.wait_for_timeout(800)
        await page.get_by_role('tab', name='حسابي').first.click(); await page.wait_for_timeout(600)
        await tap('تسجيل الخروج'); await page.wait_for_timeout(1000)

        # sign-up a new livestock-only member
        await page.goto(BASE); await page.wait_for_timeout(2000)
        await tap('ابدأ مجاناً')
        for role in ['مزارع', 'مربي مواشي ودواجن', 'طبيب بيطري', 'مهندس زراعي', 'بائع بذور وأشتال وورود']:
            assert await page.get_by_text(role, exact=True).count(), 'sign-up offers the role ' + role
        await tap('مربي مواشي ودواجن'); await tap('متابعة')
        # the livestock role ticks livestock and not farming (checked below: the new user has a herd and no land)
        await tap('متابعة')
        await page.get_by_label('الاسم', exact=True).last.fill('خالد')
        # the place in four steps: country, governorate, city (drop-downs), then the village typed in
        assert await page.get_by_role('button', name=re.compile('^المدينة:')).filter(visible=True).count(), 'city drop-down shown'
        await choose('البلد', 'السعودية'); await choose('المنطقة في السعودية', 'المنطقة الشرقية')
        await choose('المدينة', 'الأحساء (الهفوف)')
        await page.get_by_label('اسم المكان (قرية، حي، أي اسم) — اختياري', exact=True).last.fill('المبرز')
        await shot('47_signup_place')
        await choose('البلد', 'سوريا')
        assert await page.get_by_role('button', name='المدينة: اختر المحافظة أولاً').filter(visible=True).count(), 'a new country clears the city'
        await choose('المحافظة في سوريا', 'حماة'); await choose('المدينة', 'مصياف')
        await tap('متابعة')
        await page.get_by_label('رقم الهاتف', exact=True).last.fill('0987654321')
        await page.get_by_label('كلمة السر', exact=True).last.fill('12345678'); await page.wait_for_timeout(300)
        assert await page.get_by_text('• كلمة سر شائعة وسهلة التخمين').count(), 'common password blocked'
        await page.get_by_label('كلمة السر', exact=True).last.fill('زيتون وقمح 2027')
        await page.get_by_label('أعد كتابة كلمة السر', exact=True).last.fill('زيتون وقمح 2027')
        assert await page.get_by_label('البريد الإلكتروني (اختياري)', exact=True).filter(visible=True).count(), 'email is optional at sign-up'
        await page.get_by_role('checkbox').last.click()
        await shot('13_signup')
        # no code at sign-up: straight into the app, the phone is proven later
        await tap('إنشاء الحساب'); await page.wait_for_timeout(1500)
        assert await page.get_by_role('tab', name='قطيعي').count(), 'new user sees herd'
        assert not await page.get_by_role('tab', name='أرضي').count(), 'livestock-only user has no land tab'
        await shot('14_new_user_home')
        # the home screen asks to prove the phone; the account's email-and-phone screen does it with a code
        await page.get_by_role('button', name='وثّق بريدك أو جوالك').first.click(); await page.wait_for_timeout(1000)
        assert await page.get_by_text('غير موثّق', exact=True).count(), 'phone not proven yet'
        await tap('أرسل رمز التوثيق')
        await page.get_by_label('رمز التحقق', exact=True).last.fill('000000'); await tap('وثّق')
        assert await page.get_by_text('الرمز غير صحيح أو انتهت صلاحيته. اطلب رمزاً جديداً.').count(), 'wrong code refused'
        await page.get_by_label('رمز التحقق', exact=True).last.fill('123456'); await tap('وثّق'); await page.wait_for_timeout(800)
        assert await page.get_by_text('تم توثيق رقم جوالك.').count() and await page.get_by_text('✓ موثّق', exact=True).count(), 'phone proven'
        # add an email as a second way in, then prove it too
        await page.get_by_label('البريد الإلكتروني', exact=True).last.fill('khaled@example.com'); await tap('أضف البريد'); await page.wait_for_timeout(800)
        assert await page.get_by_text('أضفنا بريدك، وتستطيع الدخول به. وثّقه الآن.').count(), 'email added'
        await tap('أرسل رمز التوثيق')
        await page.get_by_label('رمز التحقق', exact=True).last.fill('123456'); await tap('وثّق'); await page.wait_for_timeout(800)
        assert await page.get_by_text('✓ موثّق', exact=True).count() == 2, 'email and phone proven'
        await shot('48_contacts_verified')
        await page.goto(BASE); await page.wait_for_timeout(2000)
        assert not await page.get_by_role('button', name='وثّق بريدك أو جوالك').count(), 'no notice once proven'
        await tap('حسابي'); await tap('تسجيل الخروج'); await page.wait_for_timeout(800)
        # sign in with the added email
        await page.goto(BASE); await page.wait_for_timeout(1500)
        await tap('تسجيل الدخول'); await tap('البريد الإلكتروني')
        await page.get_by_label('البريد الإلكتروني', exact=True).last.fill('khaled@example.com')
        await page.get_by_label('كلمة السر', exact=True).last.fill('زيتون وقمح 2027')
        await tap('دخول'); await page.wait_for_timeout(1500)
        assert await page.get_by_role('tab', name='قطيعي').count(), 'signed in with the added email'
        await tap('حسابي'); await tap('تسجيل الخروج'); await page.wait_for_timeout(800)

        # forgot password
        await page.goto(BASE); await page.wait_for_timeout(2000)
        await tap('تسجيل الدخول'); await tap('نسيت كلمة السر؟')
        await page.get_by_label('رقم الهاتف', exact=True).last.fill('0987654321'); await tap('أرسل الرمز')
        await page.get_by_label('رمز التحقق', exact=True).last.fill('123456'); await tap('تحقق')
        await page.get_by_label('كلمة السر الجديدة', exact=True).last.fill('حقل الزيتون 2028')
        await page.get_by_label('أعد كتابتها', exact=True).last.fill('حقل الزيتون 2028')
        await shot('15_reset')
        await tap('احفظ كلمة السر'); await page.wait_for_timeout(1500)
        assert await page.get_by_role('tab', name='قطيعي').count(), 'signed in after reset'
        await tap('حسابي'); await tap('تسجيل الخروج'); await page.wait_for_timeout(800)
        await page.goto(BASE); await page.wait_for_timeout(1500)
        await tap('تسجيل الدخول')
        await page.get_by_label('رقم الهاتف', exact=True).last.fill('0987654321')
        await page.get_by_label('كلمة السر', exact=True).last.fill('حقل الزيتون 2028')
        await page.get_by_role('checkbox', name='احفظ معلومات الدخول على هذا المتصفح').click()
        await shot('49_login_remember')
        await tap('دخول'); await page.wait_for_timeout(1500)
        assert await page.get_by_role('tab', name='قطيعي').count(), 'login with new password'
        # «احفظ معلومات الدخول»: the number is filled in next time (the browser keeps the password itself)
        await tap('حسابي'); await tap('تسجيل الخروج'); await page.wait_for_timeout(800)
        await page.goto(BASE); await page.wait_for_timeout(1500)
        await tap('تسجيل الدخول'); await page.wait_for_timeout(500)
        assert await page.get_by_label('رقم الهاتف', exact=True).last.input_value() == '987654321', 'saved number filled in'
        await page.get_by_label('كلمة السر', exact=True).last.fill('حقل الزيتون 2028')
        await page.get_by_role('checkbox', name='احفظ معلومات الدخول على هذا المتصفح').click()  # untick: forget it
        await tap('دخول'); await page.wait_for_timeout(1500)
        assert await page.get_by_role('tab', name='قطيعي').count(), 'login again'
        assert await page.evaluate("localStorage.getItem('baydar.saved-login.v1')") is None, 'unticked: forgotten'

        # ---- weather, Holstein milk, poultry account
        await logout() if await page.get_by_role('tab', name='حسابي').count() else None
        await login('0911111111')
        await page.get_by_text('الطقس الآن', exact=True).first.wait_for(timeout=15000)
        await page.get_by_text('المصدر', exact=False).first.wait_for(timeout=20000)
        await page.wait_for_timeout(500); await shot('20_home_weather')
        await page.get_by_role('tab', name='أرضي').first.click(); await page.wait_for_timeout(800)
        await page.get_by_text('حقل تل تمر', exact=True).last.click(); await page.wait_for_timeout(800)
        await page.get_by_text('الطقس الآن وما يعنيه لأرضك', exact=True).first.wait_for(timeout=10000)
        await page.get_by_text('المطر', exact=False).first.wait_for(timeout=20000)
        assert await page.get_by_text('مطر متوقع خلال الأسبوع', exact=False).count() or await page.get_by_text('لا مطر يُذكر', exact=False).count(), 'rain-fed water advice'
        await shot('21_land_weather')
        await page.get_by_role('tab', name='قطيعي').first.click(); await page.wait_for_timeout(800)
        await page.get_by_text('الطقس وراحة القطيع', exact=True).first.wait_for(timeout=10000)
        await shot('22_herd_weather')
        await page.get_by_text('BQ-044', exact=False).first.click(); await page.wait_for_timeout(900)
        assert await page.get_by_text('حليب هذه البقرة', exact=True).count(), 'Holstein milk card'
        await page.get_by_label('حليب اليوم (كغ)', exact=True).last.fill('23.5'); await tap('سجّل الحليب'); await page.wait_for_timeout(900)
        assert await page.get_by_text('23.5 كغ', exact=True).count(), 'milk saved'
        await tap('دليل الأبقار الهولندية: التغذية والتلقيح والصحة'); await shot('23_holstein')
        await page.get_by_role('tab', name='حسابي').first.click(); await page.wait_for_timeout(500); await tap('تسجيل الخروج'); await page.wait_for_timeout(800)

        await login('0922222222')
        assert await page.get_by_role('tab', name='مدجنتي').count(), 'poultry tab'
        assert not await page.get_by_role('tab', name='أرضي').count() and not await page.get_by_role('tab', name='قطيعي').count(), 'poultry account sees only poultry'
        await shot('24_poultry_home')
        await page.get_by_role('tab', name='مدجنتي').first.click(); await page.wait_for_timeout(1200); await shot('25_poultry')
        await page.get_by_text('العنبر 1', exact=True).first.click(); await page.wait_for_timeout(1200)
        assert await page.get_by_text('شرب الماء نقص', exact=False).count(), 'water drop advice'
        await shot('26_house')
        await page.get_by_label('البيض المجموع', exact=True).last.fill('10400')
        await page.get_by_label('منه مكسور', exact=True).last.fill('90')
        await page.get_by_label('النافق', exact=True).last.fill('3')
        await page.get_by_label('العلف (كغ)', exact=True).last.fill('1330')
        await page.get_by_label('الماء (لتر، من العداد)', exact=True).last.fill('2650')
        await tap('احفظ سجل اليوم'); await page.wait_for_timeout(900)
        assert await page.get_by_text('حُفظ سجل اليوم', exact=False).count(), 'log saved'
        assert not await page.get_by_text('شرب الماء نقص', exact=False).count(), 'water advice cleared after normal day'
        await page.get_by_label('البيض المجموع', exact=True).last.fill('99999')
        await tap('احفظ سجل اليوم'); await page.wait_for_timeout(500)
        assert await page.get_by_text('أكبر من عدد الدجاج الحي', exact=False).count(), 'impossible egg count refused'
        await page.get_by_text('→ رجوع', exact=True).last.click(); await page.wait_for_timeout(900)
        await page.get_by_text('صمّم مدجنة جديدة', exact=True).last.click(); await page.wait_for_timeout(900)
        assert await page.get_by_text('المواصفات', exact=True).count(), 'designer'
        await shot('27_design')
        await page.get_by_text('أرضي (فرشة)', exact=True).last.click(); await page.wait_for_timeout(500)
        assert await page.get_by_text('أعشاش البيض', exact=True).count(), 'floor design adds nests'
        await page.get_by_text('→ رجوع', exact=True).last.click(); await page.wait_for_timeout(900)
        await page.get_by_text('دفعة 14', exact=True).last.click(); await page.wait_for_timeout(900)
        assert await page.get_by_text('مراحل الدفعة', exact=True).count(), 'batch'
        assert await page.get_by_text('الخصوبة', exact=False).count(), 'fertility computed'
        await shot('28_batch')
        await page.get_by_label('عدد الصيصان السليمة', exact=True).last.fill('9999')
        await tap('سجّل الفقس وأغلق الدفعة'); await page.wait_for_timeout(500)
        assert await page.get_by_text('أكبر من البيض المخصب', exact=False).count(), 'impossible hatch refused'
        await page.get_by_text('→ رجوع', exact=True).last.click(); await page.wait_for_timeout(700)
        await page.get_by_role('tab', name='حسابي').first.click(); await page.wait_for_timeout(500); await tap('تسجيل الخروج'); await page.wait_for_timeout(800)

        # new poultry account goes straight to its own section
        await page.goto(BASE); await page.wait_for_timeout(2000)
        await tap('ابدأ مجاناً')
        await tap('مربي مواشي ودواجن'); await tap('متابعة')
        await page.get_by_role('checkbox', name='أربي مواشي').first.click()
        await page.get_by_role('checkbox', name='مدجنة أو فقاسة').first.click()
        await tap('متابعة')
        await page.get_by_label('الاسم', exact=True).last.fill('أم سامر')
        await choose('المحافظة في سوريا', 'طرطوس')
        # a city that is not in the list is typed in
        await choose('المدينة', 'مدينة أخرى (اكتبها)')
        await page.get_by_label('اسم المدينة', exact=True).last.fill('الحميدية')
        await tap('متابعة')
        # both: the email signs in, the phone is added as a second way in
        await page.get_by_label('البريد الإلكتروني (اختياري)', exact=True).last.fill('umsamer@example.com')
        await page.get_by_label('رقم الهاتف', exact=True).last.fill('0966111222')
        await page.get_by_label('كلمة السر', exact=True).last.fill('بيض طازج كل يوم')
        await page.get_by_label('أعد كتابة كلمة السر', exact=True).last.fill('بيض طازج كل يوم')
        await page.get_by_role('checkbox').last.click()
        await tap('إنشاء الحساب'); await page.wait_for_timeout(1800)
        assert await page.get_by_role('tab', name='مدجنتي').count() and not await page.get_by_role('tab', name='أرضي').count(), 'new poultry account'
        await tap('حسابي')
        assert await page.get_by_text('البريد غير موثّق · الجوال غير موثّق', exact=True).count(), 'email and phone both on the account'
        await page.get_by_role('tab', name='الرئيسية').first.click(); await page.wait_for_timeout(600)
        await page.get_by_role('tab', name='مدجنتي').first.click(); await page.wait_for_timeout(800)
        await tap('أضف عنبراً')
        await page.get_by_label('اسم العنبر', exact=True).last.fill('عنبر الساحل')
        await page.get_by_label('عدد الطيور عند الإدخال', exact=True).last.fill('5000')
        await tap('احفظ العنبر'); await page.wait_for_timeout(1200)
        assert await page.get_by_text('ابدأ السجل اليومي', exact=True).count(), 'new house opens with first-log advice'
        await shot('29_new_house')

        # ---- land scan, 3D model and planting plan
        await page.goto(BASE); await page.wait_for_timeout(1500)
        if await page.get_by_role('tab', name='حسابي').count():
            await page.get_by_role('tab', name='حسابي').first.click(); await page.wait_for_timeout(500); await tap('تسجيل الخروج'); await page.wait_for_timeout(800)
        await login('0911111111')
        await page.get_by_role('tab', name='أرضي').first.click(); await page.wait_for_timeout(800)
        await page.get_by_text('كرم الزيتون الجديد', exact=True).first.click(); await page.wait_for_timeout(900)
        await page.get_by_text('مجسم الأرض ثلاثي الأبعاد وخطة الزراعة', exact=True).first.click()
        await page.get_by_text('الكميات المطلوبة', exact=True).first.wait_for(timeout=20000)
        await page.get_by_text(re.compile(r'^الزيتون \d+%$')).last.click(); await page.wait_for_timeout(800)
        assert await page.get_by_text('عدد الأشجار', exact=True).count(), 'olive grove plan has tree count'
        assert await page.get_by_text('متى تزرع؟', exact=True).count(), 'when to plant'
        assert await page.get_by_text('اتجاه الخطوط', exact=False).count(), 'row direction'
        await page.wait_for_timeout(1500); await shot('30_plan_olive')
        svg = page.locator('svg').filter(has=page.locator('polygon')).filter(visible=True).last
        box = await svg.bounding_box()
        await page.mouse.move(box['x'] + box['width'] * 0.3, box['y'] + box['height'] / 2); await page.mouse.down()
        await page.mouse.move(box['x'] + box['width'] * 0.7, box['y'] + box['height'] / 2, steps=8); await page.mouse.up()
        await page.wait_for_timeout(400)
        await page.get_by_text('2 · التخطيط', exact=True).first.click(); await page.wait_for_timeout(500); await shot('31_plan_layout')
        await page.get_by_text('الأرض محضّرة؟', exact=True).first.click(); await page.wait_for_timeout(600)
        await page.mouse.wheel(0, 900); await page.wait_for_timeout(400); await shot('32_plan_details')
        await page.mouse.wheel(0, 1500); await page.wait_for_timeout(400); await shot('33_plan_steps')
        # back to land list → wheat field: scan with GPS, photo, draw by dimensions
        await page.get_by_text('→ رجوع', exact=True).last.click(); await page.wait_for_timeout(700)
        await page.get_by_text('→ رجوع', exact=True).last.click(); await page.wait_for_timeout(700)
        await page.get_by_text('حقل تل تمر', exact=True).last.click(); await page.wait_for_timeout(900)
        await page.get_by_text('مجسم الأرض ثلاثي الأبعاد وخطة الزراعة', exact=True).last.click()
        await page.get_by_text('الكميات المطلوبة', exact=True).last.wait_for(timeout=20000)
        await page.get_by_text(re.compile(r'^الشعير \d+%$')).last.click(); await page.wait_for_timeout(800)
        assert await page.get_by_text('البذار', exact=True).count(), 'field crop seed quantity'
        await shot('34_plan_field')
        await page.get_by_text('عدّل المسح أو أضف نقاطاً وصوراً', exact=True).last.click(); await page.wait_for_timeout(1200)
        await page.get_by_text('تربة', exact=True).last.click()
        await page.get_by_label('وصف قصير (اختياري)', exact=True).last.fill('تربة طينية حمراء')
        await page.get_by_text('أضف «تربة» من موقعي الآن', exact=True).last.click(); await page.wait_for_timeout(1500)
        assert await page.get_by_text('أُضيفت النقطة', exact=False).count(), 'GPS point added'
        await page.get_by_text('ماء أو بئر', exact=True).last.click()
        async with page.expect_file_chooser(timeout=8000) as fc:
            await page.get_by_text('صوّر وأضف النقطة', exact=True).last.click()
        chooser = await fc.value
        await chooser.set_files(os.path.join(os.path.dirname(__file__), 'soil.jpg')); await page.wait_for_timeout(2000)
        assert await page.get_by_label('صورة النقطة').count(), 'photo thumbnail shown'
        await shot('35_scan')
        await page.get_by_label('الطول (م)', exact=True).last.fill('300')
        await page.get_by_label('العرض (م)', exact=True).last.fill('120')
        await page.get_by_text('شرق – غرب', exact=True).last.click()
        await page.get_by_text('ارسم الأرض', exact=True).last.click(); await page.wait_for_timeout(1500)
        assert await page.get_by_text('رُسمت الأرض', exact=False).count(), 'drawn by dimensions'
        assert await page.get_by_text('36 دونم', exact=False).count() or await page.get_by_text('36.0 دونم', exact=False).count(), '300×120 = 36 dunam'
        await page.get_by_text('اعرض المجسم وخطة الزراعة', exact=True).last.click()
        await page.get_by_text('الكميات المطلوبة', exact=True).last.wait_for(timeout=20000)
        await shot('36_plan_after_scan')

        # ---- «أرضي» always opens the list of lands, not the last land seen
        await page.goto(BASE); await page.wait_for_timeout(1500)
        if await page.get_by_role('tab', name='حسابي').count():
            await page.get_by_role('tab', name='حسابي').first.click(); await page.wait_for_timeout(500); await tap('تسجيل الخروج'); await page.wait_for_timeout(800)
        await login('0911111111')
        await page.get_by_role('tab', name='أرضي').first.click(); await page.wait_for_timeout(800)
        await page.get_by_text('كرم الزيتون الجديد', exact=True).first.click(); await page.wait_for_timeout(1200)
        assert await page.get_by_text('ماذا تريد أن تزرع في هذه الأرض؟', exact=True).count(), 'land page open'
        await page.get_by_role('tab', name='الرئيسية').first.click(); await page.wait_for_timeout(700)
        await page.get_by_role('tab', name='أرضي').first.click(); await page.wait_for_timeout(900)
        assert await page.get_by_text('＋ أضف أرضاً أخرى', exact=True).filter(visible=True).count(), 'the lands tab opens the list'
        assert await page.get_by_text('حقل تل تمر', exact=True).filter(visible=True).count() and await page.get_by_text('كرم الزيتون الجديد', exact=True).filter(visible=True).count()
        # explanations are folded until tapped
        assert not await page.get_by_text('لا تتكرر أرض بالاسم نفسه أو بالمكان نفسه.', exact=True).filter(visible=True).count(), 'explanation hidden'
        await page.get_by_label('كيف أستفيد من «أرضي»؟').filter(visible=True).first.click(); await page.wait_for_timeout(300)
        assert await page.get_by_text('لا تتكرر أرض بالاسم نفسه أو بالمكان نفسه.', exact=True).filter(visible=True).count(), 'explanation opens'
        await shot('40_lands_list')

        # ---- the farmer picks a type of planting; each kind shows how long it takes and where to buy it
        await page.get_by_label('حقل تل تمر، افتح ملف الأرض').filter(visible=True).last.click(); await page.wait_for_timeout(1200)
        await page.get_by_text('🌾 حبوب (حنطة وشعير وذرة)', exact=True).filter(visible=True).first.click(); await page.wait_for_timeout(500)
        assert await page.get_by_text('قمح (حنطة)', exact=True).filter(visible=True).count(), 'wheat listed under cereals'
        assert await page.get_by_text('⏱ المدة: 150–200 يوماً', exact=False).filter(visible=True).count(), 'growing time shown'
        await page.get_by_text('🌹 زهور وورود ونباتات زينة', exact=True).filter(visible=True).first.click(); await page.wait_for_timeout(500)
        assert await page.get_by_text('توليب (خزامى هولندية)', exact=True).filter(visible=True).count(), 'flowers listed'
        await shot('41_what_to_plant')
        await page.get_by_text('🌾 حبوب (حنطة وشعير وذرة)', exact=True).filter(visible=True).first.click(); await page.wait_for_timeout(500)
        await page.get_by_text('أين أشتريه؟', exact=True).filter(visible=True).first.click(); await page.wait_for_timeout(1500)
        assert await page.get_by_text('مشتل الجزيرة', exact=True).filter(visible=True).count(), 'wheat seller found'
        assert await page.get_by_text('4,500 ل.س / كغ', exact=False).filter(visible=True).count(), 'wheat price shown'
        assert not await page.get_by_text('بذور الشام', exact=True).filter(visible=True).count(), 'a shop without wheat is not listed'
        await shot('42_sellers_wheat')
        await page.get_by_text('مشتل الجزيرة', exact=True).filter(visible=True).first.click(); await page.wait_for_timeout(1200)
        assert await page.get_by_text('يبيع حبوب', exact=False).filter(visible=True).count(), 'shop described by the app'
        await shot('43_shop_page')
        await page.get_by_text('→ رجوع', exact=True).filter(visible=True).last.click(); await page.wait_for_timeout(800)
        await page.get_by_text('🩺 أطباء بيطريون', exact=True).filter(visible=True).first.click(); await page.wait_for_timeout(1000)
        assert await page.get_by_text('د. سامر', exact=True).filter(visible=True).count(), 'verified vet listed'

        # ---- a photo from a land comes back with what the land can give and how long each takes
        await page.get_by_role('tab', name='أرضي').first.click(); await page.wait_for_timeout(1500)
        await shot('44a_lands_again')
        await page.get_by_label('حقل تل تمر، افتح ملف الأرض').filter(visible=True).last.click(); await page.wait_for_timeout(1200)
        await page.get_by_text('صوّر مشكلة في هذه الأرض', exact=True).filter(visible=True).last.click(); await page.wait_for_timeout(1200)
        assert await page.get_by_text('في أي أرض؟', exact=True).filter(visible=True).count(), 'land choice on the photo screen'
        async with page.expect_file_chooser(timeout=8000) as fc:
            await page.get_by_text('اختر صورة', exact=True).filter(visible=True).last.click()
        chooser = await fc.value
        await chooser.set_files(os.path.join(os.path.dirname(__file__), 'soil.jpg')); await page.wait_for_timeout(1500)
        await page.get_by_text('شخّص الصورة', exact=True).filter(visible=True).last.click(); await page.wait_for_timeout(2000)
        assert await page.get_by_text('ما تستفيده من هذه الأرض', exact=True).filter(visible=True).count(), 'land advice shown'
        assert await page.get_by_text('⏱ المدة: 150–200 يوماً', exact=False).filter(visible=True).count(), 'each point has a duration'
        await shot('44_diagnosis_land_advice')

        # ---- a seed seller: shop, prices by type of planting, nothing typed by hand
        await page.get_by_role('tab', name='حسابي').first.click(); await page.wait_for_timeout(500); await tap('تسجيل الخروج'); await page.wait_for_timeout(800)
        await login('0988888888')
        assert await page.get_by_role('tab', name='متجري').count(), 'seller has a shop tab'
        assert not await page.get_by_role('tab', name='أرضي').count()
        await page.get_by_role('tab', name='متجري').first.click(); await page.wait_for_timeout(1200)
        assert await page.get_by_text('متجرك موثّق ويظهر للمزارعين في بلدك.', exact=True).filter(visible=True).count()
        await shot('45_my_shop')
        await page.get_by_label('حبوب (حنطة وشعير وذرة): 2 سعر').filter(visible=True).first.click(); await page.wait_for_timeout(1200)
        oats = page.get_by_text('شوفان', exact=True).filter(visible=True).first
        await oats.scroll_into_view_if_needed()
        card = page.locator('div').filter(has=page.get_by_text('شوفان', exact=True)).filter(has=page.get_by_text('بذور', exact=True)).last
        await card.get_by_text('بذور', exact=True).first.click(); await page.wait_for_timeout(300)
        await page.get_by_label('سعر شوفان بذور').fill('3200')
        await page.get_by_text('احفظ (3)', exact=True).filter(visible=True).last.click(); await page.wait_for_timeout(1200)
        assert await page.get_by_text('حُفظ 3 سعر.', exact=True).filter(visible=True).count(), 'prices saved'
        await shot('46_shop_prices')
        await page.get_by_text('→ متجري', exact=True).filter(visible=True).last.click(); await page.wait_for_timeout(1200)
        assert await page.get_by_text('يبيع حبوب (حنطة وشعير وذرة): بذور (3 أصناف)', exact=False).filter(visible=True).count(), 'summary updated by itself'

        real = [e for e in errors if 'favicon' not in e and 'open-meteo' not in e and 'status of 429' not in e]
        print('ERRORS:', real[:10])
        print('E2E OK')
        await b.close()

asyncio.run(main())
