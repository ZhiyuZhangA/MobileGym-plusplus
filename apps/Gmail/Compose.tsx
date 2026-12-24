import React, {useImperativeHandle} from 'react';
import {ArrowLeft, Paperclip, Send, MoreVertical, ChevronDown, UserPlus, X} from 'lucide-react';
import {now} from '@/os/TimeService';
import {usePageState} from '@/os/hooks/usePageState';
import {addresses, deliver, gmailDrafts, useGmail, type Mail, type Attachment} from './backend';
import {FilePicker,Preview} from './Attachments';

type Props = {source?:Mail; mode:string; backRef:React.RefObject<(()=>void)|null>;
  finish:(note:string,undo?:()=>void)=>void};
export default function Compose({source,mode,backRef,finish}:Props) {
  const store=useGmail();
  const {account,settings,messages}=store;
  const draft=source?.folder==='drafts'?source:undefined;
  const reply=mode==='reply'||mode==='all';
  const forward=mode==='forward';
  const recipient=source && reply ? source.sender===account?source.to:source.sender : '';
  const all=mode==='all'&&source ? Array.from(new Set(addresses(source.to+','+source.cc))).filter(a=>a!==account&&a!==recipient).join(', ') : '';
  const scope=['compose'];
  const [to,setTo]=gmailDrafts.useDraftField(scope,'to',draft?.to??recipient);
  const [cc,setCc]=gmailDrafts.useDraftField(scope,'cc',draft?.cc??all);
  const [bcc,setBcc]=gmailDrafts.useDraftField(scope,'bcc',draft?.bcc??'');
  const [subject,setSubject]=gmailDrafts.useDraftField(scope,'subject',draft?.subject??(source?
    (forward?'Fwd: ':'Re: ')+source.subject.replace(/^Re:\s*/i,''):''));
  const signature=settings.signature?'\n\n--\n'+settings.signature:'';
  const initial=signature+(forward&&source?'\n\n---------- 转发的邮件 ----------\n发件人：'+source.sender+'\n'+source.body:'');
  const [body,setBody]=gmailDrafts.useDraftField(scope,'body',draft?.body??initial);
  const [files,setFiles]=gmailDrafts.useDraftField<Attachment[]>(scope,'attachments',draft?.attachments??(forward?source?.attachments??[]:[]));
  const [panel,open]=usePageState('composePanel','');
  const [preview,show]=usePageState('preview',-1);
  const [expanded,expand]=usePageState('expanded',!!cc||!!bcc);
  const [warning,warn]=usePageState('warning','');
  const contacts=Array.from(new Set([...store.accounts,...messages.filter(m=>m.account===account).flatMap(m=>addresses(m.sender+','+m.to+','+m.cc))])).filter(a=>a!==account);
  function submit(action:'drafts'|'sent'|'scheduled'|'discard',delay=0) {
    if(action==='sent'||action==='scheduled'){
      if(!addresses(to).length||addresses([to,cc,bcc].join(',')).some(a=>!/^[^@\s]+@[^@.\s]+\.[^@\s]+$/.test(a))){
        warn('请填写有效的收件人邮箱地址');open('');return;
      }
      if(action==='sent'&&settings.confirmSend&&panel!=='confirm'){open('confirm');return}
    }
    if(action==='drafts'&&!draft&&!to&&!cc&&!bcc&&!subject&&body===signature&&!files.length){finish('');return}
    const id=draft?.id??crypto.randomUUID();
    const time=now();
    const mail:Mail={id,thread:reply&&source?source.thread:draft?.thread??id,account,sender:account,name:'我',to,cc,bcc,
      subject,body,attachments:files,folder:action,category:'主要',labels:draft?.labels??[],read:true,
      starred:draft?.starred??false,important:false,muted:false,time,scheduledAt:delay?time+delay:null,snoozedUntil:null};
    const additions=action==='sent'?deliver(mail,store):action==='discard'?[]:[mail];
    gmailDrafts.commitDraft(scope,()=>useGmail.setState({messages:[...additions,...messages.filter(m=>m.id!==id)]}));
    finish(({sent:'邮件已发送',scheduled:'已安排发送',drafts:'已保存草稿',discard:'已舍弃草稿'})[action],
      action==='sent'?()=>useGmail.setState(s=>({messages:[{...mail,folder:'drafts'},...s.messages.filter(m=>!additions.some(a=>a.id===m.id))]})):undefined);
  }
  const back=()=>preview>=0?show(-1):panel?open(''):submit('drafts');
  useImperativeHandle(backRef,()=>back);
  return <>
    <header><button aria-label="返回" onClick={back}><ArrowLeft/></button><b>写邮件</b>
      <button aria-label="添加附件" onClick={()=>open('files')}><Paperclip/></button>
      <button aria-label="发送" className="gm-blue" onClick={()=>submit('sent')}><Send/></button>
      <button aria-label="更多" onClick={()=>open('menu')}><MoreVertical/></button></header>
    <section data-scroll-container="gm-compose" className="gm-compose">
      <label>发件人<span>{account}</span></label>
      <label>收件人<input aria-label="收件人" value={to} onChange={e=>{warn('');setTo(e.target.value)}}/>
        <button aria-label="联系人" onClick={()=>open('contacts')}><UserPlus size={19}/></button>
        <button aria-label="抄送和密送" onClick={()=>expand(!expanded)}><ChevronDown/></button></label>
      {expanded&&<><label>抄送<input aria-label="抄送" value={cc} onChange={e=>{warn('');setCc(e.target.value)}}/></label>
        <label>密送<input aria-label="密送" value={bcc} onChange={e=>{warn('');setBcc(e.target.value)}}/></label></>}
      <label><input placeholder="主题" value={subject} onChange={e=>setSubject(e.target.value)}/></label>
      {warning&&<p style={{color:'#b3261e'}}>{warning}</p>}
      <textarea placeholder="撰写邮件" value={body} onChange={e=>setBody(e.target.value)}/>
      {files.map((file,i)=><div key={i} className="gm-file"><button onClick={()=>show(i)}>{file.name}</button>
        <button aria-label="移除附件" onClick={()=>setFiles(files.filter((_,j)=>j!==i))}><X size={18}/></button></div>)}
    </section>
    {preview>=0&&<Preview file={files[preview]} close={()=>show(-1)}/>}
    {panel&&<div className="gm-mask" onClick={()=>open('')}><div onClick={e=>e.stopPropagation()}>
      {panel==='files'?<FilePicker close={()=>open('')} add={f=>{setFiles([...files,f]);open('')}}/>:
        <div data-scroll-container="gm-sheet" className="gm-sheet"
          onPointerDownCapture={e=>{if((e.target as Element).closest('button')) e.preventDefault()}}>
        {panel==='menu'&&<><button data-keep-keyboard onClick={()=>open('schedule')}>定时发送</button>
          <button data-keep-keyboard onClick={()=>submit('drafts')}>保存草稿</button><button data-keep-keyboard onClick={()=>submit('discard')}>舍弃草稿</button></>}
        {panel==='schedule'&&[1,4,24].map(h=><button data-keep-keyboard key={h} onClick={()=>submit('scheduled',h*3600000)}>{h} 小时后发送</button>)}
        {panel==='contacts'&&contacts.map(a=><button data-keep-keyboard key={a} onClick={()=>{warn('');setTo(to?to+', '+a:a);open('')}}>{a}</button>)}
        {panel==='confirm'&&<button data-keep-keyboard onClick={()=>submit('sent')}>确认发送给 {to}</button>}
        <button data-keep-keyboard onClick={()=>open('')}>取消</button></div>}
    </div></div>}
  </>
}
