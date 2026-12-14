import React from 'react';
import { Text, View, type TextStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { CURRENCY_SHORT } from '../lib/money';
import type { Currency } from '../lib/api/types';

/*
 * The official new signs of the Saudi riyal (2025, Unicode U+20C1) and the UAE dirham (2025).
 * Outlines from the open fonts "saudi_riyal" by Emran Alhaddad (SIL OFL 1.1) and "dirham-symbol" (ISC).
 * Other currencies use their usual Arabic abbreviation.
 */
const SIGNS: Partial<Record<Currency, { d: string; w: number; h: number }>> = {
  SAR: { w: 1124, h: 1256, d: 'M661 1256 1086 1166Q1117 1097 1124 1022L700 1113Q668 1183 661 1256ZM1086 895Q1117 828 1124 752L793 822V687L1086 625Q1116 558 1124 482L793 552V66Q718 108 661 177V580L529 608V0Q452 42 397 111V636L101 699Q69 771 62 843L397 771V942L38 1018Q8 1085 0 1161L375 1082Q422 1071 449 1032L518 930Q529 914 529 893V743L661 715V986Z' },
  AED: { w: 1509, h: 1459, d: 'M132 2Q136 5 140 11Q175 57 189 154Q197 193 197 365V511H134Q75 511 59 509Q30 502 9 478L2 471Q0 481 0 500Q1 530 5 548Q14 586 32 610Q57 642 91 653Q98 656 148 656H197V730V802H126H57L45 797Q29 789 11 771L0 761V793Q1 823 5 841Q26 925 92 946Q104 949 149 949H197V1100Q197 1257 196 1269Q195 1275 189 1312Q175 1409 137 1452L132 1459H388Q651 1459 671 1458Q746 1454 781 1446Q790 1443 799 1442Q820 1439 861 1427Q928 1407 976 1382Q1006 1368 1030 1353L1042 1345Q1051 1340 1072 1322Q1080 1317 1087 1310Q1097 1303 1126 1276Q1181 1218 1220 1148Q1224 1141 1230 1129Q1249 1094 1258 1065L1260 1059Q1263 1054 1275 1012Q1288 967 1289 956Q1290 949 1295 949Q1298 948 1374 949Q1438 949 1446 950Q1458 950 1472 958Q1485 966 1497 976L1508 987Q1509 977 1509 958Q1508 925 1506 916Q1501 896 1495 882Q1472 827 1424 809L1412 803L1361 802H1310L1312 781V678L1310 658L1378 656Q1445 656 1452 660Q1476 665 1500 689L1509 697V673Q1509 636 1503 612Q1487 553 1440 524Q1424 515 1414 514Q1404 513 1352 511L1290 509L1289 505Q1289 504 1284 481Q1230 274 1086 151Q1055 126 1027 108L1016 101Q989 85 964 72Q960 70 955 67.5Q950 65 949 65Q853 20 738 7Q728 7 720 5Q712 4 705 4Q674 0 390 0ZM633 74Q702 78 751 91Q917 136 999 288Q1019 323 1030 358Q1052 422 1061 471Q1061 473 1063 487L1066 499L1067 511H730H394L393 295Q393 78 394 76V72H502Q601 72 633 74ZM1084 661Q1086 671 1086 731Q1086 792 1084 798V802H741H397V730L398 658Q512 656 741 656H1084ZM1066 951Q1068 955 1056 1007Q1043 1064 1024 1112Q1012 1143 1001 1163Q998 1166 990 1182Q949 1252 879 1304Q844 1329 821 1338L817 1339Q806 1345 785 1353Q732 1375 656 1382Q628 1386 510 1386H394V1168V951L727 949L1063 948Q1066 948 1066 951Z' },
};

export const hasSign = (c: Currency) => !!SIGNS[c];

/** The currency mark at the size of the text around it. */
export function CurrencySign({ currency, size = 16, color = '#1C2B22', style }: { currency: Currency; size?: number; color?: string; style?: TextStyle }) {
  const s = SIGNS[currency];
  // Arabic abbreviations are wider than a sign, so they are set a little smaller.
  if (!s) return <Text style={[{ fontWeight: '700' }, style, { fontSize: Math.round(size * 0.78), color }]}>{CURRENCY_SHORT[currency]}</Text>;
  const h = size * 0.82;
  return (
    <Svg width={(h * s.w) / s.h} height={h} viewBox={`0 0 ${s.w} ${s.h}`} accessibilityLabel={currency === 'SAR' ? 'ريال سعودي' : 'درهم إماراتي'}>
      <Path d={s.d} fill={color} />
    </Svg>
  );
}

/** An amount with its currency mark beside it (the official sign where there is one). */
export function Amount({ value, currency, size = 16, color = '#1C2B22', weight = '700', sign }: {
  value: number; currency: Currency; size?: number; color?: string; weight?: TextStyle['fontWeight']; sign?: '+' | '−';
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: size * 0.25 }} accessibilityLabel={`${sign ?? ''}${value} ${currency}`}>
      <Text style={{ fontSize: size, color, fontWeight: weight }}>{sign ?? ''}{value.toLocaleString('ar', { maximumFractionDigits: 2 })}</Text>
      <CurrencySign currency={currency} size={size} color={color} style={{ fontWeight: weight }} />
    </View>
  );
}
