import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { IcFileText, IcNavBack } from '../res/icons';
import * as FileSystem from '@/os/FileSystemService';
import { useFileManagerGestures } from '../hooks/useFileManagerGestures';
import { strings } from '../res/strings';
import { stringsEn } from '../res/strings.en';
import { useAppStrings } from '@/os/useAppStrings';

import PdfDocument from '@/os/components/PdfDocument';

export const PdfPreviewPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { bindBack } = useFileManagerGestures();
  const s = useAppStrings(strings, stringsEn);
  const path = searchParams.get('path') || '';
  const [blob, setBlob] = useState<Blob | null>();

  const fileName = useMemo(() => {
    if (!path) return s.pdf_preview_no_file;
    const parts = path.split('/').filter(Boolean);
    return parts[parts.length - 1] || s.pdf_preview_no_file;
  }, [path, s.pdf_preview_no_file]);

  const file = useMemo(() => (path ? FileSystem.getNode(path) : null), [path]);

  useEffect(() => {
    let live = true;
    setBlob(undefined);
    void FileSystem.readFile(path).then(value => {
      if (live) setBlob(value ?? null);
    }).catch(() => { if (live) setBlob(null); });
    return () => { live = false; };
  }, [path]);

  return (
    <div className="h-full bg-app-surface flex flex-col">
      <div className="pt-10 px-4 pb-3 flex items-center gap-3 border-b border-gray-100 shrink-0">
        <button
          {...bindBack()}
          className="w-10 h-10 flex items-center justify-center -ml-2 active:opacity-60"
        >
          <IcNavBack size={28} className="text-app-text" />
        </button>
        <div className="w-10 h-10 rounded-lg bg-red-50 flex items-center justify-center shrink-0">
          <IcFileText size={24} className="text-red-500" />
        </div>
        <div className="flex-1 min-w-0">
          <h1 className="text-[17px] font-semibold text-app-text truncate">{fileName}</h1>
          {file && (
            <div className="text-[12px] text-gray-500 truncate">
              {FileSystem.formatFileSize(file.size)}
            </div>
          )}
        </div>
      </div>

      {blob ? <PdfDocument blob={blob} failure={s.pdf_preview_failed} /> :
        <div className="flex-1 flex items-center justify-center px-8 text-center text-sm text-gray-500">
          {blob === undefined ? s.pdf_preview_loading : s.pdf_preview_failed}
        </div>}
    </div>
  );
};

export default PdfPreviewPage;
