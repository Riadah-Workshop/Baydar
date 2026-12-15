"""Post-process the web export.

Default (the real website): absolute paths, so any address such as /land/123 works when opened or refreshed directly.
--trial (the claude.ai trial page): relative paths, because that page is served under an unknown folder.
Both: Arabic RTL document, embedded favicon, description for search engines and link previews,
and the bundle moved from "_expo/" to "static/" (some hosts reserve names starting with "_")."""
import base64, pathlib, shutil, sys

args = [a for a in sys.argv[1:] if not a.startswith('--')]
trial = '--trial' in sys.argv
d = pathlib.Path(args[0] if args else 'dist')
idx = d / 'index.html'
h = idx.read_text(encoding='utf-8')
h = h.replace('<html lang="en">', '<html lang="ar" dir="rtl">')

fav = pathlib.Path(__file__).resolve().parent.parent / 'assets' / 'favicon.png'
h = h.replace('href="/favicon.ico"', 'href="data:image/png;base64,' + base64.b64encode(fav.read_bytes()).decode() + '"')

desc = ('بيدر منصة مجانية بالعربية للمزارعين ومربي المواشي وأصحاب المداجن: توصيات المحاصيل والطقس اللحظي، '
        'ومجسم ثلاثي الأبعاد للأرض مع خطة الزراعة، وسجل القطيع والأبقار الهولندية، ومتابعة العنابر والفقاسات، '
        'وطلب طبيب بيطري أو مهندس زراعي قريب.')
meta = [
    f'<meta name="description" content="{desc}" />',
    '<meta property="og:type" content="website" />',
    '<meta property="og:locale" content="ar_SY" />',
    '<meta property="og:title" content="بيدر — من البذرة إلى البيدر" />',
    f'<meta property="og:description" content="{desc}" />',
    '<meta name="theme-color" content="#1F4D3A" />',
]
if not trial:
    # Add to home screen (iPhone and Android): opens full screen like an app.
    meta += [
        '<link rel="manifest" href="/manifest.json" />',
        '<link rel="apple-touch-icon" href="/icon-180.png" />',
        '<meta name="apple-mobile-web-app-capable" content="yes" />',
        '<meta name="mobile-web-app-capable" content="yes" />',
        '<meta name="apple-mobile-web-app-title" content="بيدر" />',
    ]
if trial:
    meta.append('<meta name="claude:search" content="نسخة تجريبية من منصة بيدر بالعربية للمزارعين ومربي المواشي وأصحاب المداجن. '
                'صفحة رئيسية للزوار، ثم حسابات تجريبية لرؤية التوصيات والطقس ومجسم الأرض ثلاثي الأبعاد والقطيع والعنابر. '
                'واجهة خضراء من اليمين لليسار، بقائمة جانبية على الحاسوب وأزرار سفلية على الهاتف." />')
if 'name="description"' not in h:
    h = h.replace('<title>بيدر</title>', '<title>بيدر — من البذرة إلى البيدر</title>\n    ' + '\n    '.join(meta), 1)

src_dir = d / '_expo' / 'static' / 'js' / 'web'
if src_dir.exists():
    dst = d / 'static' / 'js'
    dst.mkdir(parents=True, exist_ok=True)
    for f in src_dir.iterdir():
        shutil.move(str(f), dst / f.name)
    shutil.rmtree(d / '_expo')
prefix = './static/js/' if trial else '/static/js/'
h = h.replace('src="/_expo/static/js/web/', f'src="{prefix}')
idx.write_text(h, encoding='utf-8')
print('postbuild ok', '(trial)' if trial else '(website)')
