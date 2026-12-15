// Public homepage of the website, for visitors who are not signed in.
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, Text, useWindowDimensions, View, Linking } from 'react-native';
import { DEMO_CODE, DEMO_PASSWORD } from '../lib/api/demoBackend';
import { api } from '../lib/api';
import type { ElevationGrid } from '../lib/elevation';
import type { XY } from '../lib/geo';
import { colors } from '../lib/theme';
import { Icon3D, type Icon3DName } from './Icon3D';
import { Land3D } from './Land3D';
import { Logo } from './Logo';
import { TabIcon } from './TabIcon';
import { Amount, CurrencySign } from './CurrencySign';
import { CountUp, Crossfade, LiftCard, Pop, Reveal } from './Motion';
import { PLACES, countryOf, flagOf } from '../content/places';
import { CURRENCIES } from '../lib/money';
import { useSiteCountry } from '../lib/siteCountry';
import type { Currency } from '../lib/api/types';

/** The latest Android app, built and published by GitHub (Actions → Build Android app). */
const ANDROID_APK = 'https://github.com/Riadah-Workshop/Baydar/releases/latest/download/baydar.apk';

// A season's example profit in each currency (illustration only), for the "your own currency" card.
const SAMPLE: Partial<Record<Currency, [number, number]>> = {
  SYP: [9_800_000, 6_280_000], IQD: [4_600_000, 3_050_000], JOD: [2_400, 1_550], LBP: [310_000_000, 198_000_000], ILS: [12_500, 8_100],
  SAR: [16_200, 10_400], AED: [15_800, 10_150], KWD: [1_320, 860], QAR: [15_700, 10_100], BHD: [1_620, 1_050], OMR: [1_660, 1_070],
  YER: [5_400_000, 3_500_000], EGP: [168_000, 109_000],
};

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
  { icon: 'sheep', title: 'قطيعك في جيبك', text: 'سجل لكل حيوان، وجدول اللقاحات، وتذكير بالجرعة التالية، وتنبيه الإجهاد الحراري للأغنام والماعز والأبقار.' },
  { icon: 'cow', title: 'الأبقار الهولندية', text: 'سجل حليب يومي يُقارن بالمتوقع، وتذكير بمواعيد التلقيح والتجفيف، ودليل التغذية والصحة.' },
  { icon: 'chicken', title: 'المداجن والفقاسات', text: 'سجل يومي للعنابر، ومقارنة بمعيار السلالة، وتشخيص دفعات التفقيس، ومصمم للمدجنة الجديدة.' },
  { icon: 'requests', title: 'طبيب أو مهندس قريب منك', text: 'صوّر النبتة أو الحيوان المريض لتعرف الأسباب المحتملة، واطلب طبيباً بيطرياً أو مهندساً زراعياً موثّقاً في محافظتك.' },
];

