"""Make the generated Android project sign release builds with Baydar's own key.

Run after `expo prebuild -p android`. The key's location and password come from environment
variables at build time (BAYDAR_KEYSTORE, BAYDAR_KEYSTORE_PASSWORD), so nothing secret is written
into the project. Also sets the version code and name.
usage: python3 scripts/android-release-signing.py android/app/build.gradle <versionCode> <versionName>
"""
import re
import sys

path, code, name = sys.argv[1], int(sys.argv[2]), sys.argv[3]
s = open(path, encoding='utf-8').read()

release_cfg = """        release {
            storeFile file(System.getenv('BAYDAR_KEYSTORE'))
            storePassword System.getenv('BAYDAR_KEYSTORE_PASSWORD')
            keyAlias 'baydar'
            keyPassword System.getenv('BAYDAR_KEYSTORE_PASSWORD')
        }
"""
anchor = '    signingConfigs {\n'
assert anchor in s, 'signingConfigs block not found'
s = s.replace(anchor, anchor + release_cfg, 1)

# In the release build type, use the release key instead of the debug one.
m = re.search(r'(        release \{\n(?:.*\n)*?)(\s*signingConfig signingConfigs\.debug)', s[s.index('    buildTypes {'):])
assert m, 'release build type not found'
start = s.index('    buildTypes {') + m.start(2)
s = s[:start] + s[start:].replace('signingConfig signingConfigs.debug', 'signingConfig signingConfigs.release', 1)

s, n1 = re.subn(r'versionCode \d+', f'versionCode {code}', s, count=1)
s, n2 = re.subn(r'versionName "[^"]*"', f'versionName "{name}"', s, count=1)
assert n1 == 1 and n2 == 1, 'version lines not found'
open(path, 'w', encoding='utf-8').write(s)
print(f'release signing set; version {name} ({code})')
