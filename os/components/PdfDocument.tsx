import React, { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

function Page({ doc, page }: { doc: PDFDocumentProxy; page: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const target = canvas.current!;
    let live = true;
    let visible = false;
    let render: RenderTask | undefined;
    // Keep space for offscreen pages, but release their pixel buffers on long documents.
    const observer = new IntersectionObserver(async ([entry]) => {
      if (!live) return;
      visible = entry.isIntersecting;
      if (!visible) {
        render?.cancel();
        render = undefined;
        target.width = target.height = 0;
        return;
      }
      try {
        const pdfPage = await doc.getPage(page);
        if (!live || !visible || render) return;
        const base = pdfPage.getViewport({ scale: 1 });
        const viewport = pdfPage.getViewport({ scale: Math.min(1200 / base.width, 2000 / base.height) });
        target.style.aspectRatio = base.width + ' / ' + base.height;
        target.width = Math.ceil(viewport.width);
        target.height = Math.ceil(viewport.height);
        render = pdfPage.render({ canvas: target, viewport });
        await render.promise;
      } catch (err) {
        if (live && (err as Error).name !== 'RenderingCancelledException') setFailed(true);
      }
    }, { rootMargin: '800px' });
    observer.observe(target);
    return () => { live = false; observer.disconnect(); render?.cancel(); };
  }, [doc, page]);
  return <div className="mb-3">
    {failed && <div role="alert" className="p-4 text-center">第 {page} 页无法显示</div>}
    <canvas ref={canvas} aria-label={'PDF 第 ' + page + ' 页'} className="block w-full bg-white shadow-sm"
      style={{ aspectRatio: '1 / 1.414' }} />
    <div className="pt-2 text-center text-xs text-gray-500">{page} / {doc.numPages}</div>
  </div>;
}

export default function PdfDocument({ blob, failure = '无法预览 PDF，文件可能已损坏或需要密码' }:
  { blob: Blob; failure?: string }) {
  const [doc, setDoc] = useState<PDFDocumentProxy>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    let task: import('pdfjs-dist').PDFDocumentLoadingTask | undefined;
    setDoc(undefined);
    setFailed(false);
    async function open() {
      const [pdf, data] = await Promise.all([import('pdfjs-dist'), blob.arrayBuffer()]);
      if (!live) return;
      pdf.GlobalWorkerOptions.workerSrc = workerUrl;
      task = pdf.getDocument({ data, isEvalSupported: false, useSystemFonts: true });
      const result = await task.promise;
      if (live) setDoc(result);
    }
    void open().catch(() => { if (live) setFailed(true); });
    return () => { live = false; void task?.destroy(); };
  }, [blob]);
  return <div data-scroll-container="main" data-scroll-direction="vertical"
    className="min-h-0 flex-1 overflow-y-auto bg-gray-100 p-2 text-sm text-gray-600">
    {failed ? <div role="alert" className="p-6 text-center">{failure}</div> :
      doc ? Array.from({ length: doc.numPages }, (_, i) => <Page key={i} doc={doc} page={i+1} />) :
      <div role="status" className="p-6 text-center">正在加载 PDF…</div>}
  </div>;
}
