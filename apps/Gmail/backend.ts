import { createAppStore } from '@/os/createAppStore';
import { createAppDrafts } from '@/os/appDrafts';
import { writeBackend } from '@/os/backendClient';
import type { DescribePage } from '@/os/backendPage';
import { now, getTimezone } from '@/os/TimeService';
import {NotificationService} from '@/os/NotificationService';
import defaults from './data/defaults.json';

export type Attachment = { name: string; mimeType: string; content: string; bytes: number };
export type Mail = Omit<typeof defaults.messages[number], 'scheduledAt'|'snoozedUntil'|'attachments'|'labels'> & {
  scheduledAt: number | null; snoozedUntil: number | null; attachments: Attachment[]; labels: string[];
};
export type GmailState = Omit<typeof defaults,'messages'|'blocked'> & {messages: Mail[]; blocked: string[]};
export const useGmail = createAppStore<GmailState>('gmail', defaults);
export const readGmailState = () => useGmail.getState();
export function applyGmailState(state:GmailState) { useGmail.setState(state); }
export const gmailDrafts = createAppDrafts<GmailState>('gmail', (scope,state) => writeBackend('gmail/commit',{scope,state}));
export const describePage: DescribePage = (route,state) => {
  const [,page,id] = route.split('?')[0].split('/');
  return {
    navigation: { page: page || String(state.folder || 'inbox'), panel: String(state.composePanel || state.panel || '') || undefined },
    object: id ? { type:'Email', identity:{id} } : undefined,
  };
};

export const addresses = (s:string) => s.split(/[,;，；\s]+/).filter(Boolean);
export const stamp = (time:number) => new Date(time).toLocaleString('zh-CN',{
  timeZone:getTimezone(), month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false
});

export function matches(m:Mail, query:string) {
  return (query.toLowerCase().match(/(?:[^\s"]+|"[^"]*")+/g) || []).every(part=>{
    const negative = part.startsWith('-');
    const word = part.slice(negative ? 1 : 0).replaceAll('"','');
    const key = word.split(':')[0];
    const value = word.slice(key.length+1);
    const fields:Record<string,string> = {
      from:m.sender+' '+m.name, to:m.to, cc:m.cc, bcc:m.bcc, subject:m.subject,
      label:m.labels.join(' '), filename:m.attachments.map(a=>a.name).join(' ')
    };
    const result = !value ? [m.body,...Object.values(fields)].join(' ').toLowerCase().includes(word)
      : key==='has' ? value==='attachment' && !!m.attachments.length
      : key==='in' ? m.folder===value || value==='anywhere'
      : key==='is' ? [m.read?'read':'unread',m.starred?'starred':'',m.important?'important':'',m.snoozedUntil?'snoozed':''].includes(value)
      : key==='after' ? m.time>=Date.parse(value) : key==='before' ? m.time<Date.parse(value)
      : (fields[key]||'').toLowerCase().includes(value);
    return result!==negative;
  });
}

// The simulated mailbox is the entire delivery boundary. No SMTP or external account access.
export function deliver(message: Mail, state:GmailState) {
  const sent = {...message,folder:'sent',scheduledAt:null,read:true};
  const recipients = addresses([sent.to,sent.cc,sent.bcc].join(','));
  const copies = state.accounts.filter(a=>recipients.includes(a)).map(account=>({
    ...sent,id:crypto.randomUUID(),account,bcc:'',read:false,
    folder:state.blocked.includes(sent.sender)?'spam':'inbox'
  }));
  if(state.settings.notifications){
    for(const m of copies.filter(c=>c.folder==='inbox'&&c.account===state.account)){
      NotificationService.push({appId:'gmail',title:m.subject||'(无主题)',body:m.sender,route:'/message/'+m.id});
    }
  }
  return [sent,...copies];
}

export function processDueMail() {
  const state = readGmailState();
  const time = now();
  const due = (m:Mail) => (m.folder==='scheduled' && m.scheduledAt!==null && m.scheduledAt<=time)
    || (m.snoozedUntil!==null && m.snoozedUntil<=time);
  if (!state.messages.some(due)) return;
  useGmail.setState({messages:state.messages.flatMap(m=>!due(m) ? [m] : m.folder==='scheduled'
    ? deliver({...m,time:m.scheduledAt!},state) : [{...m,folder:'inbox',snoozedUntil:null}])});
}