const STEPS = [
  { n: '1', t: 'اختر بلدك وسجّل', d: 'حساب مجاني بالبريد أو برقم الهاتف، ثم محافظتك أو منطقتك.' },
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
  const [code, setCode] = useSiteCountry();
  const country = countryOf(code);
  const sample = SAMPLE[country.currency] ?? [10_000, 6_000];
  const curLabel = CURRENCIES.find((c) => c.code === country.currency)?.label ?? country.currency;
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
          <Crossfade k={country.code}>
            <View accessibilityLabel={`${country.name}، ${curLabel}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Text style={{ fontSize: 16 }}>{flagOf(country.code)}</Text>
              {wide ? <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{country.name}</Text> : null}
              <View style={{ width: 1, height: 16, backgroundColor: 'rgba(255,255,255,0.35)' }} />
              <CurrencySign currency={country.currency} size={16} color="#F3D48C" />
            </View>
          </Crossfade>
          <Pressable accessibilityRole="link" onPress={login} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 10 }}>
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>تسجيل الدخول</Text>
          </Pressable>
          {wide ? <Btn title="إنشاء حساب" onPress={signup} /> : null}
        </View>
      </View>

      {/* hero */}
      <Band bg={colors.green} pad={wide ? 48 : 32}>
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 32, alignItems: 'center' }}>
          <View style={{ flex: wide ? 1 : undefined, alignSelf: 'stretch', gap: 18 }}>
            <Reveal><Text accessibilityRole="header" style={{ color: '#FFFFFF', fontSize: wide ? 52 : 36, lineHeight: wide ? 62 : 46, fontWeight: '800' }}>من البذرة إلى البيدر</Text></Reveal>
            <Reveal delay={120}><Text style={{ color: '#E3F0E5', fontSize: wide ? 19 : 17, lineHeight: wide ? 32 : 28 }}>
              منصة مجانية بالعربية للمزارعين ومربي المواشي وأصحاب المداجن في البلاد العربية. توصيات مبنية على أرضك وطقسك وسجلاتك، وطبيب أو مهندس قريب منك عند الحاجة.
            </Text></Reveal>
            <Reveal delay={220}>
              <View style={{ gap: 8 }}>
                <Text style={{ color: '#F3D48C', fontWeight: '800' }}>بلدك</Text>
                <ScrollView horizontal={!wide} scrollEnabled={!wide} showsHorizontalScrollIndicator={false} style={{ width: '100%' }} contentContainerStyle={{ gap: 8, paddingVertical: 2, flexDirection: 'row', flexWrap: wide ? 'wrap' : 'nowrap' }}>
                  {PLACES.map((c) => {
                    const on = c.code === country.code;
                    return (
                      <Pressable key={c.code} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => setCode(c.code)}
                        style={(st) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 999,
                          borderWidth: 1.5, borderColor: on ? '#F3D48C' : 'rgba(255,255,255,0.35)', backgroundColor: on ? '#F3D48C' : (st as { hovered?: boolean }).hovered || st.pressed ? 'rgba(255,255,255,0.12)' : 'transparent' })}>
                        <Text style={{ fontSize: 16 }}>{flagOf(c.code)}</Text>
                        <Text style={{ color: on ? '#1C1406' : '#FFFFFF', fontWeight: '700' }}>{c.name}</Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            </Reveal>
            <Reveal delay={320}>
              <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
                <Btn title="ابدأ مجاناً" onPress={signup} />
                <Btn title="لدي حساب" onPress={login} tone="light" />
              </View>
            </Reveal>
            <Text style={{ color: '#B9D6C3', fontSize: 13.5 }}>يعمل من المتصفح على الحاسوب والهاتف، وتطبيق أندرويد للتحميل.</Text>
          </View>
          <Reveal delay={200} distance={28}><View style={{ backgroundColor: '#F6F4EC', borderRadius: 22, padding: 12, gap: 6 }}>
            <Land3D poly={DEMO_POLY} grid={DEMO_GRID} trees={DEMO_TREES} stage="planted" width={heroArt - 24} height={Math.round((heroArt - 24) * 0.62)} />
            <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>مثال توضيحي: كرم زيتون على سفح، كما يرسمه بيدر من مسح الأرض. اسحبه لتدويره.</Text>
          </View></Reveal>
        </View>
      </Band>

      {/* numbers */}
      <View style={{ backgroundColor: '#163A2B', paddingVertical: 22, paddingHorizontal: 20 }}>
        <View style={{ width: '100%', maxWidth: MAX, alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 16, justifyContent: 'space-around' }}>
          {[
            { n: PLACES.length, t: 'بلداً عربياً' },
            { n: PLACES.reduce((s, c) => s + c.regions.length, 0), t: 'محافظة ومنطقة' },
            { n: 15, t: 'دقيقة بين تحديثات الطقس' },
            { n: 100, t: 'مجاني', fmt: (v: number) => `${Math.round(v).toLocaleString('ar')}٪` },
          ].map((x) => (
            <View key={x.t} style={{ alignItems: 'center', minWidth: 130 }}>
              <CountUp to={x.n} format={x.fmt} style={{ color: '#F3D48C', fontSize: 30, fontWeight: '800' }} />
              <Text style={{ color: '#CFE3D6' }}>{x.t}</Text>
            </View>
          ))}
        </View>
      </View>

      {/* your currency */}
      <Band bg="#FBF7EC">
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 28, alignItems: 'center' }}>
          <Reveal style={{ flex: wide ? 1 : undefined, alignSelf: 'stretch', gap: 10 }}>
            <Text accessibilityRole="header" style={{ fontSize: wide ? 34 : 26, fontWeight: '800', color: colors.ink }}>حساباتك بعملة بلدك</Text>
            <Text style={{ fontSize: 16.5, lineHeight: 28, color: colors.inkSoft }}>
              سجّل مصاريف البذار والعلف والدواء، ومبيعات الحليب والبيض والمحصول، فيحسب بيدر ربحك لكل أرض وقطيع وعنبر في الموسم. بعملة {country.name} ({curLabel})، أو بالدولار، دون خلط العملات. ولا يرى أرقامك أحد غيرك.
            </Text>
          </Reveal>
          <Reveal delay={150}>
            <Crossfade k={country.code}>
              <View style={{ width: wide ? 400 : Math.min(400, width - 40), backgroundColor: '#FFFFFF', borderRadius: 22, borderWidth: 1, borderColor: colors.line, padding: 22, gap: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Text style={{ fontWeight: '800', color: colors.ink, fontSize: 17 }}>هذا الموسم · مثال</Text>
                  <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.greenTint, alignItems: 'center', justifyContent: 'center' }}>
                    <CurrencySign currency={country.currency} size={26} color={colors.green} />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {[{ l: 'المبيعات', v: sample[0], c: colors.goodInk }, { l: 'المصاريف', v: sample[1], c: colors.badInk }].map((x) => (
                    <View key={x.l} style={{ flex: 1, backgroundColor: colors.ground, borderRadius: 14, padding: 12, gap: 4, alignItems: 'center' }}>
                      <Text style={{ color: colors.inkSoft }}>{x.l}</Text>
                      <Amount value={x.v} currency={country.currency} size={17} color={x.c} />
                    </View>
                  ))}
                </View>
                <View style={{ alignItems: 'center', gap: 2 }}>
                  <Text style={{ color: colors.inkSoft }}>الربح</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <CountUp key={country.code} to={sample[0] - sample[1]} style={{ fontSize: 34, fontWeight: '800', color: colors.goodInk }} />
                    <CurrencySign currency={country.currency} size={30} color={colors.goodInk} />
                  </View>
                </View>
              </View>
            </Crossfade>
          </Reveal>
        </View>
      </Band>

      {/* features */}
      <Band>
        <Text accessibilityRole="header" style={{ fontSize: wide ? 34 : 26, fontWeight: '800', color: colors.ink }}>كل ما تعمل به، في مكان واحد</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
          {FEATURES.map((f, i) => (
            <Reveal key={f.title} delay={(i % 3) * 110} style={{ width: wide ? '31.5%' : '100%', flexGrow: 1 }}>
            <LiftCard style={{ backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 1, borderColor: colors.line, padding: 20, gap: 10, height: '100%' }}>
              {f.icon === 'land' || f.icon === 'requests'
                ? <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: colors.greenTint, alignItems: 'center', justifyContent: 'center' }}><TabIcon name={f.icon} color={colors.green} size={30} /></View>
                : <Pop delay={(i % 3) * 110 + 150}><Icon3D name={f.icon} size={56} /></Pop>}
              <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink }}>{f.title}</Text>
              <Text style={{ fontSize: 15.5, lineHeight: 26, color: colors.inkSoft }}>{f.text}</Text>
            </LiftCard>
            </Reveal>
          ))}
        </View>
      </Band>

      {/* how it works */}
      <Band bg="#EAF2E6">
        <Text accessibilityRole="header" style={{ fontSize: wide ? 34 : 26, fontWeight: '800', color: colors.ink }}>كيف يعمل</Text>
        <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16 }}>
          {STEPS.map((s, i) => (
            <Reveal key={s.n} delay={i * 140} style={{ flex: wide ? 1 : undefined, flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
              <Pop delay={i * 140 + 120}><View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '800' }}>{s.n}</Text>
              </View></Pop>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink }}>{s.t}</Text>
                <Text style={{ fontSize: 15.5, lineHeight: 25, color: colors.inkSoft }}>{s.d}</Text>
              </View>
            </Reveal>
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
              ['بالعربية ولكل الناس', 'واجهة بسيطة بخط كبير وأيقونات واضحة، في سوريا والعراق والأردن ولبنان وفلسطين ودول الخليج واليمن ومصر.'],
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
            <Text style={{ fontSize: 16, color: colors.inkSoft, lineHeight: 26 }}>المنصة تعمل على الحاسوب والهاتف. على أندرويد حمّل التطبيق. على الآيفون افتح الموقع في Safari، ثم «مشاركة» ← «إضافة إلى الشاشة الرئيسية»، فيعمل كتطبيق.</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
            <Btn title="إنشاء حساب مجاني" onPress={signup} tone="green" />
            <Btn title="حمّل تطبيق أندرويد" onPress={() => Linking.openURL(ANDROID_APK)} tone="outline" />
            <Btn title="تسجيل الدخول" onPress={login} tone="outline" />
          </View>
        </View>
        {api.mode === 'demo' ? (
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 16, padding: 18, gap: 4 }}>
            <Text style={{ fontWeight: '800', color: colors.green, fontSize: 16 }}>نسخة تجريبية: البيانات على هذا الجهاز فقط، ولا تصل رسائل حقيقية.</Text>
            <Text style={{ color: colors.inkSoft }}>رمز التحقق: {DEMO_CODE} · كلمة السر لكل الحسابات الجاهزة: {DEMO_PASSWORD}</Text>
            <Text style={{ color: colors.inkSoft }}>مزارع ومربي 0911111111 · صاحب مدجنة 0922222222 · طبيب بيطري 0933333333 · مهندسة زراعية 0944444444 · مدير 0900000000</Text>
            <Text style={{ color: colors.inkSoft }}>بالبريد الإلكتروني: sami@baydar.tech · من السعودية: 0500000001</Text>
          </View>
        ) : null}
      </Band>

      <View style={{ backgroundColor: colors.ink, paddingVertical: 24, paddingHorizontal: 20 }}>
        <View style={{ width: '100%', maxWidth: MAX, alignSelf: 'center', flexDirection: wide ? 'row' : 'column', gap: 8, justifyContent: 'space-between' }}>
          <Text style={{ color: '#E7E2D3', fontWeight: '700' }}>بيدر · مشروع إنساني مجاني</Text>
          <Text style={{ color: '#A9B3AA', fontSize: 13 }}>توصيات بيدر إرشادية ولا تغني عن الطبيب البيطري والمهندس الزراعي.</Text>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <Text accessibilityRole="link" onPress={() => router.push('/privacy')} style={{ color: '#E7E2D3', fontSize: 13, textDecorationLine: 'underline' }}>سياسة الخصوصية</Text>
            <Text accessibilityRole="link" onPress={() => router.push('/terms')} style={{ color: '#E7E2D3', fontSize: 13, textDecorationLine: 'underline' }}>شروط الاستخدام</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
