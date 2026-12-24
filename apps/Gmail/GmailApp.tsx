import React, {useContext, useEffect, useRef, useState} from 'react';
import {MemoryRouter, UNSAFE_NavigationContext, useLocation, useNavigate} from 'react-router-dom';
import {Archive, ArrowLeft, Check, CircleAlert, Clock, File, Inbox, Mail as Envelope, MailOpen, Menu, MoreVertical, Pencil, Send, Settings, Star, Tag, Trash2, X, Paperclip, Users, Megaphone, Bell} from 'lucide-react';
import {useAppNavigationHandler} from '@/os/hooks/useAppNavigationHandler';
import {usePageState} from '@/os/hooks/usePageState';
import {now} from '@/os/TimeService';
import {describePage, gmailDrafts, matches, stamp, useGmail, type Mail} from './backend';
import Compose from './Compose';
import {Preview} from './Attachments';
import {SIMULATOR_CONFIG} from '@/os/data';
import './gmail.css';

const folders: Record<string,[string, typeof Inbox]> = {
  inbox:['收件箱', Inbox], '主要':['主要',Envelope], '社交':['社交',Users], '推广':['推广',Megaphone], '通知':['通知',Bell],
  starred:['已加星标', Star], snooze:['已延后',Clock], important:['重要邮件',Tag],
  sent:['已发送', Send], scheduled:['已安排发送', Clock], drafts:['草稿', File], archive:['已归档',Archive],
  all:['所有邮件',Envelope], spam:['垃圾邮件',CircleAlert],trash:['已删除',Trash2],
};
function inFolder(m:Mail,folder:string) {
  if (folder===m.folder) return !m.snoozedUntil;
  if (['trash','spam'].includes(m.folder)) return false;
  if (folder.startsWith('label:')) return m.labels.includes(folder.slice(6));
  if (folder==='starred') return m.starred;
  if (folder==='important') return m.important;
  if (folder==='snooze') return !!m.snoozedUntil;
  if (folder==='all') return true;
  return m.folder==='inbox'&&!m.snoozedUntil&&m.category===folder;
}
function Avatar({mail,checked=false}:{mail:Mail;checked?:boolean}) {
  const color=['#3367d6','#00897b','#9c4475','#6f56ac','#ad541c'][mail.sender.charCodeAt(0)%5];
  return <span className="gm-avatar" style={{background:checked?'#0b57d0':color}}>{checked?<Check size={20}/>:(mail.name||mail.sender).slice(0,1).toUpperCase()}</span>
}

