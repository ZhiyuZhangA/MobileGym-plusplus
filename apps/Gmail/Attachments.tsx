import React, {useEffect, useMemo, useState} from 'react';
import { Download, FileText, X } from 'lucide-react';
import * as FS from '@/os/FileSystemService';
import PdfDocument from '@/os/components/PdfDocument';
import {documentText,officeText} from '@/os/documentText';
import {usePageState} from '@/os/hooks/usePageState';
import type {Attachment} from './backend';

export function FilePicker({add,close}:{add:(a:Attachment)=>void;close:()=>void}) {
  const [filter,search]=usePageState('fileSearch','');
  const [error,setError]=useState('');
  const files=FS.readFileState().nodes.filter(n=>n.type==='file' && n.path.toLowerCase().includes(filter.toLowerCase()));
  async function pick(path:string,name:string,mime?:string) {
    try {
      const blob=await FS.readFile(path);
      if(!blob) throw Error('文件不可用');
      if(blob.size>25_000_000) throw Error('单个附件不能超过 25 MB');
      add({name,content:await FS.encodeFile(blob),bytes:blob.size,mimeType:mime||blob.type||'application/octet-stream'});
    } catch(e){setError(String(e))}
  }
  return <div data-scroll-container="gm-sheet" className="gm-sheet"
          onPointerDownCapture={e=>{if((e.target as Element).closest('button')) e.preventDefault()}}>
    <header><button data-keep-keyboard aria-label="关闭" onClick={close}><X/></button>添加附件</header>
    <input placeholder="搜索手机文件" value={filter} onChange={e=>search(e.target.value)}/>
    <small>{error}</small>
    {files.map(f=><button data-keep-keyboard key={f.path} onClick={()=>pick(f.path,f.name,f.mimeType)}><FileText size={18}/>
      <span>{f.name}<small>{f.path}</small></span></button>)}
    {!files.length && <p>没有匹配的文件</p>}
  </div>
}

export function Preview({file,close}:{file:Attachment;close:()=>void}) {
  const blob=useMemo(()=>FS.decodeFile(file.content,file.mimeType),[file]);
  const [text,setText]=useState('正在打开…');
  const [status,setStatus]=useState('');
  useEffect(()=>{
    if (officeText.test(file.name)||file.mimeType.startsWith('text/')||/\.(txt|md|json|csv)$/i.test(file.name))
      documentText(file.name,blob).then(setText,()=>setText('无法读取此文件'));
    else setText('此格式请下载后查看');
  },[file,blob]);
  async function save(){
    try {
      const path='/sdcard/Download/'+file.name;
      let dest=path;
      for(let i=1;FS.exists(dest);i++) dest=path.replace(/(\.[^.]+)?$/, ' ('+i+')$1');
      await FS.writeFile(dest,blob,{mimeType:file.mimeType});
      setStatus('已保存到 '+dest);
    } catch {setStatus('下载失败')}
  }
  return <div className="gm-preview">
    <header><button aria-label="关闭预览" onClick={close}><X/></button><b>{file.name}</b>
      <button aria-label="下载" onClick={save}><Download/></button></header>
    {status && <p>{status}</p>}
    <section data-scroll-container="gm-preview">{/\.pdf$/i.test(file.name)?<PdfDocument blob={blob}/>:file.mimeType.startsWith('image/')?
      <img src={'data:'+file.mimeType+';base64,'+file.content} alt={file.name}/>:<pre>{text}</pre>}</section>
  </div>
}
