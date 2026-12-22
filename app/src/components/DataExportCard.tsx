// "Download my data": a copy of everything the account holds, as a JSON file (right of access / portability).
// Web: the browser saves the file. Phone: the share sheet (save to Files or Drive, or send it).
import React, { useState } from 'react';
import { Platform, Share } from 'react-native';
import { api } from '../lib/api';
import { errorText } from '../lib/useLoad';
import { Banner, Button, Card, Explain, H2, P } from './ui';

/** File name for an export made on `date`, e.g. baydar-data-2026-12-14.json. */
export const exportFileName = (date: Date) => `baydar-data-${date.toISOString().slice(0, 10)}.json`;

export function DataExportCard() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);

  const download = async () => {
    setBusy(true); setMsg(null);
    try {
      const json = JSON.stringify(await api.exportMyData(), null, 2);
      const name = exportFileName(new Date());
      if (Platform.OS === 'web') {
        const doc = (globalThis as { document?: Document }).document;
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const a = doc?.createElement('a');
        if (a && doc) { a.href = url; a.download = name; doc.body.appendChild(a); a.click(); a.remove(); }
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        setMsg({ t: `حُفظ الملف ${name} في مجلد التنزيلات.`, ok: true });
      } else {
        await Share.share({ title: name, message: json });
      }
    } catch (e) {
      setMsg({ t: errorText(e), ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <H2>نسخة من بياناتي</H2>
      <Explain title="ماذا في الملف؟"><P small>ملف واحد فيه كل ما في حسابك: معلوماتك، وأراضيك، وقطيعك، ومداجنك، وحساباتك، والتشخيصات، والأسئلة، والطلبات ورسائلها. روابط الصور فيه تعمل 7 أيام.</P></Explain>
      {msg ? <Banner tone={msg.ok ? 'good' : 'bad'} text={msg.t} /> : null}
      <Button title="نزّل نسخة من بياناتي" variant="secondary" onPress={download} loading={busy} />
    </Card>
  );
}
