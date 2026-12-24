import { useAlipayStrings } from '../hooks/useAlipayStrings';
import React from 'react';
import type { ChatMessage } from '../types';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { IcNavBack, IcMoreHorizontal, IcMic, IcAdd, IcSmile, IcTransfer } from '../res/icons';
import { useAlipayStore } from '../state';
import { useTransferChats } from '../hooks/useTransferChats';
import { useActivityContext } from '@/os/ActivityContext';
import { isRestoringPage } from '@/os/backendPage';
import { usePageState } from '@/os/hooks/usePageState';
import { ChatPhoto, ChatPhotos } from '@/os/components/ChatPhotos';
import { useAlipayGestures } from '../hooks/useAlipayGestures';
import * as TimeService from '../../../os/TimeService';
import { useLocale } from '@/apps/Alipay/locale';
import { DefaultAvatar } from '../components/DefaultAvatar';

function formatMsgTime(ts: number, isEnglish: boolean): string {
  const d = TimeService.fromTimestamp(ts);
  const now = TimeService.getDate();
  const hm = `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
  const sameDay = d.getFullYear() === now.getFullYear()
    && d.getMonth() === now.getMonth()
    && d.getDate() === now.getDate();
  if (sameDay) return hm;
  const yesterday = TimeService.fromLocalParts(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const isYesterday = d.getFullYear() === yesterday.getFullYear()
    && d.getMonth() === yesterday.getMonth()
    && d.getDate() === yesterday.getDate();
  if (isYesterday) return isEnglish ? `Yesterday ${hm}` : `昨天 ${hm}`;
  const sameYear = d.getFullYear() === now.getFullYear();
  if (sameYear) return isEnglish ? `${d.getMonth() + 1}/${d.getDate()} ${hm}` : `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
  return isEnglish ? `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${hm}` : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${hm}`;
}

function TransferCard({ message, english }: { message: ChatMessage; english: boolean }) {
  const navigate = useNavigate();
  const sent = message.senderId === 'self';
  const title = sent ? (english ? 'Sent to them' : '转账给对方') : (english ? 'Received' : '收到转账');
  const note = message.note && message.note !== '转账' ? message.note : '';
  return (
    <button type="button" data-transfer={sent ? 'out' : 'in'}
      onClick={() => navigate('/bill/detail/' + encodeURIComponent(message.billId!))}
      className="w-[68%] overflow-hidden rounded-xl bg-gradient-to-br from-[#ffab36] to-[#fa891c] text-left text-white shadow-sm active:opacity-90">
      <span className="flex items-center gap-3 px-3 py-4">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-white/90">
          <IcTransfer size={22} className="text-white" />
        </span>
        <span className="min-w-0">
          <span className="block text-xl font-semibold leading-tight">¥{message.amount!.toFixed(2)}</span>
          <span className="mt-1 block truncate text-xs">{title}{note && ' · ' + note}</span>
        </span>
      </span>
      <span className="flex items-center justify-between border-t border-white/25 px-3 py-1.5 text-xs">
        {english ? 'Alipay Transfer' : '支付宝转账'}<span>{english ? 'Details' : '查看详情'} ›</span>
      </span>
    </button>
  );
}

export const ChatPage: React.FC = () => {
  const s = useAlipayStrings();
  const locale = useLocale();
  const isEnglish = locale === 'en';
  const [searchParams] = useSearchParams();
  const convId = searchParams.get('id') ?? '';
  const { activityId } = useActivityContext();
  const { conversations, chatHistory } = useTransferChats();
  const contacts = useAlipayStore(st => st.contacts);
  const sendChatMessage = useAlipayStore(st => st.sendChatMessage);
  const markConversationRead = useAlipayStore(st => st.markConversationRead);
  const { bindBack, bindTap } = useAlipayGestures();

  const conv = conversations.find(c => c.id === convId);
  const fallbackContactId = conv?.kind === 'person'
    ? conv.contactId
    : convId.startsWith('conv_p_')
      ? convId.slice('conv_p_'.length)
      : null;
  const contactData = fallbackContactId
    ? contacts.find(c => String(c.id) === fallbackContactId) ?? null
    : null;

  React.useEffect(() => {
    if (conv && !isRestoringPage(activityId)) markConversationRead(conv);
  }, [activityId, convId, markConversationRead]);
  const title = conv?.name || contactData?.name || s.chat;
  const peerAvatar = conv?.avatar || contactData?.avatar || '';
  const history = React.useMemo<ChatMessage[]>(() => {
    const existing = chatHistory[convId] || [];
    if (existing.length > 0) return existing;
    if (!conv?.lastContent) return [];
    return [{
      id: `fallback-${convId}`,
      senderId: conv.kind === 'person' ? conv.contactId : 'system',
      type: 'text' as const,
      content: conv.lastContent,
      timestamp: conv.lastTimestamp,
    }];
  }, [chatHistory, conv, convId]);

  const [inputText, setInputText] = usePageState('inputText', '');
  const scrollRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!isRestoringPage(activityId)) scrollRef.current?.scrollTo(0, scrollRef.current.scrollHeight);
  }, [activityId, history.length]);

  const handleSend = () => {
    if (!inputText.trim() || !convId) return;
    sendChatMessage(convId, inputText.trim());
    setInputText('');
  };

  const targetContactId = contactData?.id
    ? String(contactData.id)
    : conv?.kind === 'person'
      ? conv.contactId
      : null;

  return (
    <div className="bg-app-bg h-full flex flex-col">
      {/* Header */}
      <div className="bg-app-bg px-4 pt-12 pb-3 border-b border-app-border sticky top-0 z-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center">
            <button {...bindBack<HTMLButtonElement>()} className="mr-2">
              <IcNavBack size={24} className="text-gray-900" />
            </button>
            <span className="text-lg font-medium text-gray-900">{title}</span>
          </div>
          <button>
            <IcMoreHorizontal size={24} className="text-gray-900" />
          </button>
        </div>
      </div>

      {/* Chat Area */}
      <div ref={scrollRef} className="flex-1 p-4 overflow-y-auto">
        {history.map((msg, idx) => {
          const isMe = msg.senderId === 'self';
          const showTime = idx === 0
            || msg.timestamp - history[idx - 1].timestamp > 5 * 60 * 1000;
          return (
            <React.Fragment key={msg.id}>
              {showTime && (
                <div className="text-center text-xs text-gray-400 mb-4">
                        {formatMsgTime(msg.timestamp, isEnglish)}
                </div>
              )}
              <div className={`mb-4 flex items-start gap-3 ${isMe ? 'flex-row-reverse' : ''}`}>
                {isMe ? (
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-gray-200">
                    <DefaultAvatar iconSize={20} />
                  </div>
                ) : (
                  <button className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-gray-200"
                    {...(targetContactId ? bindTap<HTMLButtonElement>('contacts.profile.open', { params: { contactId: targetContactId } }) : {})}>
                    {peerAvatar ? <img src={peerAvatar} alt="" className="h-full w-full object-cover" /> : <DefaultAvatar iconSize={20} />}
                  </button>
                )}
                {msg.type === 'transfer' && msg.billId && msg.amount != null ? (
                  <TransferCard message={msg} english={isEnglish} />
                ) : (
                  <div className={`max-w-[70%] rounded-xl p-3 text-base shadow-sm ${isMe
                    ? 'rounded-tr-none bg-app-primary text-white' : 'rounded-tl-none bg-app-surface text-gray-900'}`}>
                    {msg.type === 'image' ? <ChatPhoto id={msg.screenshotId} /> : msg.content}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        })}
      </div>

      {/* Input Area */}
      <div className="bg-app-surface px-3 py-2 border-t border-app-border flex items-center gap-3 pb-safe">
        <IcMic size={24} className="text-gray-600" />
        <div className="flex-1 bg-gray-100 rounded-lg px-3 py-2">
          <input
            type="text"
            className="w-full bg-transparent outline-none text-base"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          />
        </div>
        <ChatPhotos send={shot => sendChatMessage(convId, '[图片]', shot)} />
        {inputText.trim() ? (
          <button
            data-keep-keyboard
            onPointerDown={event => event.preventDefault()}
            onClick={handleSend}
            className="bg-app-primary text-white px-3 py-1 rounded text-sm"
          >
            {s.chatpage_send}
          </button>
        ) : targetContactId ? (
          <button data-keep-keyboard onPointerDown={event => event.preventDefault()}
            {...bindTap('transfer.amount.open', { params: { contactId: targetContactId } })}>
            <IcTransfer size={24} className="text-gray-600" />
          </button>
        ) : (
          <IcAdd size={24} className="text-gray-600" />
        )}
      </div>
    </div>
  );
};
