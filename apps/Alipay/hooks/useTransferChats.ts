import { useMemo } from 'react';
import { useAlipayStore } from '../state';
import { useLocale } from '../locale';
import { ALIPAY_CONFIG } from '../data';
import type { ChatMessage } from '../types';

// Older bundled snapshots lack the explicit links. Only match known fixture IDs.
const seededPeers = new Map(ALIPAY_CONFIG.transferRecords.map(r => [r.id, r.recipientId]));
const seededLinks = new Map((Object.values(ALIPAY_CONFIG.chatHistory).flat() as ChatMessage[])
  .filter(m => 'billId' in m).map(m => [m.id, m.billId]));

// A successful bill owns one card. The optional “通知TA” text is a separate reminder.
// Materialize neither into the store when viewing or restoring a conversation.
export function useTransferChats() {
  const conversations = useAlipayStore(s => s.conversations);
  const history = useAlipayStore(s => s.chatHistory);
  const contacts = useAlipayStore(s => s.contacts);
  const records = useAlipayStore(s => s.transferRecords);
  const english = useLocale() === 'en';

  return useMemo(() => {
    const threads = new Map(conversations.map(c => [c.id, c]));
    const chatHistory = { ...history };
    const changed = new Set<string>();
    const people = new Map(contacts.map(c => [String(c.id), c]));
    for (const bill of [...records].reverse()) {
      const peer = bill.recipientId ?? seededPeers.get(bill.id);
      if (!peer || bill.kind !== 'transfer' || !bill.delta) continue;
      const id = 'conv_p_' + peer;
      const contact = people.get(peer);
      if (!threads.has(id)) {
        if (!contact) continue;
        threads.set(id, { id, kind: 'person', contactId: peer, name: contact.name,
          avatar: contact.avatar, lastReadAt: 0, lastContent: '', lastTimestamp: 0 });
      }
      if (!changed.has(id)) {
        chatHistory[id] = [...(history[id] ?? [])];
        changed.add(id);
      }
      const messages = chatHistory[id];
      const index = messages.findIndex(m => (m.billId ?? seededLinks.get(m.id)) === bill.id);
      const prior = messages[index];
      const amount = Math.abs(bill.delta);
      const incoming = bill.delta > 0;
      const label = english ? (incoming ? '[Transfer] Received' : '[Transfer] Sent')
        : (incoming ? '[转账] 收到' : '[转账] 转出');
      const card: ChatMessage = {
        id: prior?.id ?? 'transfer_' + bill.id, billId: bill.id, type: 'transfer',
        timestamp: prior?.timestamp ?? bill.timestamp, senderId: incoming ? peer : 'self',
        amount, note: bill.transferNote || bill.note, content: label + ' ¥' + amount.toFixed(2),
      };
      if (prior) messages[index] = card;
      else messages.push(card);
      if (bill.notification) messages.push({ ...bill.notification, type: 'text' });
    }
    for (const id of changed) {
      const latest = chatHistory[id].sort((a, b) => a.timestamp - b.timestamp).at(-1)!;
      const thread = threads.get(id)!;
      if (latest.timestamp >= thread.lastTimestamp) {
        threads.set(id, { ...thread, lastContent: latest.content, lastTimestamp: latest.timestamp });
      }
    }
    return { conversations: [...threads.values()], chatHistory };
  }, [conversations, history, contacts, records, english]);
}
