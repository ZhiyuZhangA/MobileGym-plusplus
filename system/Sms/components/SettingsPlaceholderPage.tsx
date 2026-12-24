import React from 'react';
import { useSmsProviderState, useSmsStore } from '../state';
import { useLocation, useNavigate } from 'react-router-dom';
import { IcNavBack } from '../res/icons';
import { strings } from '../res/strings';
import { stringsEn } from '../res/strings.en';
import { useAppStrings } from '@/os/useAppStrings';
import { useSmsGestures } from '../hooks/useSmsGestures';

export const SettingsPlaceholderPage: React.FC = () => {
    const { bindBack } = useSmsGestures();
    const location = useLocation();
    const navigate = useNavigate();
    const { conversations, messagesByConversationId } = useSmsProviderState();
    const settings=useSmsStore(s=>s.settings);
    const update=useSmsStore(s=>s.updateSettings);
    const kind=location.pathname.split('/').pop()!;
    const pages:Record<string,string>={
        'app-id':'应用号','sim-messages':'SIM 卡信息','sms-center':'短信中心',
        service:'服务协议',privacy:'隐私政策',
    };
    const filtered=conversations.filter(c=>kind==='app-id'?!c.phoneNumber:!!c.simSlot);
    const s = useAppStrings(strings, stringsEn);

    return (
        <div className="h-full flex flex-col overflow-y-auto no-scrollbar" style={{ backgroundColor: 'var(--app-c-page-background)' }}>
            <div className="h-12 flex-shrink-0" />
            <div className="flex items-center px-4 h-12 flex-shrink-0">
                <button
                    className="w-10 h-10 -ml-2 flex items-center justify-center"
                    {...bindBack()}
                >
                    <IcNavBack size={24} className="text-app-text" />
                </button>
            </div>
            <div className="px-6 pt-2 pb-4 flex-shrink-0">
                <h1 className="text-[28px] font-bold text-app-text leading-tight">{pages[kind]||s.settings_title}</h1>
            </div>
            <div className="mx-4 bg-app-surface rounded-2xl px-5 py-4 text-gray-600 text-[14px] leading-relaxed">
                <div>
                    {kind==='service'&&'这是本地短信模拟器。消息仅存入模拟手机，不经运营商发送。'}
                    {kind==='privacy'&&'短信、联系人名称和附件会保存在模拟手机的任务快照中。'}
                    {kind==='sms-center'&&<>
                        <p>本地模拟短信中心 · 发送线路</p>
                        {[1,2].map(slot=><button key={slot} style={{padding:12}} onClick={()=>update({use_sim2:slot===2})}>
                            SIM {slot} {Boolean(settings.use_sim2)===(slot===2)?'✓':''}
                        </button>)}
                    </>}
                    {['sim-messages','app-id'].includes(kind)&&<>
                        {!filtered.length&&'暂无会话'}
                        {filtered.map(c=><button key={c.id} className="w-full py-3 text-left" onClick={()=>navigate('/conversation/'+c.id)}>
                            {c.sender} · {messagesByConversationId[c.id]?.length||0} 条 {c.simSlot?'· SIM '+c.simSlot:''}
                        </button>)}
                    </>}
                </div>
            </div>
            <div className="h-8 flex-shrink-0" />
        </div>
    );
};
