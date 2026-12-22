import { useMemo } from 'react';
import { useAlipayStore } from '../state';

// The bill owns its notification. Reading a restored wallet must never resend it.
export function useTransferChats() {
  const conversations = useAlipayStore(s => s.conversations);
  const history = useAlipayStore(s => s.chatHistory);
  const contacts = useAlipayStore(s => s.contacts);
  const records = useAlipayStore(s => s.transferRecords);

  return useMemo(() => {
    const threads = new Map(conversations.map(c => [c.id, c]));
    const chatHistory = { ...history };
    for (const { recipientId, notification } of [...records].reverse()) {
      if (!recipientId || !notification) continue;
      const id = 'conv_p_' + recipientId;
      const previous = threads.get(id);
      const contact = contacts.find(c => String(c.id) === recipientId);
      if (!previous && !contact) continue;
      const messages = [...(chatHistory[id] ?? []), notification];
      chatHistory[id] = messages.sort((a, b) => a.timestamp - b.timestamp);
      if (previous && previous.lastTimestamp > notification.timestamp) continue;
      threads.set(id, {
        ...(previous ?? {
          id, kind: 'person' as const, contactId: recipientId, name: contact!.name,
          avatar: contact!.avatar, lastReadAt: notification.timestamp,
        }),
        lastContent: notification.content, lastTimestamp: notification.timestamp,
      });
    }
    return { conversations: [...threads.values()], chatHistory };
  }, [conversations, history, contacts, records]);
}
