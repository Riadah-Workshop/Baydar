// Public homepage of the website, for visitors who are not signed in.
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { DEMO_CODE, DEMO_PASSWORD } from '../lib/api/demoBackend';
import { api } from '../lib/api';
import type { ElevationGrid } from '../lib/elevation';
import type { XY } from '../lib/geo';
import { colors } from '../lib/theme';
import { Icon3D, type Icon3DName } from './Icon3D';
import { Land3D } from './Land3D';
import { Logo } from './Logo';
import { TabIcon } from './TabIcon';

const WHEAT = '#C8902E';
const MAX = 1160;

// A small made-up hillside with an olive grove, drawn by the real 3D component.
const DEMO_POLY: XY[] = [{ x: -60, y: -45 }, { x: 55, y: -55 }, { x: 65, y: 40 }, { x: -50, y: 50 }];
const DEMO_GRID: ElevationGrid = {
  source: 'snapshot', n: 10, minX: -90, maxX: 90, minY: -85, maxY: 85,
  z: Array.from({ length: 10 }, (_, j) => Array.from({ length: 10 }, (_, i) => 600 + j * 2.2 + Math.sin(i / 2.2) * 2.5)),
};
const DEMO_TREES: XY[] = [];
for (let x = -48; x <= 50; x += 9) for (let y = -38; y <= 40; y += 9) DEMO_TREES.push({ x: x + (y % 2 ? 2 : 0), y });

const FEATURES: { icon: Icon3DName | 'land' | 'requests'; title: string; text: string }[] = [
  { icon: 'wheat', title: 'أرضك وطقسها لحظة بلحظة', text: 'توصيات المحاصيل حسب تربتك ومنطقة الاستقرار، وطقس يتحدث كل 15 دقيقة: الصقيع، والري بالمتر المكعب، وأنسب وقت للرش.' },
  { icon: 'land', title: 'مجسم أرضك ثلاثي الأبعاد', text: 'امشِ حول أرضك بالهاتف وصوّر نقاطها، فترى تضاريسها الحقيقية واتجاه الخطوط ومكان كل شجرة، مع الكميات والتواريخ.' },
  { icon: 'sheep', title: 'قطيعك في جيبك', text: 'سجل لكل حيوان، وجدول اللقاحات في سوريا، وتنبيه الإجهاد الحراري للأغنام والماعز والأبقار.' },
  { icon: 'cow', title: 'الأبقار الهولندية', text: 'سجل حليب يومي يُقارن بالمتوقع، وتذكير بمواعيد التلقيح والتجفيف، ودليل التغذية والصحة.' },
  { icon: 'chicken', title: 'المداجن والفقاسات', text: 'سجل يومي للعنابر، ومقارنة بمعيار السلالة، وتشخيص دفعات التفقيس، ومصمم للمدجنة الجديدة.' },
  { icon: 'requests', title: 'طبيب أو مهندس قريب منك', text: 'اطلب طبيباً بيطرياً أو مهندساً زراعياً موثّقاً في محافظتك. أول من يقبل يتواصل معك.' },
];

const STEPS = [
  { n: '1', t: 'سجّل برقم هاتفك', d: 'حساب مجاني بكلمة سر ورمز تحقق على واتساب.' },
  { n: '2', t: 'أضف ما تعمل به', d: 'أرضك، أو قطيعك، أو عنابرك. لا ترى إلا ما يخصك.' },
  { n: '3', t: 'تابع وتلقَّ التوصيات', d: 'لكل توصية مصدرها ونسبة ثقتها، ومختص قريب عند الحاجة.' },
];

function Btn({ title, onPress, tone = 'wheat' }: { title: string; onPress: () => void; tone?: 'wheat' | 'light' | 'green' | 'outline' }) {
  const st = {
    wheat: { bg: WHEAT, fg: '#1C1406', bd: WHEAT },
    light: { bg: 'transparent', fg: '#FFFFFF', bd: 'rgba(255,255,255,0.7)' },
    green: { bg: colors.green, fg: '#FFFFFF', bd: colors.green },
    outline: { bg: 'transparent', fg: colors.green, bd: colors.green },
  }[tone];
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => ({ minHeight: 50, paddingHorizontal: 22, borderRadius: 14, borderWidth: 2, borderColor: st.bd, backgroundColor: st.bg, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.85 : 1 })}>
      <Text style={{ color: st.fg, fontWeight: '800', fontSize: 16 }}>{title}</Text>
    </Pressable>
  );
}

