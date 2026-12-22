import { useMemo } from 'react';
import { useContactsProviderStore } from '@/os/providers/ContactsProvider';

export function useShareContacts() {
  const contacts = useContactsProviderStore(state => state.contacts);
  return useMemo(() => {
    const seen = new Set<string>();
    return contacts.flatMap(contact => {
      // One Taobao account per mobile number. Prefer the primary mobile, skip service numbers.
      const numbers = contact.phones.map(p => ({
        primary: p.isPrimary,
        phone: p.number.replace(/\D/g, '').replace(/^86(?=\d{11}$)/, ''),
      })).filter(p => /^\d{11}$/.test(p.phone));
      const phone = (numbers.find(p => p.primary) ?? numbers[0])?.phone;
      if (!phone || seen.has(phone)) return [];
      seen.add(phone);
      return [{ phone, name: contact.displayName || phone, color: contact.avatarColor, avatar: contact.avatarUri }];
    });
  }, [contacts]);
}
