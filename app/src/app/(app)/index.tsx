import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { Icon3D } from '../../components/Icon3D';
import { Badge, Banner, Card, Columns, Empty, H1, H2, P, Row, Screen } from '../../components/ui';
import { MONTHS, recommend, seasonIndex, stageOf, taskFor } from '../../content/crops';
import { VACCINES, isHolstein } from '../../content/livestock';
import { govPoint } from '../../content/governorates';
import { farmAdvice, livestockAdvice, poultryHouseAdvice, type Advice } from '../../content/agroWeather';
import { WeatherCard } from '../../components/WeatherCard';
import { MoneyCard } from '../../components/MoneyCard';
import { RemindersCard } from '../../components/RemindersCard';
import type { Weather } from '../../lib/weather';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { needsContactProof } from '../../lib/contacts';
import { useLoad } from '../../lib/useLoad';
import { colors, alignRight } from '../../lib/theme';

const ROLE_LABEL = { member: 'مزارع / مربي', vet: 'طبيب بيطري', agronomist: 'مهندس زراعي', seller: 'بائع بذور وأشتال', admin: 'مدير المنصة' } as const;
/** The five roles of Baydar: a member is a farmer, a livestock keeper, or both. */
function roleLabel(p: { role: keyof typeof ROLE_LABEL; farms: boolean; raises_livestock: boolean; keeps_poultry: boolean }) {
  if (p.role !== 'member') return ROLE_LABEL[p.role];
  const keeper = p.raises_livestock || p.keeps_poultry;
  return p.farms && keeper ? 'مزارع ومربي مواشي' : p.farms ? 'مزارع' : 'مربي مواشي ودواجن';
}

