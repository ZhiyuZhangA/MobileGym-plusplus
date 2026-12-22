import React, { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Eye, PencilLine, Plus, X } from 'lucide-react';
import { screenshots } from '@/os/backendSystem';
import { usePageState } from '@/os/hooks/usePageState';
import { commitDraft, useDraftField } from '../backend';
import { useRedBookStore } from '../state';
import type { Note } from '../types';

type Source = Pick<Note, 'title' | 'content' | 'images' | 'tags' | 'visibility' | 'audienceIds' | 'category'>;

export function NoteEditor({ note, source }: { note?: Note; source?: Source }) {
  const navigate = useNavigate();
  const scope = note ? ['notes', note.id, 'edit'] : ['rewrite'];
  const [title, setTitle] = useDraftField(scope, 'title', note?.title ?? '');
  const [text, setText] = useDraftField(scope, 'text', note?.content ?? '');
  const [images, setImages] = useDraftField<string[]>(scope, 'images', note?.images ?? []);
  const [tags, setTags] = useDraftField<string[]>(scope, 'tags', note?.tags ?? []);
  const [tagInput, setTagInput] = usePageState('tagInput', (note?.tags ?? source?.tags ?? []).map(t => '#' + t).join(' '));
  const [preview, setPreview] = usePageState('editPreview', false);
  const [picture, setPicture] = usePageState<number | null>('editPicture', null);
  const [metadata] = usePageState('rewriteMetadata', {
    category: source?.category, visibility: source?.visibility, audienceIds: source?.audienceIds,
  });
  // On a fresh rewrite the original no longer exists. Restores read the saved fields instead.
  const fromDelete = useRef(source);
  useEffect(() => {
    const initial = fromDelete.current;
    if (!initial) return;
    fromDelete.current = undefined;
    setTitle(initial.title);
    setText(initial.content);
    setImages(initial.images);
    setTags(initial.tags ?? []);
  }, [setTitle, setText, setImages, setTags]);

  const close = () => navigate(note ? -1 : -2);
  const publish = () => {
    const data = { title: title.trim(), content: text.trim(), images, tags };
    if (!data.title && !data.content && !images.length) return;
    const store = useRedBookStore.getState();
    commitDraft(scope, () => {
      if (note) {
        store.updateOwnNote(note.id, {
          ...(title !== note.title && { title: data.title }),
          ...(text !== note.content && { content: data.content }),
          ...(JSON.stringify(images) !== JSON.stringify(note.images) && { images }),
          ...(JSON.stringify(tags) !== JSON.stringify(note.tags ?? []) && { tags }),
        });
      } else store.addNote({ ...metadata, ...data });
    });
    close();
  };
  const photos = screenshots();
  return <div className="rb-management rb-editor" role="dialog" aria-label="编辑笔记">
    <header>
      <button aria-label="返回" onClick={() => preview ? setPreview(false) : close()}><ChevronLeft size={26} /></button>
      {preview ? '预览' : note ? '编辑笔记' : '重新编辑'}
      <span />
    </header>
    <div className="rb-editor-body" data-scroll-container="note-editor" data-scroll-direction="vertical">
      {preview ? <>
        <div className="flex overflow-x-auto snap-x snap-mandatory">
          {images.map((image, i) => <img key={i} className="w-full shrink-0 snap-center object-contain" src={image} alt="" />)}
        </div>
        <h2 className="mt-4 text-lg font-semibold">{title}</h2>
        <p className="mt-2 whitespace-pre-wrap break-words">{text}</p>
        <p className="mt-2 text-blue-400">{tags.map(t => '#' + t).join(' ')}</p>
      </> : <>
        <div className="rb-pictures">
          {images.map((image, i) => <button key={i} aria-label={'编辑图片 ' + (i + 1)} onClick={() => setPicture(i)}>
            <img src={image} alt="" />
            <span><PencilLine size={12} />编辑</span>
          </button>)}
          <button aria-label="添加图片" onClick={() => setPicture(images.length)}><Plus size={32} /></button>
        </div>
        <input aria-label="笔记标题" placeholder="添加标题" value={title} onChange={e => setTitle(e.target.value)} />
        <textarea aria-label="笔记正文" placeholder="分享你的想法…" value={text} onChange={e => setText(e.target.value)} />
        <input aria-label="话题" placeholder="# 添加话题" value={tagInput} onChange={e => {
          setTagInput(e.target.value);
          setTags([...new Set(e.target.value.split(/[\s#]+/).filter(Boolean))]);
        }} />
      </>}
    </div>
    <footer>
      <button onClick={() => setPreview(!preview)}><Eye size={20} />{preview ? '继续编辑' : '预览'}</button>
      <button className="rb-primary" data-keep-keyboard onPointerDown={e => e.preventDefault()}
        disabled={!title.trim() && !text.trim() && !images.length} onClick={publish}>发布</button>
    </footer>
    {picture !== null && <div className="rb-shade" onClick={() => setPicture(null)}>
      <section className="rb-sheet" role="dialog" aria-label="选择图片" onClick={e => e.stopPropagation()}>
        <h3>最近图片</h3>
        <div className="grid grid-cols-3 gap-2 overflow-y-auto max-h-64">
          {photos.map((photo, i) => <button key={photo.id} aria-label={'选择图片 ' + (i + 1)} onClick={() => {
            const next = [...images];
            next[picture] = photo.image;
            setImages(next);
            setPicture(null);
          }}><img className="aspect-square w-full object-cover" src={photo.image} alt="" /></button>)}
        </div>
        {!photos.length && <p className="p-4 text-center text-sm">暂无最近图片，可先截屏或保存图片</p>}
        {picture < images.length && <button className="rb-cancel" onClick={() => {
          setImages(images.filter((_, i) => i !== picture));
          setPicture(null);
        }}><X size={16} />移除图片</button>}
        <button className="rb-cancel" onClick={() => setPicture(null)}>取消</button>
      </section>
    </div>}
  </div>;
}
