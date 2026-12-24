import {usePageState} from '@/os/hooks/usePageState';
import * as FS from '@/os/FileSystemService';
import ContentResolver from '@/os/ContentResolver';
import {ensureContactsProviderRegistered} from '@/os/providers/ContactsProvider';
import type {Message} from '../types';
import React from 'react';
import { ATTACHMENT_OPTIONS } from '../constants';
import { useAppStrings } from '../../../os/useAppStrings';
import { strings } from '../res/strings';
import { stringsEn } from '../res/strings.en';
const smsIcon = (name: string) => name ? `/@app-assets/Sms/icons/${name}.svg` : '';

/** Attachment id → string key mapping */
const ATTACHMENT_LABEL_KEYS: Record<string, keyof typeof strings> = {
  emoji: 'attachment_emoji',
  card: 'attachment_card',
  image: 'attachment_image',
  photo: 'attachment_photo',
  favorites: 'attachment_favorites',
  schedule: 'attachment_schedule',
  theme: 'attachment_theme',
  audio: 'attachment_audio',
  video: 'attachment_video',
  slideshow: 'attachment_slideshow',
};

/** Load SVG icon from assets */
const SmsIcon: React.FC<{ name: string; size?: number; className?: string }> = ({
    name,
    size = 24,
    className = '',
}) => {
    const iconPath = smsIcon(name);
    if (!iconPath) return null;

    return (
        <img
            src={iconPath}
            alt={name}
            width={size}
            height={size}
            className={className}
            style={{ opacity: 0.7 }}
        />
    );
};

type Media = NonNullable<Message['attachment']>;
export function MediaContent({file}:{file:Media}){
    const src='data:'+file.mimeType+';base64,'+file.content;
    const style={maxWidth:'100%',maxHeight:180};
    if(file.mimeType.startsWith('image/')) return <img src={src} style={style} alt={file.name}/>;
    if(file.mimeType.startsWith('video/')) return <video src={src} style={style} controls/>;
    return <audio src={src} style={style} controls/>;
}

export function AttachmentPanel({insert,attach}:{insert:(text:string)=>void;attach:(file:Media)=>void}) {
    const s = useAppStrings(strings, stringsEn);
    const [picker,open]=usePageState('attachmentPicker','');
    const [error,fail]=React.useState('');
    const media=['image','video','audio'];
    const items:Record<string,string[]>={
        emoji:['😀','😍','👍','🙏','🎉','❤️','👌','😊'],
        favorites:['收到，谢谢！','正在开会，稍后联系','我在路上','到家了'],
        theme:['【提醒】','【通知】','【会议】','【邀请】'],
    };
    if(picker==='card'){
        ensureContactsProviderRegistered();
        items.card = ContentResolver.query<{displayName:string;phones?:{number:string}[]}>('content://contacts/contacts')
            .items.filter(c=>c.phones?.length).map(c=>c.displayName+' '+c.phones![0].number);
    }
    if(picker){
        const files=media.includes(picker)?FS.getMediaFiles(picker as 'image'|'video'|'audio'):[];
        return <div style={{maxHeight:210,overflowY:'auto',padding:10}}>
            <button onClick={()=>{open('');fail('')}} style={{padding:10}}>‹ 返回</button>{error}
            <div>{items[picker]?.map(t=><button key={t} style={{padding:12}} onClick={()=>insert(t)}>{t}</button>)}</div>
            {files.map(file=><button key={file.path} style={{display:'block',padding:10,overflowWrap:'anywhere'}} onClick={async()=>{
                try {
                    const blob=await FS.readFile(file.path);
                    if(!blob||blob.size>25000000){fail('文件不可用或超过 25 MB');return}
                    attach({name:file.name,mimeType:file.mimeType||blob.type,bytes:blob.size,content:await FS.encodeFile(blob)});
                } catch {fail('读取失败')}
            }}>{file.name}</button>)}
            {!items[picker]?.length&&!files.length&&<p>暂无可选内容</p>}
        </div>
    }

    return (
        <div className="bg-app-bg px-3 pb-2">
            <div className="grid grid-cols-4 gap-2">
                {ATTACHMENT_OPTIONS.map((option) => (
                    <button
                        key={option.id}
                        onClick={()=>open(option.id)}
                        disabled={['photo','schedule','slideshow'].includes(option.id)}
                        style={{opacity:['photo','schedule','slideshow'].includes(option.id)?.38:1}}
                        className="flex flex-col items-center justify-center bg-app-surface rounded-xl py-4 px-2 active:bg-gray-50"
                    >
                        <div className="w-8 h-8 flex items-center justify-center mb-2">
                            <SmsIcon name={option.icon} size={28} />
                        </div>
                        <span className="text-[12px] text-gray-600">
                            {s[ATTACHMENT_LABEL_KEYS[option.id]] ?? option.label}
                        </span>
                    </button>
                ))}
            </div>
        </div>
    );
}
