import React, { useEffect, useState } from 'react';
import { Check, ChevronLeft, Search, X } from 'lucide-react';
import { ClipboardService } from '@/os/ClipboardService';
import { usePageState } from '@/os/hooks/usePageState';
import { commitDraft, useDraftField } from '../backend';
import { useRedBookView } from '../data/view';
import { useRedBookGestures } from '../hooks/useRedBookGestures';
import { useRedBookStrings } from '../hooks/useRedBookStrings';
import { IcLink, IcImage, IcMessage, IcMessageCircle, IcTabHome, IcStar, IcContacts, IcDownload, IcFrown } from '../res/icons';
import { useRedBookStore } from '../state';
import type { Note } from '../types';
import { makePoster, noteLink, savePoster } from '../utils/share';

type Props = { note: Note; author: string; onDone: (status: string) => void };
type Contact = { id: string; name: string; avatar?: string };

export function ShareModal({ note, author, onDone }: Props) {
  const s = useRedBookStrings();
  const { bindBack } = useRedBookGestures();
  const [panel, setPanel] = usePageState<'main' | 'friends' | 'poster'>('sharePanel', 'main');
  const { usersById } = useRedBookView();
  const user = useRedBookStore(state => state.user);
  const users = useRedBookStore(state => state.users);
  const chats = useRedBookStore(state => state.chats);
  const send = useRedBookStore(state => state.sendMessage);
  const scope = ['notes', note.id, 'share'];
  const [query, search] = useDraftField(scope, 'shareQuery', '');
  const [recipient, select] = useDraftField(scope, 'shareRecipient', '');
  const contacts = new Map<string, Contact>();
  for (const chat of chats) {
    contacts.set(chat.userId, { id: chat.userId, name: chat.username, avatar: chat.avatar });
  }
  for (const id of [...(user.followingIds ?? []), ...(user.followerIds ?? [])]) {
    if (usersById[id]) contacts.set(id, usersById[id]);
  }
  for (const person of Object.values(users)) {
    if (person && !contacts.has(person.id)) contacts.set(person.id, person);
  }
  contacts.delete(user.id);
  const people = [...contacts.values()];
  const target = contacts.get(recipient);
  const keyword = query.trim().toLowerCase();
  const matches = people.filter(person => [person.name, person.id].some(t => t.toLowerCase().includes(keyword)));

  function copy() {
    ClipboardService.copyText(noteLink(note), 'redbook');
    onDone('链接已复制');
  }

  function share() {
    if (!target) return;
    const title = note.title || note.content.slice(0, 60);
    commitDraft(scope, () => send(target.id, '[笔记] ' + title, note.id));
    onDone('已发送给' + target.name);
  }

  return (
    <div className="absolute inset-0 z-[100] flex flex-col justify-end pt-10">
      <div className="absolute inset-0 bg-black/40" {...bindBack()} />
      <div role="dialog" aria-label="分享笔记" className="relative min-h-0 bg-[#f8f8f8] rounded-t-2xl overflow-hidden flex flex-col px-4 pb-6 text-[#333]">
        <div className="h-14 shrink-0 flex items-center justify-center relative font-semibold">
          {panel !== 'main' && <button aria-label="返回分享面板" className="absolute left-0 p-2"
            onClick={() => { select(''); search(''); setPanel('main'); }}><ChevronLeft size={22} /></button>}
          {panel === 'friends' ? s.direct_message : panel === 'poster' ? s.generate_share_image : s.share_to}
          <button aria-label="关闭分享" className="absolute right-0 p-2" {...bindBack()}><X size={20} /></button>
        </div>

        {panel === 'main' && <>
          {people.length > 0 && <div className="grid grid-cols-5 gap-1 pb-4 border-b border-black/5">
            {people.slice(0, 5).map(person => <button key={person.id} className="min-w-0"
              onClick={() => { select(person.id); setPanel('friends'); }}>
              <Avatar person={person} />
              <span className="block truncate mt-2 text-xs">{person.name}</span>
            </button>)}
          </div>}
          <div className="grid grid-cols-5 gap-y-5 py-5">
            <ShareItem icon={<IcMessage size={25} fill="white" />} label={s.direct_message} color="#ff2442"
              onClick={() => setPanel('friends')} />
            <ShareItem icon={<IcMessageCircle size={26} fill="white" />} label={s.wechat} color="#07c160" />
            <ShareItem icon={<IcTabHome size={26} />} label={s.moments} color="#6ccc43" />
            <ShareItem icon={<b>QQ</b>} label={s.sharemodal_qq} color="#12b7f5" />
            <ShareItem icon={<IcStar size={25} fill="white" />} label={s.qq_zone} color="#fcc600" />
            <ShareItem icon={<IcLink size={25} />} label={s.copy_link} onClick={copy} />
            <ShareItem icon={<IcImage size={25} />} label={s.generate_share_image} onClick={() => setPanel('poster')} />
            <ShareItem icon={<IcContacts size={25} />} label={s.share_to_group} />
            <ShareItem icon={<IcDownload size={25} />} label={s.save_image} />
            <ShareItem icon={<IcFrown size={25} />} label={s.not_interested} />
          </div>
        </>}

        {panel === 'friends' && <>
          <label className="flex items-center bg-white rounded-full px-4 h-10 gap-2 shrink-0">
            <Search size={17} color="#999" />
            <input aria-label="搜索好友" placeholder="搜索好友" value={query} onChange={e => { search(e.target.value); select(''); }}
              className="flex-1 min-w-0 bg-transparent outline-none text-sm" />
          </label>
          <div className="overflow-y-auto my-3" style={{ height: '34vh' }} data-scroll-container="shareFriends" data-scroll-direction="vertical">
            {matches.map(person => <button className="flex items-center gap-3 py-2 px-2 w-full" key={person.id}
              aria-pressed={recipient === person.id} data-keep-keyboard onPointerDown={e => e.preventDefault()}
              onClick={() => {
                select(recipient === person.id ? '' : person.id);
                if (document.activeElement instanceof HTMLInputElement) document.activeElement.blur();
              }}>
              <Avatar person={person} />
              <span className="truncate flex-1 text-left text-sm">{person.name}</span>
              <span className={recipient === person.id ? 'rounded-full bg-[#ff2442] p-1 text-white' : 'w-6 h-6 rounded-full border border-gray-300'}>
                {recipient === person.id && <Check size={16} />}
              </span>
            </button>)}
            {!matches.length && <p className="text-sm text-gray-500 text-center py-8">{keyword ? '未找到好友' : '暂无好友'}</p>}
          </div>
          <button disabled={!target} onClick={share} data-action="redbook.share.send"
            className="shrink-0 rounded-full bg-[#ff2442] text-white py-3 disabled:opacity-40 font-medium">{s.detailpage_send}</button>
        </>}

        {panel === 'poster' && <Poster note={note} author={author} onDone={onDone} />}
      </div>
    </div>
  );
}