function Band({ children, bg, pad = 56 }: { children: React.ReactNode; bg?: string; pad?: number }) {
  return (
    <View style={{ backgroundColor: bg, paddingVertical: pad, paddingHorizontal: 20 }}>
      <View style={{ width: '100%', maxWidth: MAX, alignSelf: 'center', gap: 24 }}>{children}</View>
    </View>
  );
}

export function Landing() {
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const heroArt = Math.min(wide ? 520 : width - 40, 560);
  const signup = () => router.push('/signup');
  const login = () => router.push('/login');

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.ground }} contentContainerStyle={{ flexGrow: 1 }}>
      {/* top bar */}
      <View style={{ backgroundColor: colors.green, paddingHorizontal: 20, paddingVertical: 14 }}>
        <View style={{ width: '100%', maxWidth: MAX, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ backgroundColor: colors.ground, borderRadius: 24, padding: 3 }}><Logo size={40} /></View>
          <Text style={{ color: '#FFFFFF', fontSize: 22, fontWeight: '800', flex: 1 }}>بيدر</Text>
          <Pressable accessibilityRole="link" onPress={login} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }}>
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>تسجيل الدخول</Text>
          </Pressable>
          {wide ? <Btn title="إنشاء حساب" onPress={signup} /> : null}
        </View>
      </View>

      {/* hero */}
      <Band bg={colors.green} pad={wide ? 48 : 32}>
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 32, alignItems: 'center' }}>
          <View style={{ flex: wide ? 1 : undefined, gap: 18 }}>
            <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: wide ? 52 : 36, lineHeight: wide ? 62 : 46, fontWeight: '800' }}>من البذرة إلى البيدر</Text>
            <Text style={{ color: '#E3F0E5', fontSize: wide ? 19 : 17, lineHeight: wide ? 32 : 28 }}>
              منصة مجانية بالعربية للمزارعين ومربي المواشي وأصحاب المداجن. توصيات مبنية على أرضك وطقسك وسجلاتك، وطبيب أو مهندس قريب منك عند الحاجة.
            </Text>
            <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
              <Btn title="ابدأ مجاناً" onPress={signup} />
              <Btn title="لدي حساب" onPress={login} tone="light" />
            </View>
            <Text style={{ color: '#B9D6C3', fontSize: 13.5 }}>يعمل من المتصفح على الحاسوب والهاتف، وتطبيق الآيفون قريباً.</Text>
          </View>
          <View style={{ backgroundColor: '#F6F4EC', borderRadius: 22, padding: 12, gap: 6 }}>
            <Land3D poly={DEMO_POLY} grid={DEMO_GRID} trees={DEMO_TREES} stage="planted" width={heroArt - 24} height={Math.round((heroArt - 24) * 0.62)} />
            <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>مثال توضيحي: كرم زيتون على سفح، كما يرسمه بيدر من مسح الأرض.</Text>
          </View>
        </View>
      </Band>

      {/* features */}
      <Band>
        <Text accessibilityRole="header" style={{ fontSize: wide ? 34 : 26, fontWeight: '800', color: colors.ink }}>كل ما تعمل به، في مكان واحد</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
          {FEATURES.map((f) => (
            <View key={f.title} style={{ width: wide ? '31.5%' : '100%', flexGrow: 1, backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 20, gap: 10 }}>
              {f.icon === 'land' || f.icon === 'requests'
                ? <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: colors.greenTint, alignItems: 'center', justifyContent: 'center' }}><TabIcon name={f.icon} color={colors.green} size={30} /></View>
                : <Icon3D name={f.icon} size={56} />}
              <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink }}>{f.title}</Text>
              <Text style={{ fontSize: 15.5, lineHeight: 26, color: colors.inkSoft }}>{f.text}</Text>
            </View>
          ))}
        </View>
      </Band>

      {/* how it works */}
      <Band bg="#EAF2E6">
        <Text accessibilityRole="header" style={{ fontSize: wide ? 34 : 26, fontWeight: '800', color: colors.ink }}>كيف يعمل</Text>
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16 }}>
          {STEPS.map((s) => (
            <View key={s.n} style={{ flex: wide ? 1 : undefined, flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800' }}>{s.n}</Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink }}>{s.t}</Text>
                <Text style={{ fontSize: 15.5, lineHeight: 25, color: colors.inkSoft }}>{s.d}</Text>
              </View>
            </View>
          ))}
        </View>
      </Band>

      {/* professionals + principles */}
      <Band>
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 20 }}>
          <View style={{ flex: wide ? 1 : undefined, backgroundColor: colors.green, borderRadius: 22, padding: 26, gap: 12 }}>
            <Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: 26, fontWeight: '800' }}>للأطباء البيطريين والمهندسين الزراعيين</Text>
            <Text style={{ color: '#E3F0E5', fontSize: 16, lineHeight: 27 }}>
              تصلك طلبات المزارعين والمربين في محافظتك، ويأخذ الطلب أول من يقبله. يظهر رقم الهاتف للطرفين بعد القبول فقط، وتكتب العلاج وفترة السحب في سجل الحيوان. الحسابات المهنية تُوثَّق برقم النقابة قبل التفعيل.
            </Text>
            <View style={{ flexDirection: 'row' }}><Btn title="سجّل كمختص" onPress={signup} /></View>
          </View>
          <View style={{ flex: wide ? 1 : undefined, gap: 14, paddingVertical: 6 }}>
            {[
              ['مجاني بالكامل', 'مشروع إنساني: لا اشتراك ولا إعلانات.'],
              ['المصدر ونسبة الثقة مع كل توصية', 'مبني على مراجع الفاو وإيكاردا والهيئة العامة للبحوث العلمية الزراعية، ونقول بوضوح متى تكون التوصية تقريبية.'],
              ['بياناتك لك', 'لا يرى أرضك أو قطيعك أو عنابرك أحد غيرك، إلا المختص الذي تطلبه بعد قبوله. وتحذف حسابك متى شئت.'],
              ['بالعربية ولكل الناس', 'واجهة بسيطة بخط كبير وأيقونات واضحة، تبدأ من سوريا وتمتد إلى البلاد العربية.'],
            ].map(([t, d]) => (
              <View key={t} style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ width: 10, borderRadius: 5, backgroundColor: WHEAT }} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ fontSize: 17, fontWeight: '800', color: colors.ink }}>{t}</Text>
                  <Text style={{ fontSize: 15, lineHeight: 25, color: colors.inkSoft }}>{d}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </Band>

      {/* call to action + demo */}
      <Band bg="#F0E6CF" pad={44}>
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 20, alignItems: wide ? 'center' : 'stretch' }}>
          <View style={{ flex: wide ? 1 : undefined, gap: 8 }}>
            <Text style={{ fontSize: wide ? 30 : 24, fontWeight: '800', color: colors.ink }}>جرّبه الآن من متصفحك</Text>
            <Text style={{ fontSize: 16, color: colors.inkSoft, lineHeight: 26 }}>المنصة تعمل على الحاسوب والهاتف. تطبيق الآيفون قيد الإعداد للمتجر، ثم الأندرويد.</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
            <Btn title="إنشاء حساب مجاني" onPress={signup} tone="green" />
            <Btn title="تسجيل الدخول" onPress={login} tone="outline" />
          </View>
        </View>
        {api.mode === 'demo' ? (
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, gap: 4 }}>
            <Text style={{ fontWeight: '800', color: colors.green, fontSize: 16 }}>نسخة تجريبية: البيانات على هذا الجهاز فقط، ولا تصل رسائل حقيقية.</Text>
            <Text style={{ color: colors.inkSoft }}>رمز التحقق: {DEMO_CODE} · كلمة السر لكل الحسابات الجاهزة: {DEMO_PASSWORD}</Text>
            <Text style={{ color: colors.inkSoft }}>مزارع ومربي 0911111111 · صاحب مدجنة 0922222222 · طبيب بيطري 0933333333 · مهندسة زراعية 0944444444 · مدير 0900000000</Text>
            <Text style={{ color: colors.inkSoft }}>بالبريد الإلكتروني: sami@baydar.tech</Text>
          </View>
        ) : null}
      </Band>

      <View style={{ backgroundColor: colors.ink, paddingVertical: 24, paddingHorizontal: 20 }}>
        <View style={{ width: '100%', maxWidth: MAX, alignSelf: 'center', flexDirection: wide ? 'row' : 'column', gap: 8, justifyContent: 'space-between' }}>
          <Text style={{ color: '#E7E2D3', fontWeight: '700' }}>بيدر · مشروع إنساني مجاني</Text>
          <Text style={{ color: '#A9B3AA', fontSize: 13 }}>توصيات بيدر إرشادية ولا تغني عن الطبيب البيطري والمهندس الزراعي.</Text>
        </View>
      </View>
    </ScrollView>
  );
}
