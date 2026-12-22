import React, { useState } from 'react';
import { Download, Link2 } from 'lucide-react';
import { saveImageToAlbum } from '@/os/albumBridge';
import { saveScreenshot } from '@/os/backendSystem';
import { ClipboardService } from '@/os/ClipboardService';
import { usePageState } from '@/os/hooks/usePageState';
import { sharePlainText } from '@/os/shareBridge';
import { now } from '@/os/TimeService';
import { useAlipayStore } from '../../Alipay/state';
import { useShareContacts } from '../hooks/useShareContacts';
import { useTaobaoStore } from '../state';
import { maskPhone } from '../utils/format';
import { shareText } from '../utils/share';
import { BottomSheet, Img } from './ui';

type Entry = { title: string; image: string; link: string; itemId?: string };
type Props = { entries: Entry[]; close: () => void; toast: (message: string) => void };
type Person = { id: string; name: string; color?: string; avatar?: string };

async function savePicture(entry: Entry) {
  const response = await fetch(entry.image);
  const blob = await response.blob();
  if (!response.ok || !blob.type.startsWith('image/')) throw new Error('Missing picture');
  const image = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
  const id = crypto.randomUUID();
  const ext = blob.type.split('/')[1].split('+')[0];
  const saved = await saveImageToAlbum(blob, { mimeType: blob.type, fileName: 'taobao_' + id + '.' + ext });
  if (!saved) throw new Error('Cannot save picture');
  // Chat pickers and backend snapshots use the phone's recent images.
  saveScreenshot({ id, timestamp: now(), source: entry.link, image });
}