function Avatar({ person }: { person: Contact }) {
  return <span className="relative grid place-items-center rounded-full overflow-hidden shrink-0 w-12 h-12 mx-auto bg-rose-100 text-rose-700">
    {person.avatar ? <img src={person.avatar} alt={person.name.slice(0, 1)} aria-hidden="true"
      className="absolute inset-0 w-full h-full object-cover" /> : person.name.slice(0, 1)}
  </span>;
}

function Poster({ note, author, onDone }: Props) {
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    makePoster(note, author).then(url => {
      if (active) setImage(url);
    }).catch(() => { if (active) setError('生成失败，请返回重试'); });
    return () => { active = false; };
  }, [note, author]);

  async function save() {
    if (saving || !image) return;
    setSaving(true);
    try {
      await savePoster(image, noteLink(note));
      onDone('分享图已保存到相册');
    } catch {
      setSaving(false);
      setError('保存失败，请重试');
    }
  }

  return <>
    {image ? <img src={image} alt="笔记分享图" className="mx-auto min-h-0 rounded-xl shadow-md object-contain" style={{ maxHeight: '56vh' }} />
      : !error && <p className="py-12 text-center">正在生成分享图…</p>}
    {error && <p role="alert" className="mt-3 text-center text-sm text-red-500">{error}</p>}
    <button disabled={!image || saving} onClick={save} data-action="redbook.share.save"
      className="shrink-0 rounded-full bg-[#ff2442] text-white mt-5 py-3 disabled:opacity-40 font-medium">
      {saving ? '保存中…' : '保存到相册'}
    </button>
  </>;
}

function ShareItem({ icon, label, color, onClick }: {
  icon: React.ReactNode; label: string; color?: string; onClick?: () => void;
}) {
  return <button disabled={!onClick} onClick={onClick} className="flex flex-col items-center gap-2 disabled:opacity-40">
    <span className="w-12 h-12 rounded-full flex items-center justify-center"
      style={{ background: color || 'white', color: color ? 'white' : '#444' }}>{icon}</span>
    <span className="text-[11px]">{label}</span>
  </button>;
}
