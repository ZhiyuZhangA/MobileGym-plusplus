import React from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { screenshots, type Screenshot } from '../backendSystem';
import { usePageState } from '../hooks/usePageState';

export function ChatPhotos({ send }: { send: (shot: Screenshot) => void }) {
  const [open, setOpen] = usePageState('photoPicker', false);
  const [selected, setSelected] = usePageState('selectedPhoto', '');
  const [, setSource] = usePageState('imageSource', '');
  const photos = screenshots();
  const chosen = photos.find(p => p.id === selected);
  const close = () => { setOpen(false); setSelected(''); setSource(''); };
  return <>
    <button data-keep-keyboard onPointerDown={event => event.preventDefault()}
      aria-label="发送图片" className="shrink-0 text-gray-600" onClick={() => {
      (document.activeElement as HTMLElement)?.blur();
      setOpen(true);
    }}><ImageIcon size={22} /></button>
    {open && <div className="fixed inset-0 z-[200] flex items-end bg-black/40" onClick={close}>
      <div role="dialog" aria-label="最近截屏" className="w-full rounded-t-2xl bg-white p-4 pb-8 text-gray-900" onClick={e => e.stopPropagation()}>
        <div className="mb-4 flex items-center justify-between">
          <button onClick={close}>取消</button><b>最近截屏</b>
          <button className="rounded-lg bg-[#1677ff] px-4 py-2 text-white disabled:opacity-40"
            disabled={!chosen} onClick={() => { if (chosen) { send(chosen); close(); } }}>发送图片</button>
        </div>
        <div className="grid max-h-[52vh] grid-cols-3 gap-2 overflow-y-auto">
          {photos.map((shot, index) => <button key={shot.id} aria-label={'截屏 ' + (index + 1)}
            aria-pressed={selected === shot.id} onClick={() => { setSelected(shot.id); setSource(shot.source); }}
            className={'overflow-hidden rounded-lg border-2 ' + (selected === shot.id ? 'border-blue-500' : 'border-transparent')}>
            <img className="w-full" src={shot.image} alt="截屏" />
          </button>)}
        </div>
        {!photos.length && <div className="py-10 text-center text-gray-500">暂无截屏，从屏幕右上方向下滑可截屏</div>}
      </div>
    </div>}
  </>;
}

export function ChatPhoto({ id }: { id?: string }) {
  const [open, setOpen] = React.useState(false);
  const photo = screenshots().find(p => p.id === id);
  if (!photo) return <span>[图片]</span>;
  return <button onClick={() => setOpen(!open)} className={open ? 'fixed inset-0 z-[210] flex items-center justify-center bg-black' : 'block w-32'}>
    <img alt="聊天图片" className="max-h-full max-w-full rounded-lg object-contain" src={photo.image} />
  </button>;
}