function Mailbox(){
  const {messages,account,accounts,labels,settings,blocked}=useGmail();
  const update=useGmail.setState;
  const navigate=useNavigate();
  const {navigator}=useContext(UNSAFE_NavigationContext);
  const location=useLocation();
  const [,page,id]=location.pathname.split('/');
  const composing=page==='compose';
  const searching=page==='search';
  const [folder,setFolder]=usePageState('folder','inbox');
  const [selected,select]=usePageState<string[]>('selected',[]);
  const [panel,open]=usePageState('panel','');
  const [query,setQuery]=gmailDrafts.useDraftField(['search'],'query','');
  const [label,setLabel]=usePageState('label','');
  const [details,toggle]=usePageState('details','');
  const [preview,show]=usePageState<{key:string;index:number}|null>('previewFile',null);
  const [notice,notify]=useState<{text:string;undo?:()=>void}|null>(null);
  const composeBack=useRef<(()=>void)|null>(null);
  const start=useRef(0);
  const mailbox=messages.filter(m=>m.account===account);
  const current=mailbox.find(m=>m.id===id);
  const targets=current?[current]:mailbox.filter(m=>selected.includes(m.id));
  const file=preview&&mailbox.find(m=>m.id===preview.key)?.attachments[preview.index];
  const filtered=mailbox.filter(m=>searching
    ? (!['trash','spam'].includes(m.folder)||query.includes('in:'))&&matches(m,query)
    : inFolder(m,folder)).sort((a,b)=>b.time-a.time);
  const groups=new Map<string,Mail[]>();
  for(const m of filtered){
    const key=settings.conversation&&!['drafts','scheduled','spam','trash'].includes(m.folder)?m.thread:m.id+'-single';
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(m);
  }
  const conversation=current&&settings.conversation&&!['trash','spam','scheduled'].includes(current.folder)
    ? mailbox.filter(m=>m.thread===current.thread&&!['trash','spam','drafts','scheduled'].includes(m.folder)).sort((a,b)=>a.time-b.time)
    : current?[current]:[];

  useEffect(()=>{if(notice){const t=setTimeout(()=>notify(null),5000);return ()=>clearTimeout(t)}},[notice]);
  function leave(){
    if(((navigator as {index?:number}).index||0)>0) navigate(-1);
    else navigate('/',{replace:true});
  }
  function back(){
    if(composing){composeBack.current?.();return true}
    if(file)show(null);
    else if(panel)open('');
    else if(selected.length)select([]);
    else if(page){if(searching)setQuery('');leave()}
    else if(folder!=='inbox')setFolder('inbox');
    else return false;
    return true;
  }
  useAppNavigationHandler('gmail',{onBack:back,describePage});
  function choose(key:string){
    select([]);open('');setQuery('');setFolder(key);
    if(page)navigate('/',{replace:true});
  }
  function patch(rows:Mail[],changes:Partial<Mail>){
    const ids=new Set(rows.map(m=>m.id));
    update(s=>({messages:s.messages.map(m=>ids.has(m.id)?{...m,...changes}:m)}));
  }
  function act(changes:Partial<Mail>,text:string,rows=targets){
    patch(rows,changes);
    notify({text,undo:()=>update(s=>({messages:s.messages.map(m=>rows.find(r=>r.id===m.id)??m)}))});
    select([]);open('');if(current)leave();
  }
  function move(dest:string,rows=targets){
    act({folder:dest,scheduledAt:null,snoozedUntil:null},'已移至'+folders[dest][0],rows)
  }
  function visit(m:Mail) {
    if(m.folder==='drafts'){navigate('/compose/'+m.id);return}
    patch(settings.conversation&&inFolder(m,'all')?mailbox.filter(t=>t.thread===m.thread&&inFolder(t,'all')):[m],{read:true});
    navigate('/message/'+m.id);
  }
  function mark(ids:string[]){
    select(prev=>ids.every(i=>prev.includes(i))?prev.filter(i=>!ids.includes(i)):Array.from(new Set([...prev,...ids])));
  }
  function changeLabel(name:string){
    const remove=targets.every(t=>t.labels.includes(name));
    update({messages:messages.map(m=>targets.includes(m)?{...m,labels:remove?m.labels.filter(l=>l!==name):Array.from(new Set([...m.labels,name]))}:m)});
  }
  function setSetting(key:string,value:string|boolean) {update({settings:{...settings,[key]:value}})}
  const star=(m:Mail)=><button aria-label={m.starred?'取消星标':'加星标'} onClick={()=>patch([m],{starred:!m.starred})}>
      <Star size={20} fill={m.starred?'#fbbc04':'none'} color={m.starred?'#fbbc04':'#70757a'}/></button>;
  const tools=<header>
    <button aria-label="返回" onClick={back}>{selected.length?<X/>:<ArrowLeft/>}</button>
    <b>{selected.length||''}</b>
    {!!selected.length&&<button onClick={()=>select(selected.length===filtered.length?[]:filtered.map(m=>m.id))}>全选</button>}
    <button aria-label="归档" onClick={()=>move('archive')}><Archive/></button>
    <button aria-label="删除" onClick={()=>targets.every(m=>m.folder==='trash')?open('purge'):move('trash')}><Trash2/></button>
    <button aria-label={targets.some(m=>!m.read)?'标为已读':'标为未读'} onClick={()=>act({read:targets.some(m=>!m.read)},'已更改阅读状态')}>
      {targets.some(m=>!m.read)?<MailOpen/>:<Envelope/>}</button>
    <button aria-label="更多" onClick={()=>open('more')}><MoreVertical/></button>
  </header>;
  return <div className="gm" style={{top:SIMULATOR_CONFIG.framework.statusBarHeight,height:"calc(100% - "+(SIMULATOR_CONFIG.framework.statusBarHeight+SIMULATOR_CONFIG.framework.bottomGestureHeight)+"px)"}}>
    {composing?<Compose source={current} mode={location.search.slice(1)} backRef={composeBack}
      finish={(text,undo)=>{leave();if(text)notify({text,undo})}}/>:
    page==='settings'?<>
      <header><button aria-label="返回" onClick={back}><ArrowLeft/></button>设置</header>
      <section data-scroll-container="gm-compose" className="gm-compose">
        <h3>{account}</h3>
        {(['conversation','confirmSend','notifications'] as const).map((key,i)=><label key={key}>
          {['会话视图','发送前确认','邮件通知'][i]}<input type="checkbox" checked={settings[key]} onChange={e=>setSetting(key,e.target.checked)}/></label>)}
        <label>滑动操作<select value={settings.swipe} onChange={e=>setSetting('swipe',e.target.value)}>
          <option value="archive">归档</option><option value="trash">删除</option><option value="off">关闭</option></select></label>
        <label>移动设备签名<input value={settings.signature} onChange={e=>setSetting('signature',e.target.value)}/></label>
        <h3>已屏蔽的发件人</h3>{blocked.map(a=><button key={a} onClick={()=>update({blocked:blocked.filter(v=>v!==a)})}>取消屏蔽 {a}</button>)}
        {!blocked.length&&<small>无</small>}
      </section></>:
    page==='message'?<>
      {tools}
      <section data-scroll-container="gm-detail" className="gm-detail">
        {current&&<><div className="gm-subject"><h2>{current.subject||'(无主题)'}</h2>{star(current)}</div>
        {current.labels.map(l=><em key={l}>{l}</em>)}
        {current.folder==='scheduled'&&<button onClick={()=>move('drafts')}>取消定时发送 · {stamp(current.scheduledAt!)}</button>}
        {conversation.map(m=><article key={m.id}>
          <div className="gm-person"><Avatar mail={m}/><button onClick={()=>toggle(details===m.id?'':m.id)}>
            <span>{m.name}<small>收件人：{m.to===account?'我':m.to} ▾</small></span></button>
            <small>{stamp(m.time)}</small></div>
          {details===m.id&&<pre>发件人：{m.sender}{'\n'}收件人：{m.to}{m.cc&&'\n抄送：'+m.cc}{m.bcc&&'\n密送：'+m.bcc}</pre>}
          <pre>{m.body}</pre>
          {m.attachments.map((f,index)=><button className="gm-file" key={index} onClick={()=>show({key:m.id,index})}>
            <Paperclip size={17}/>{f.name}</button>)}
          <footer>{['回复','全部回复','转发'].map((l,i)=><button key={l} onClick={()=>navigate('/compose/'+m.id+'?'+['reply','all','forward'][i])}>{l}</button>)}</footer>
        </article>)}</>}
      </section>
    </>:<>
      {selected.length?tools:searching?<><header><button aria-label="返回" onClick={back}><ArrowLeft/></button>
        <input autoFocus placeholder="搜索邮件" value={query} onChange={e=>setQuery(e.target.value)}/>
        <button onClick={()=>setQuery('')} aria-label="清除搜索"><X/></button></header>
        <footer>{['has:attachment','is:unread','is:starred'].map((k,i)=><button key={k} onClick={()=>setQuery(query.includes(k)?query.replace(k,'').trim():(query+' '+k).trim())}>{['有附件','未读','已加星标'][i]}</button>)}</footer></>:
      <header className="gm-search"><button aria-label="菜单" onClick={()=>open('drawer')}><Menu/></button>
        <button onClick={()=>navigate('/search')} style={{flex:1,justifyContent:'start'}}>搜索邮件</button>
        <button aria-label="切换帐号" onClick={()=>open('account')}><span className="gm-avatar">{account[0].toUpperCase()}</span></button></header>}
      <section key={folder+page} data-scroll-container="gm-list" className="gm-list">
        <h4>{searching?'搜索结果':folders[folder]?.[0]||folder.slice(6)}
          {['trash','spam'].includes(folder)&&!searching&&filtered.length>0&&<button onClick={()=>{open('empty')}}>立即清空</button>}</h4>
        {Array.from(groups.values()).map(rows=>{
          const m=rows[0], ids=rows.map(r=>r.id);
          const chosen=ids.every(i=>selected.includes(i));
          return <div key={m.id} className={'gm-row'+(chosen?' chosen':'')+(rows.some(r=>!r.read)?' unread':'')}>
            <button aria-label={'选择 '+m.name} onClick={()=>mark(ids)}><Avatar mail={m} checked={chosen}/></button>
            <button className="gm-summary" onTouchStart={e=>start.current=e.touches[0].clientX}
              onTouchEnd={e=>{if(settings.swipe!=='off'&&Math.abs(e.changedTouches[0].clientX-start.current)>95)move(settings.swipe,rows)}}
              onClick={()=>selected.length?mark(ids):visit(m)}>
              <b>{['sent','drafts','scheduled'].includes(m.folder)?'收件人：'+m.to:m.name}{rows.length>1?' ('+rows.length+')':''}</b>
              <span>{m.subject||'(无主题)'}</span><small>{m.body||'（空）'}</small>
              {!!m.attachments.length&&<em>📎 {m.attachments[0].name}</em>}
            </button>
            <div><time>{stamp(m.time).split(' ')[0]}</time>{star(m)}</div>
          </div>
        })}
        {!filtered.length&&<center><Inbox size={42}/>没有邮件</center>}
      </section>
      {!selected.length&&<button className="gm-fab" onClick={()=>navigate('/compose')}><Pencil size={20}/>写邮件</button>}
    </>}
    {file&&<Preview file={file} close={()=>show(null)}/>}
    {panel&&!composing&&<div className="gm-mask" onClick={()=>open('')}>
      {panel==='drawer'?<nav data-scroll-container="gm-nav" onClick={e=>e.stopPropagation()}>
        <h2>Gmail</h2>
        {Object.entries(folders).map(([key,[title,Icon]])=>{
          const count=mailbox.filter(m=>inFolder(m,key)&&(!m.read||key==='drafts')).length;
          return <button key={key} className={folder===key?'chosen':''} onClick={()=>choose(key)}>
            <Icon size={19}/>{title}<small>{count||''}</small></button>
        })}
        <h4>标签</h4>
        {labels.map(l=><button key={l} onClick={()=>choose('label:'+l)}><Tag size={18}/>{l}</button>)}
        <button onClick={()=>open('labels')}>管理标签</button>
        <button onClick={()=>{open('');navigate('/settings')}}><Settings size={19}/>设置</button>
      </nav>:<div data-scroll-container="gm-sheet" className="gm-sheet"
          onPointerDownCapture={e=>{if((e.target as Element).closest('button')) e.preventDefault()}} onClick={e=>e.stopPropagation()}>
        {panel==='account'&&accounts.map(a=><button data-keep-keyboard key={a} onClick={()=>{update({account:a});choose('inbox')}}>{a}{account===a&&<Check/>}</button>)}
        {panel==='more'&&<>
          <button data-keep-keyboard onClick={()=>move('inbox')}>移至收件箱</button>
          <button data-keep-keyboard onClick={()=>open('labels')}>更改标签</button>
          <button data-keep-keyboard onClick={()=>act({important:!targets[0].important},'已更改重要标记')}>{targets[0]?.important?'取消重要标记':'标记为重要'}</button>
          <button data-keep-keyboard onClick={()=>act({starred:!targets[0].starred},'已更新星标')}>{targets[0]?.starred?'取消星标':'加星标'}</button>
          {targets.every(m=>!['scheduled','drafts'].includes(m.folder))&&<button data-keep-keyboard onClick={()=>targets[0].snoozedUntil?
            act({snoozedUntil:null},'已取消延后'):open('snooze')}>{targets[0]?.snoozedUntil?'取消延后':'延后'}</button>}
          <button data-keep-keyboard onClick={()=>act({muted:!targets[0].muted,folder:targets[0].muted?'inbox':'archive'},'已更新会话')}>{targets[0]?.muted?'取消忽略':'忽略会话'}</button>
          <button data-keep-keyboard onClick={()=>move('spam')}>举报垃圾邮件</button>
          {current&&current.sender!==account&&<button data-keep-keyboard onClick={()=>{
            const sender=current.sender;
            update({blocked:blocked.includes(sender)?blocked.filter(b=>b!==sender):[...blocked,sender]});open('');
          }}>{blocked.includes(current.sender)?'取消屏蔽':'屏蔽'} {current.name}</button>}
        </>}
        {panel==='labels'&&<>
          <h3>{targets.length?'更改标签':'管理标签'}</h3>
          {labels.map(l=>targets.length?<button data-keep-keyboard key={l} onClick={()=>changeLabel(l)}>{l}{targets.every(m=>m.labels.includes(l))&&<Check/>}</button>:
            <button data-keep-keyboard key={l} onClick={()=>{
              update({labels:labels.filter(n=>n!==l),messages:messages.map(m=>({...m,labels:m.labels.filter(n=>n!==l)}))});
              if(folder==='label:'+l)setFolder('inbox');
            }}>删除标签 · {l}</button>)}
          <input placeholder="新标签名称" value={label} onChange={e=>setLabel(e.target.value)}/>
          <button data-keep-keyboard disabled={!label.trim()||labels.includes(label.trim())} onClick={()=>{update({labels:[...labels,label.trim()]});setLabel('')}}>创建标签</button>
        </>}
        {(panel==='purge'||panel==='empty')&&<button data-keep-keyboard onClick={()=>{
          update({messages:messages.filter(m=>!(panel==='empty'?filtered:targets).includes(m))});open('');select([]);if(current)leave()
        }}>永久删除 {panel==='empty'?filtered.length:targets.length} 封邮件</button>}
        {panel==='snooze'&&[1,24,168].map(h=><button data-keep-keyboard key={h} onClick={()=>act({snoozedUntil:now()+h*3600000},'已延后')}>{h} 小时后提醒</button>)}
        <button data-keep-keyboard onClick={()=>open('')}>{panel==='labels'?'完成':'取消'}</button>
      </div>}
    </div>}
    {notice&&!composing&&<aside>{notice.text}{notice.undo&&<button onClick={()=>{notice.undo?.();notify(null)}}>撤消</button>}</aside>}
  </div>
}

export default function GmailApp(){
  return <MemoryRouter><Mailbox/></MemoryRouter>;
}
