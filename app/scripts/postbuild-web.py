# Post-process the web export so it runs as a static page under any path:
# relative asset paths, Arabic/RTL document, and a search description.
import re, sys, pathlib
d = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'dist')
idx = d / 'index.html'
h = idx.read_text(encoding='utf-8')
h = h.replace('<html lang="en">', '<html lang="ar" dir="rtl">')
import base64
fav = pathlib.Path(__file__).resolve().parent.parent / 'assets' / 'favicon.png'
data = 'data:image/png;base64,' + base64.b64encode(fav.read_bytes()).decode()
h = h.replace('src="/_expo/', 'src="./_expo/').replace('href="/favicon.ico"', 'href="' + data + '"')
if 'claude:search' not in h:
    h = h.replace('<title>بيدر</title>', '<title>بيدر</title>\n    <meta name="claude:search" content="نسخة تجريبية من تطبيق بيدر: مرشد زراعي ومربي مواشي بالعربية. يسجّل المستخدم بحساب أو يدخل بحساب تجريبي، ويرى توصيات المحاصيل وتقويمها وسجل قطيعه ويطلب طبيباً بيطرياً أو مهندساً زراعياً. واجهة هاتف خضراء من اليمين لليسار." />')
# Some static hosts reserve names starting with "_": move the bundle to "static/".
import shutil
src_dir = d / '_expo' / 'static' / 'js' / 'web'
if src_dir.exists():
    dst = d / 'static' / 'js'
    dst.mkdir(parents=True, exist_ok=True)
    for f in src_dir.iterdir():
        shutil.move(str(f), dst / f.name)
    shutil.rmtree(d / '_expo')
h = h.replace('./_expo/static/js/web/', './static/js/')
idx.write_text(h, encoding='utf-8')
print('postbuild ok')