export default function Home() {
  const { profile } = useAuth();
  const month = seasonIndex();
  const { data } = useLoad(async () => {
    const [broadcasts, lands, animals, requests, houses, batches] = await Promise.all([
      api.listBroadcasts(),
      profile?.farms ? api.listLands() : Promise.resolve([]),
      profile?.raises_livestock ? api.listAnimals() : Promise.resolve([]),
      profile?.role === 'admin' ? Promise.resolve([]) : api.listRequests(),
      profile?.keeps_poultry ? api.listHouses() : Promise.resolve([]),
      profile?.keeps_poultry ? api.listHatchBatches() : Promise.resolve([]),
    ]);
    return { broadcasts, lands, animals, requests, houses, batches };
  }, [profile?.id, profile?.farms, profile?.raises_livestock, profile?.keeps_poultry]);

  if (!profile) return null;
  const isPro = profile.role === 'vet' || profile.role === 'agronomist';
  const topCrop = data?.lands[0] ? recommend(data.lands[0])[0] : null;
  const dueVaccines = (data?.animals ?? []).flatMap((a) => (VACCINES[a.species] ?? []).filter((v) => v.months.includes(month)).map((v) => ({ a, v })));
  const openForMe = isPro ? (data?.requests ?? []).filter((r) => r.status === 'open').length : 0;
  const land0 = profile.farms ? data?.lands[0] : undefined;
  const point = land0?.latitude != null && land0.longitude != null ? { lat: land0.latitude, lon: land0.longitude! } : govPoint(land0?.governorate ?? profile.governorate, profile.country);
  const kinds = [...new Set((data?.animals ?? []).map((a) => a.species))];
  const holstein = (data?.animals ?? []).some((a) => a.species === 'cattle' && isHolstein(a.breed));
  const advise = (w: Weather): Advice[] => {
    const all: Advice[] = [];
    if (land0) {
      const recs = recommend(land0);
      all.push(...farmAdvice(w, land0, [...land0.previous_crops, ...recs.slice(0, 3).map((r) => r.crop.code)], recs.filter((r) => r.fit >= 40 && stageOf(r.crop, month) === 'sow').map((r) => r.crop.code)));
    }
    if (profile.raises_livestock && kinds.length) all.push(...livestockAdvice(w, kinds, holstein));
    if (profile.keeps_poultry && data?.houses.length) all.push(...poultryHouseAdvice(w));
    const order = { bad: 0, warn: 1, info: 2, good: 3 } as const;
    return all.sort((a, b) => order[a.level] - order[b.level]);
  };
  const incubating = (data?.batches ?? []).filter((b) => b.status === 'incubating');
  const birds = (data?.houses ?? []).reduce((s, h) => s + h.birds_placed, 0);
  const audience = (b: { audience: string }) =>
    b.audience === 'all' || (b.audience === 'farmers' && profile.farms) || (b.audience === 'livestock' && (profile.raises_livestock || profile.keeps_poultry)) || (b.audience === 'pros' && isPro);

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <P muted>أهلاً {profile.full_name}</P>
        <H1>{MONTHS[month]}</H1>
        <Badge label={roleLabel(profile)} />
      </View>

      {api.mode === 'demo' ? <Banner tone="good" text="نسخة تجريبية: البيانات محفوظة على هذا الجهاز فقط." /> : null}
      {needsContactProof(profile) ? (
        <Card onPress={() => router.push('/account/contacts')} accessibilityLabel="وثّق بريدك أو جوالك">
          <Banner tone="warn" text={profile.email || profile.phone
            ? 'وثّق بريدك أو جوالك برمز يصل إليه، لتستعيد حسابك إن نسيت كلمة السر. اضغط هنا.'
            : 'أضف بريدك أو جوالك ووثّقه، لتستعيد حسابك إن نسيت كلمة السر. اضغط هنا.'} />
        </Card>
      ) : null}
      {profile.role === 'seller' ? (
        <Card onPress={() => router.push('/shop')} style={{ backgroundColor: colors.green, borderColor: colors.green }}>
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800', ...alignRight }}>متجري</Text>
          <Text style={{ color: '#E8F0EA', ...alignRight }}>{profile.verification_status === 'verified'
            ? 'متجرك يظهر للمزارعين. حدّث أسعارك وما تبيعه.'
            : 'جهّز متجرك وأسعارك الآن، ويظهر للمزارعين بعد التوثيق.'}</Text>
        </Card>
      ) : null}
      {isPro && profile.verification_status !== 'verified' ? (
        <Card onPress={() => router.push('/account')}>
          <Banner tone="warn" text={profile.verification_status === 'rejected' ? 'رُفض طلب التوثيق. راجع حسابك.' : 'حسابك قيد المراجعة. أضف رقم ترخيصك من «حسابي» ليصلك أول طلب.'} />
        </Card>
      ) : null}

      <Columns flex={[1, 1]}>
      <>
      {point && profile.role === 'member' ? (
        <WeatherCard lat={point.lat} lon={point.lon} title="الطقس الآن" limit={3}
          place={land0?.latitude != null ? land0.name : `مركز محافظة ${land0?.governorate ?? profile.governorate}`} advise={advise} />
      ) : null}

      </>
      <>
      {(data?.broadcasts ?? []).filter(audience).slice(0, 3).map((b) => (
        <Card key={b.id} style={{ backgroundColor: '#FBF1DC', borderColor: '#F0DDB2' }}>
          <H2>{b.title}</H2>
          <P>{b.body}</P>
        </Card>
      ))}

      {profile.farms ? (
        <Card onPress={() => router.push(data?.lands[0] ? `/land/${data.lands[0].id}` : '/land/new')}>
          <Row>
            {topCrop?.crop.icon ? <Icon3D name={topCrop.crop.icon} size={48} /> : <Icon3D name="wheat" size={48} />}
            <View style={{ flex: 1, gap: 2 }}>
              <H2>أرضي</H2>
              {topCrop ? <P small>{topCrop.crop.name}: {taskFor(topCrop.crop, month).title}</P> : <P small>أضف أرضك لتصلك التوصيات والتقويم.</P>}
            </View>
          </Row>
        </Card>
      ) : null}

      {profile.raises_livestock ? (
        <Card onPress={() => router.push('/herd')}>
          <Row>
            <Icon3D name="sheep" size={48} />
            <View style={{ flex: 1, gap: 2 }}>
              <H2>قطيعي</H2>
              <P small>{data?.animals.length ?? 0} سجل · {dueVaccines.length ? `${dueVaccines.length} لقاح موعده هذا الشهر` : 'لا لقاحات مستحقة هذا الشهر'}</P>
            </View>
          </Row>
        </Card>
      ) : null}

      {profile.keeps_poultry ? (
        <Card onPress={() => router.push('/poultry')}>
          <Row>
            <Icon3D name="chicken" size={48} />
            <View style={{ flex: 1, gap: 2 }}>
              <H2>مدجنتي</H2>
              <P small>{data?.houses.length ? `${data.houses.length} عنبر · ${birds.toLocaleString('ar')} طير` : 'أضف أول عنبر لتبدأ المتابعة.'}{incubating.length ? ` · ${incubating.length} دفعة في الحاضنة` : ''}</P>
            </View>
          </Row>
        </Card>
      ) : null}

      {profile.role === 'member' && (profile.farms || profile.raises_livestock || profile.keeps_poultry) ? (
        <Card onPress={() => router.push('/diagnose')} style={{ backgroundColor: colors.green, borderColor: colors.green }}>
          <Text style={{ color: '#fff', fontSize: 18, fontWeight: '800', ...alignRight }}>صوّر المشكلة</Text>
          <Text style={{ color: '#E8F0EA', ...alignRight }}>نبتة مريضة أو حيوان أو طير؟ صوّره لتعرف الأسباب المحتملة وما تفعله أولاً.</Text>
        </Card>
      ) : null}

      {profile.role === 'member' && (profile.farms || profile.raises_livestock || profile.keeps_poultry) ? (
        <>
        <Card onPress={() => router.push('/guide')}>
          <Row>
            <Text style={{ fontSize: 34 }}>📘</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <H2>دليل الزراعة والتربية</H2>
              <P small>خضار وفواكه ونخيل وزهور وبن وأعلاف: ماذا يناسب أرضك ومتى تزرعه. وسلالات الحيوانات والإبل وتغذيتها.</P>
            </View>
          </Row>
        </Card>
        <Card onPress={() => router.push('/ask')}>
          <Row>
            <Text style={{ fontSize: 34 }}>🎙️</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <H2>اسأل بيدر</H2>
              <P small>قل سؤالك واسمع الجواب، أو استمع إلى الدروس.</P>
            </View>
          </Row>
        </Card>
        </>
      ) : null}

      {profile.role === 'member' && (profile.farms || profile.raises_livestock || profile.keeps_poultry) ? (
        <Card onPress={() => router.push('/sellers')}>
          <Row>
            <Text style={{ fontSize: 34 }}>🏪</Text>
            <View style={{ flex: 1, gap: 2 }}>
              <H2>البائعون والمختصون قربك</H2>
              <P small>بائعو البذور والأشتال والورود بأسعارهم ومواقعهم، والأطباء البيطريون والمهندسون الزراعيون.</P>
            </View>
          </Row>
        </Card>
      ) : null}

      {profile.role === 'member' ? <RemindersCard profile={profile} /> : null}

      {profile.role === 'member' && (profile.farms || profile.raises_livestock || profile.keeps_poultry) ? <MoneyCard scope="farm" title="حساباتي هذا الموسم" all /> : null}

      {isPro ? (
        <Card onPress={() => router.push('/requests')}>
          <H2>طلبات منطقتك</H2>
          <P>{openForMe ? `${openForMe} طلب مفتوح بانتظار مختص` : 'لا طلبات مفتوحة الآن'}</P>
        </Card>
      ) : null}

      {profile.role === 'admin' ? (
        <Card onPress={() => router.push('/admin')}><H2>لوحة الإدارة</H2><P>التوثيق، المستخدمون، التنبيهات العامة، سجل التدقيق</P></Card>
      ) : null}

      </>
      </Columns>
      {profile.role === 'member' && !data?.broadcasts.length && !profile.farms && !profile.raises_livestock && !profile.keeps_poultry ? <Empty text="لا جديد اليوم." /> : null}
    </Screen>
  );
}
