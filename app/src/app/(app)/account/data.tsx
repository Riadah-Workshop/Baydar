import React from 'react';
import { DataExportCard } from '../../../components/DataExportCard';
import { SettingsScreen } from '../../../components/settings';

export default function MyData() {
  return (
    <SettingsScreen title="تنزيل نسخة من بياناتي" intro="ملف واحد فيه كل ما سجّلته: الأراضي والقطيع والمدجنة والحسابات والطلبات.">
      <DataExportCard />
    </SettingsScreen>
  );
}
