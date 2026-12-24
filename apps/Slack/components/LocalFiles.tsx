import React, { useRef, useState } from 'react';
import * as fs from '@/os/FileSystemService';
import type { FSNode } from '@/os/types';
import { usePageState } from '@/os/hooks/usePageState';
import { makeTextPosterDataUrl, pickImages } from '../utils/osCaps';
import { useSlackStore } from '../state';
import type { Attachment } from '../types';
import { IcClose, IcFile, IcImage } from '../res/icons';

async function capture(node: FSNode): Promise<Attachment> {
  const ext = node.name.includes('.') ? node.name.split('.').pop()!.toUpperCase() : 'FILE';
  const file: Attachment = { kind: 'file', name: node.name, ext, size: fs.formatFileSize(node.size),
    bytes: node.size, path: node.path, mimeType: node.mimeType };
  if (node.storage === 'preset') return { ...file, asset: node.asset ?? node.path };
  if (node.content != null) return { ...file, content: node.content };
  const blob = await fs.readFile(node.path);
  if (!blob) throw new Error('文件已不存在');
  return { ...file, content: await fs.encodeFile(blob) };
}

export function FileBadge({ file }: { file: Attachment }) {
  return <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#E8F2FB] text-[11px] font-bold text-[#1264A3]">
    {file.ext?.slice(0, 5) || <IcFile size={20} />}
  </span>;
}

