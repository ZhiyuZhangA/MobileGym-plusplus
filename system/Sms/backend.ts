import { createAppDrafts } from '@/os/appDrafts';
import { writeBackend } from '@/os/backendClient';
import type { DescribePage } from '@/os/backendPage';
import ContentResolver from '@/os/ContentResolver';
import { useSmsProviderStore, type SmsProviderState } from '@/os/providers/SmsProvider';
import { useSmsStore } from './state';
import { SMS_CONFIG } from './data';

type SmsState = SmsProviderState & { settings: Record<string, boolean> };

export const smsDrafts = createAppDrafts<SmsState>('sms', (scope, state) => {
  writeBackend('sms/commit', { scope, state });
});

export function applySmsState({ settings, ...inbox }: SmsState) {
  useSmsStore.setState({ settings: settings ?? { ...SMS_CONFIG.settings } });
  useSmsProviderStore.setState(inbox);
  ContentResolver.notifyChange('content://sms');
}

export function readSmsState(): SmsState {
  const { conversations, messagesByConversationId } = useSmsProviderStore.getState();
  return { conversations, messagesByConversationId, settings: useSmsStore.getState().settings };
}

export const describeSmsPage: DescribePage = (route,state) => {
  const path = route.split('?')[0];
  const menu = new URLSearchParams(route.split('?')[1]).get('contextMenu');
  const id = menu || path.match(/^\/conversation\/([^/]+)$/)?.[1];
  const thread = id && readSmsState().conversations.find(c => c.id === id);
  return {
    navigation: { panel: menu ? 'conversationMenu' : state.showAttachments ? String(state.attachmentPicker||'attachments') : undefined, page: id && !menu ? 'SmsConversation' : path === '/' ? 'SmsInbox' : path === '/new' ? 'SmsCompose' : path },
    object: thread ? { type: 'SmsConversation', identity: { id, peer: thread.phoneNumber || thread.sender } } : undefined,
  };
};