export function SharePanel({ entries, close, toast }: Props) {
  const contacts = useShareContacts();
  const alipay = useAlipayStore(s => s.contacts);
  const [channel, setChannel] = usePageState<'taobao' | 'alipay'>('shareChannel', 'taobao');
  const [recipient, select] = usePageState('shareRecipient', '');
  const [saving, setSaving] = useState(false);
  const people: Person[] = channel === 'alipay'
    ? alipay.map(c => ({ id: String(c.id), name: c.name, avatar: c.avatar || undefined, color: '#1677ff' }))
    : contacts.map(c => ({ ...c, id: c.phone }));
  const person = people.find(p => p.id === recipient);
  const first = entries[0];
  const cards = entries.map(e => ({ itemId: e.itemId, content: shareText(e.link, e.title) }));
  const text = cards.map(card => card.content).join('\n');
  const finish = (message: string) => { close(); toast(message); };
  const send = () => {
    if (!person || !first) return;
    if (channel === 'alipay') {
      useAlipayStore.getState().sendChatMessage('conv_p_' + person.id, text);
    } else {
      useTaobaoStore.getState().shareToContact(person.id, person.name, cards);
    }
    finish('已发送给' + person.name);
  };
  const save = async () => {
    if (saving) return;
    setSaving(true);
    let count = 0;
    try {
      for (const entry of entries) { await savePicture(entry); count++; }
      finish('图片已保存到相册');
    } catch {
      toast(count ? '已保存' + count + '张，其余图片保存失败' : '图片保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };
  const wechat = () => {
    const opened = sharePlainText(text, {
      targetAppId: 'wechat',
      onResult: result => { if (result.resultCode === 'OK') finish('分享成功'); },
    });
    if (!opened) toast('暂时无法打开微信');
  };
  const actions = [
    { label: '复制链接', color: '#ff6700', icon: <Link2 size={26} strokeWidth={2.5} className="-rotate-45" />,
      run: () => { ClipboardService.copyText(text, 'taobao'); finish('链接已复制到剪贴板'); } },
    { label: '微信', color: '#09be60', icon: <svg width="32" height="32" viewBox="0 0 32 32" fill="currentColor" aria-hidden>
      <path d="M12 5C6 5 2 9 2 14c0 3 2 5 4 7l-1 4 4-2 3 .5C9 17 14 11 22 12c-1-4-5-7-10-7Z" />
      <path d="M21 13c-5 0-9 3-9 7s4 7 9 7l3-.5 4 2-1-3c2-1 3-3 3-5.5 0-4-4-7-9-7Z" />
      <g fill="#09be60">{[[9,12],[16,12],[18,19],[24,19]].map(([x,y]) => <circle key={x} cx={x} cy={y} r="1.2" />)}</g>
    </svg>, run: wechat },
    { label: '保存图片', color: '#ff4969', icon: <Download size={24} />, run: save },
    { label: '支付宝', color: '#1677ff', icon: <span className="text-[26px] font-bold">支</span>, run: () => setChannel('alipay') },
  ];
  const cancel = () => {
    if (person) select('');
    else if (channel === 'alipay') setChannel('taobao');
    else close();
  };

  return <BottomSheet onClose={() => { if (!saving) cancel(); }}
    title={person ? '确认分享' : channel === 'alipay' ? '分享给支付宝好友' : '分享到'}>
    <div className="px-4 pb-1" role="dialog" aria-label="分享">
      {!first ? <p className="py-6 text-center">暂无可分享的商品</p> : person ? <>
        <div className="py-3 text-[15px]">发送给 <b>{person.name}</b>
          {channel === 'taobao' && <span className="ml-2 text-app-text-muted">{maskPhone(person.id)}</span>}
        </div>
        <div className="max-h-56 overflow-y-auto rounded-xl bg-app-bg p-3">
          {entries.map((entry, i) => <div className="flex items-center gap-3 py-1" key={i}>
            <Img src={entry.image} className="h-12 w-12 rounded-lg object-cover" />
            <div className="line-clamp-2 text-[13px]">{entry.title}</div>
          </div>)}
        </div>
      </> : <>
        {channel === 'taobao' && <>
          <div className="grid grid-cols-4 border-b border-app-border pb-5 pt-2">
            {actions.map(action => <button key={action.label} aria-label={action.label} disabled={saving} onClick={action.run}
              className="flex flex-col items-center gap-2 text-[12px] disabled:opacity-60">
              <span aria-hidden className="flex h-12 w-12 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: action.color }}>{action.icon}</span>
              <span>{action.label}</span>
            </button>)}
          </div>
          <div className="mb-3 mt-4 text-[14px] font-semibold">分享给好友</div>
        </>}
        <div key={channel} data-scroll-container="share-contacts" data-scroll-direction={channel === 'alipay' ? 'vertical' : 'horizontal'}
          className={channel === 'alipay' ? 'grid grid-cols-4 gap-y-4 max-h-80 overflow-y-auto py-3' : 'flex overflow-x-auto pb-2'}>
          {people.map(p => <button key={p.id} aria-label={p.name} disabled={saving} onClick={() => select(p.id)}
            className="flex w-[70px] shrink-0 flex-col items-center gap-2 text-[12px]">
            <span aria-hidden className="relative flex h-11 w-11 items-center justify-center overflow-hidden rounded-full text-[17px] text-white"
              style={{ backgroundColor: p.color || '#6886ba' }}>
              {p.name.slice(0, 1)}
              {p.avatar && <img src={p.avatar} alt="" className="absolute inset-0 h-full w-full object-cover"
                onError={e => { e.currentTarget.hidden = true; }} />}
            </span>
            <span className="w-full truncate">{p.name}</span>
          </button>)}
        </div>
        {!people.length && <div className="pb-4 text-center text-sm text-app-text-muted">暂无可分享的联系人</div>}
      </>}
      <div className="mt-3 flex gap-3 text-[15px]">
        <button className="h-11 flex-1 rounded-full bg-app-bg" disabled={saving} onClick={cancel}>{saving ? '保存中…' : '取消'}</button>
        {person && first && <button className="h-11 flex-1 rounded-full bg-[#ff5000] text-white" onClick={send}>发送</button>}
      </div>
    </div>
  </BottomSheet>;
}
