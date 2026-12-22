import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Check, ChevronRight, Lock, LockOpen, PencilLine, Trash2, UserRoundCheck, UserRoundMinus, UsersRound } from 'lucide-react';
import { commitDraft, useDraftField } from '../backend';
import { useRedBookStore } from '../state';
import { useRedBookView } from '../data/view';
import type { Note, NoteVisibility } from '../types';
import { NoteEditor } from './NoteEditor';
import './noteManagement.css';

const labels = {
  public: '公开可见', mutual: '仅互关好友可见', private: '仅自己可见',
  allow: '只给谁看', exclude: '不给谁看',
};
const icons = { public: LockOpen, mutual: UsersRound, private: Lock, allow: UserRoundCheck, exclude: UserRoundMinus };

export function VisibilityLabel({ mode = 'public' }: { mode?: NoteVisibility }) {
  return <>{labels[mode]}</>;
}

function Audience({ note, mode, close }: { note: Note; mode: 'allow' | 'exclude'; close: () => void }) {
  const { usersById } = useRedBookView();
  const user = useRedBookStore(s => s.user);
  const chats = useRedBookStore(s => s.chats);
  const ids = new Set([...(user.followingIds ?? []), ...(user.followerIds ?? []),
    ...chats.map(c => c.userId), ...(note.audienceIds ?? [])]);
  const scope = ['notes', note.id, mode];
  const [selected, setSelected] = useDraftField<string[]>(scope, 'audienceIds',
    note.visibility === mode ? note.audienceIds ?? [] : []);
  const save = () => {
    if (!selected.length) return;
    commitDraft(scope, () => useRedBookStore.getState().updateOwnNote(note.id, {
      visibility: mode, audienceIds: [...selected].sort(),
    }));
    close();
  };
  return <>
    <h3>{labels[mode]}</h3>
    <div className="rb-group" style={{ maxHeight: '46vh', overflowY: 'auto' }} data-scroll-container="audience" data-scroll-direction="vertical">
      {[...ids].filter(id => id !== user.id).map(id => {
        const chat = chats.find(c => c.userId === id);
        const contact = usersById[id] ?? chat;
        const name = usersById[id]?.name ?? chat?.username ?? id;
        return <button key={id} role="checkbox" aria-checked={selected.includes(id)}
          onClick={() => setSelected(prev => prev.includes(id) ? prev.filter(k => k !== id) : [...prev, id])}>
          {contact?.avatar && <img src={contact.avatar} alt="" className="w-8 h-8 rounded-full object-cover" />}
          <span className="truncate">{name}</span>
          {selected.includes(id) && <Check className="rb-check" size={18} />}
        </button>;
      })}
      {!ids.size && <p className="p-4 text-center text-sm">暂无可选好友</p>}
    </div>
    <button className="rb-primary" disabled={!selected.length} onClick={save}>确定{selected.length ? ' (' + selected.length + ')' : ''}</button>
  </>;
}

export function NoteManagement({ note, modal }: { note?: Note; modal: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const open = (name: string) => navigate('?modal=' + name, { replace: true });
  const close = () => navigate(-1);
  if (modal === 'rewrite') return <NoteEditor source={location.state?.source} />;
  if (!note) return null;
  if (modal === 'edit') return <NoteEditor note={note} />;
  const cancel = () => modal === 'allow' || modal === 'exclude' ? open('permissions') : close();
  const change = (visibility: NoteVisibility) => {
    if (visibility === 'allow' || visibility === 'exclude') return open(visibility);
    if ((note.visibility ?? 'public') !== visibility) useRedBookStore.getState().updateOwnNote(note.id, { visibility });
    close();
  };
  const remove = (rewrite: boolean) => {
    const store = useRedBookStore.getState();
    if (store.notes[note.id]?.authorId !== store.user.id) return;
    store.deleteOwnNote(note.id);
    if (rewrite) {
      const { title, content, images, tags, visibility, audienceIds, category } = note;
      navigate('?modal=rewrite', { replace: true, state: {
        source: { title, content, images, tags, visibility, audienceIds, category },
      } });
    } else navigate(-2);
  };
  const row = (mode: NoteVisibility) => {
    const Icon = icons[mode];
    const active = (note.visibility ?? 'public') === mode;
    return <button key={mode} onClick={() => change(mode)} aria-pressed={active}>
      <Icon size={17} />{labels[mode]}
      {active && <Check size={17} className="rb-check" />}
      {(mode === 'allow' || mode === 'exclude') && <ChevronRight size={17} className="ml-auto opacity-50" />}
    </button>;
  };
  return <div className="rb-management rb-shade" onClick={cancel}>
    <section role="dialog" aria-label={modal === 'delete' ? '删除笔记' : modal === 'settings' ? '设置' : '权限设置'}
      className={'rb-sheet' + (modal === 'delete' ? ' rb-delete' : '')} onClick={e => e.stopPropagation()}>
      {modal !== 'delete' && <button className="rb-handle" aria-label="关闭" onClick={cancel} />}
      {modal === 'settings' && <>
        <h3>设置</h3>
        <div className="rb-group">
          <button onClick={() => open('edit')}><PencilLine size={18} />编辑</button>
          <button onClick={() => open('permissions')}><Lock size={18} />权限设置<ChevronRight size={17} className="ml-auto opacity-50" /></button>
          <button onClick={() => open('delete')}><Trash2 size={18} />删除</button>
        </div>
      </>}
      {modal === 'permissions' && <>
        <div className="rb-group">{row('public')}{row('mutual')}{row('private')}</div>
        <div className="rb-group">{row('allow')}{row('exclude')}</div>
      </>}
      {(modal === 'allow' || modal === 'exclude') && <Audience key={modal} mode={modal} note={note} close={close} />}
      {modal === 'delete' && <>
        <button onClick={() => remove(true)}>删除并重新编辑</button>
        <button onClick={() => change('private')}>仅自己可见<small>保留作品且仅自己可见</small></button>
        <button onClick={() => remove(false)}>删除笔记<small>将永久删除无法找回</small></button>
      </>}
      {modal !== 'permissions' && <button className="rb-cancel" onClick={cancel}>取消</button>}
    </section>
  </div>;
}
