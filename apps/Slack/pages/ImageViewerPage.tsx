import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { Bookmark, BookmarkCheck, Download, Link2 } from 'lucide-react';
import { useSlackGestures } from '../hooks/useSlackGestures';
import { useI18n } from '../i18n';
import { useSlackStore } from '../state';
import { copyToClipboard, messageUrl, saveImageToAlbum, makeTextPosterDataUrl } from '../utils/osCaps';
import { IcClose, IcOverflow } from '../res/icons';
import { formatDayLabel } from '../utils/format';
import { PopoverMenu } from '../components/Sheet';
import { readAttachment, resolveFile, saveFile, FileBadge } from '../components/LocalFiles';
import type { Attachment } from '../types';
import AsyncFsImage from '@/os/components/AsyncFsImage';
import PdfDocument from '@/os/components/PdfDocument';
import * as fs from '@/os/FileSystemService';

function FilePreview({ file }: { file: Attachment }) {
  const [blob, setBlob] = useState<Blob>();
  const [text, setText] = useState<string>();
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  const name = file.name ?? '';
  const pdf = file.mimeType === 'application/pdf' || /\.pdf$/i.test(name);
  const image = file.mimeType?.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(name);
  const plain = file.mimeType?.startsWith('text/') || /\.(txt|log|md|json|csv)$/i.test(name);
  useEffect(() => {
    if (!pdf && !image && !plain) return;
    let live = true;
    let url = '';
    void readAttachment(file).then(async data => {
      if (!live) return;
      if (!data.size) throw new Error('空文件');
      if (pdf) setBlob(data);
      else if (image) {
        url = URL.createObjectURL(data);
        setSrc(url);
      } else {
        const content = await data.text();
        if (live) setText(content);
      }
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [file, pdf, image, plain]);

  if (failed || (!pdf && !image && !plain)) {
    return <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-white">
      <FileBadge file={file} />
      <strong className="break-all">{name}</strong>
      <span className="text-sm text-white/70">{failed ? '文件为空或无法读取' : '暂不支持预览此格式'}</span>
    </div>;
  }
  if (blob) return <PdfDocument blob={blob} />;
  if (src) return <div className="flex min-h-0 flex-1 items-center justify-center">
    <img alt={name} src={src} className="max-h-full max-w-full object-contain" onError={() => setFailed(true)} />
  </div>;
  if (text !== undefined) return <div data-scroll-container="main" data-scroll-direction="vertical"
    className="min-h-0 flex-1 overflow-y-auto whitespace-pre-wrap break-words bg-white p-5 text-base leading-7 text-gray-900">{text}</div>;
  return <div className="p-6 text-center text-white">正在加载…</div>;
}

const ImageViewerPage: React.FC = () => {
  const { bindBack, action, back } = useSlackGestures();
  const { t, locale } = useI18n();
  const { messageId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const menu = params.get('sheet') === 'attachment';
  const index = Number(params.get('index') ?? 0);
  const msg = useSlackStore(s => s.messages.find(m => m.id === messageId && !m.deleted));
  const author = useSlackStore(s => s.users.find(u => u.id === msg?.userId));
  const workspace = useSlackStore(s => s.workspace);
  const showToast = useSlackStore(s => s.showToast);
  const toggleSaved = useSlackStore(s => s.toggleSaved);
  const raw = msg?.attachments[index];
  const file = useMemo(() => raw && resolveFile(raw, messageId), [raw, messageId]);
  const en = locale === 'en';
  const item = 'flex w-full items-center gap-3 bg-transparent px-4 py-3 text-left text-[15px] text-[#1D1C1D] active:bg-gray-100';

  async function save() {
    back();
    if (!file) return;
    if (file.kind === 'file') return saveFile(file);
    try {
      const uri = file.uri;
      const content = uri?.startsWith('/') ? await fs.readFile(uri) : uri ||
        makeTextPosterDataUrl([file.name ?? t('viewer.image'), author?.displayName ?? ''], { title: 'Slack' });
      if (!content) throw new Error();
      const mimeType = typeof content === 'string' ? content.match(/^data:([^;,]+)/)?.[1] : content.type;
      const ext = mimeType === 'image/svg+xml' ? 'svg' : mimeType?.split('/')[1] || 'jpg';
      const saved = await saveImageToAlbum(content, { album: 'Saved',
        fileName: 'slack-' + encodeURIComponent(messageId) + '-' + index + '.' + ext, mimeType });
      if (!saved) throw new Error();
      showToast(t('common.savedToAlbum'));
    } catch { showToast(en ? 'Could not save image' : '图片保存失败'); }
  }

  return <div className="relative flex h-full flex-col bg-black">
    <div className="flex shrink-0 items-center gap-2 px-3 pb-2 pt-11 text-white">
      <button {...bindBack()} aria-label="close" className="flex h-9 w-9 items-center justify-center">
        <IcClose size={22} />
      </button>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold">{file?.name ?? t('viewer.image')}</span>
        <span className="block truncate text-[12px] text-white/60">{author?.displayName}
          {msg ? ' · ' + formatDayLabel(msg.ts, locale) : ''}</span>
      </span>
      {file && <button {...action('slack.viewer.more', () => {
        const next = new URLSearchParams(params);
        next.set('sheet', 'attachment');
        setParams(next);
      })} aria-label="viewer-more" aria-haspopup="menu" aria-expanded={menu}
        className="flex h-9 w-9 items-center justify-center">
        <IcOverflow size={22} />
      </button>}
    </div>
    {!file ? <div className="p-6 text-center text-white">附件已不存在</div> :
      file.kind === 'file' ? <FilePreview file={file} key={messageId + ':' + index} /> :
      <div className="flex min-h-0 flex-1 items-center justify-center px-4 pb-10">
        {file.uri ? (file.uri.startsWith('/') ?
          <AsyncFsImage path={file.uri} alt={file.name ?? ''} className="max-h-full w-full rounded object-contain" /> :
          <img src={file.uri} alt={file.name ?? ''} className="max-h-full w-full rounded object-contain" />) :
          <div className="w-full rounded" style={{ backgroundColor: file.color ?? '#333333', aspectRatio: String(file.ratio ?? 1.5) }} />}
      </div>}
    {menu && file && msg && <PopoverMenu position="right-3 top-24">
      <div role="menu">
        {(file.kind === 'image' || file.content != null || file.asset) && <button role="menuitem" className={item}
          {...action('slack.viewer.save', () => void save())}>
          <Download size={18} />{file.kind === 'image' ? (en ? 'Save to Photos' : '保存到相册') : (en ? 'Save to phone' : '保存到手机')}
        </button>}
        <button role="menuitem" className={item} {...action('slack.viewer.bookmark', () => {
          toggleSaved(msg.id);
          back();
          showToast(t(msg.saved ? 'msgMenu.unsavedToast' : 'msgMenu.savedToast'));
        })}>
          {msg.saved ? <BookmarkCheck size={18} /> : <Bookmark size={18} />}
          {msg.saved ? (en ? 'Remove from Later' : '从稍后处理移除') : (en ? 'Save for later' : '留待稍后处理')}
        </button>
        <button role="menuitem" className={item} {...action('slack.viewer.copy', () => {
          const copied = copyToClipboard(messageUrl(workspace.url, msg.convId, msg.id));
          back();
          showToast(copied ? (en ? 'Link copied' : '已复制消息链接') : (en ? 'Copy failed' : '复制失败'));
        })}>
          <Link2 size={18} />{en ? 'Copy message link' : '复制消息链接'}
        </button>
      </div>
    </PopoverMenu>}
  </div>;
};

export default ImageViewerPage;