export function LocalFiles({ onPick, close }: { onPick: (file: Attachment) => void; close: () => void }) {
  const [folder, setFolder] = usePageState('fileFolder', '');
  const [query, setQuery] = usePageState('fileQuery', '');
  const [error, setError] = useState('');
  const busy = useRef(false);
  const show = (n: FSNode) => !n.name.startsWith('.');
  const files = folder
    ? fs.listDirectory(folder).filter(show)
    : fs.searchFiles('').filter(n => n.type === 'file' && show(n)).sort((a,b) => b.modifiedAt - a.modifiedAt);
  const items = files.filter(n => n.name.toLowerCase().includes(query.trim().toLowerCase()));
  const open = (path: string) => { setFolder(path); setQuery(''); setError(''); };
  const pick = async (n: FSNode) => {
    if (n.type === 'directory') return open(n.path);
    if (busy.current) return;
    busy.current = true;
    try { onPick(await capture(n)); close(); }
    catch { setError('文件无法读取，请重新选择'); }
    finally { busy.current = false; }
  };
  const album = async () => {
    const result = await pickImages({ multiple: false, maxSelect: 1 });
    const photo = result.selected?.[0];
    if (!photo || result.cancelled) return;
    onPick({ kind: 'image', name: photo.name, uri: photo.path || photo.uri });
    close();
  };
  return <div className="absolute inset-0 z-50 flex flex-col justify-end bg-black/40" onClick={close}>
    <div role="dialog" aria-label="选择文件" data-keep-keyboard="true"
      onPointerDown={event => { if ((event.target as HTMLElement).closest('button')) event.preventDefault(); }} className="flex h-[88%] flex-col rounded-t-3xl bg-white px-4 pt-3 pb-2 text-[#1D1C1D]"
      onClick={e => e.stopPropagation()}>
      <div className="mb-2 flex items-center justify-between">
        <button aria-label="关闭文件选择" onClick={close} className="p-2"><IcClose size={19} /></button>
        <strong className="text-[17px]">选择文件</strong>
        <button onClick={album} className="flex items-center gap-1 text-[14px] text-[#1264A3]"><IcImage size={16} />相册</button>
      </div>
      <input data-action="fileQuery" className="mb-2 rounded-lg bg-[#F3F3F3] px-3 py-2 text-[15px] outline-none"
        placeholder={folder ? '搜索当前文件夹' : '搜索手机文件'} value={query} onChange={e => setQuery(e.target.value)} />
      <div className="flex gap-5 border-b border-[#E8E8E8] text-[14px] font-semibold">
        {['', '/sdcard'].map(path => <button key={path} onClick={() => open(path)}
          className={'py-2 ' + (!!folder === !!path ? 'border-b-2 border-[#007A5A] text-[#007A5A]' : 'text-[#616061]')}>
          {path ? '内部存储' : '最近文件'}
        </button>)}
      </div>
      {folder && folder !== '/sdcard' && <button onClick={() => open(folder.slice(0, folder.lastIndexOf('/')))}
        className="truncate py-2 text-left text-[13px] text-[#1264A3]">‹ 上一级　{folder.slice(8)}</button>}
      {error && <p role="alert">{error}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto" data-scroll-container="slackFiles">
        {items.map(n => <button key={n.id} onClick={() => void pick(n)}
          className="flex w-full items-center gap-3 border-b border-[#EEEEEE] py-3 text-left">
          {n.type === 'file' ? <FileBadge file={{kind:'file', ext:n.name.split('.').pop()?.toUpperCase()}} /> :
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#FFF5DE] text-xl">📁</span>}
          <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{n.name}</span>
            <span className="block truncate text-[12px] text-[#616061]">{n.type === 'directory' ? '文件夹' :
              fs.formatFileSize(n.size) + ' · ' + n.path.slice(0, n.path.lastIndexOf('/'))}</span></span>
          {n.type === 'directory' && <span>›</span>}
        </button>)}
        {!items.length && <p className="pt-8 text-center text-sm text-[#616061]">没有找到文件</p>}
      </div>
    </div>
  </div>;
}

// Older snapshots of the course channel only had metadata for this attachment.
export function resolveFile(file: Attachment, messageId: string): Attachment {
  if (messageId === 'm_edu_4' && file.name === 'course-structure-v2.png' && !file.uri) {
    const uri = makeTextPosterDataUrl([
      '第一节　设计交互练习', '任务目标  →  选择题  →  错误提示', '',
      '第二节　动手做一遍', '准备 5 分钟  →  试做 6 分钟  →  复盘 4 分钟',
    ], { title: '第三章　课程结构  /  v2', width: 720, height: 480 });
    return { ...file, uri };
  }
  if (messageId === 'm_edu_5' && file.name === '第三章讲义 v2.pdf' && !file.asset && file.content == null) {
    return { ...file, asset: 'slack:chapter-3', mimeType: 'application/pdf' };
  }
  return file;
}

export async function readAttachment(file: Attachment): Promise<Blob> {
  if (file.content != null) return fs.decodeFile(file.content, file.mimeType);
  let url: string;
  if (file.asset === 'slack:chapter-3') {
    url = (await import('../assets/chapter-3.pdf?url')).default;
  } else {
    if (!file.asset?.startsWith('/sdcard/') || file.asset.split('/').some(part => part === '..' || part === '.')) {
      throw new Error('无可用的附件内容');
    }
    url = import.meta.env.BASE_URL + file.asset.slice(1).split('/').map(encodeURIComponent).join('/');
  }
  const response = await fetch(url);
  if (!response.ok || response.headers.get('content-type')?.startsWith('text/html')) throw new Error('读取失败');
  return response.blob();
}

export async function saveFile(file: Attachment) {
  const toast = useSlackStore.getState().showToast;
  try {
    const name = file.name;
    if (!name || /[\\/]/.test(name) || ['.', '..'].includes(name)) throw new Error();
    const dest = '/sdcard/Download/' + name;
    const blob = await readAttachment(file);
    if (fs.exists(dest)) return toast('下载目录已有同名文件');
    await fs.writeFile(dest, blob, { mimeType: file.mimeType || blob.type });
    toast('已保存到内部存储 / Download');
  } catch { toast('文件保存失败'); }
}

export function SaveFile({ file }: { file: Attachment }) {
  const [saving, setSaving] = useState(false);
  if (!file.name || (file.content == null && !file.asset)) return null;
  const save = async () => {
    setSaving(true);
    try { await saveFile(file); }
    finally { setSaving(false); }
  };
  return <button data-keep-keyboard="true" onPointerDown={e => e.preventDefault()} disabled={saving} aria-label={'保存到手机 ' + file.name}
    className="ml-auto shrink-0 px-1 text-sm font-semibold text-[#1264A3]"
    onClick={e => { e.stopPropagation(); void save(); }}>{saving ? '保存中' : '保存'}</button>;
}
