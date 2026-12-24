import { receiveIncomingSms } from './SmsProvider';
import type { SmsVerification } from '../../system/Sms/types';
import BroadcastBus from '../BroadcastBus';

let unregisterSmsReceiver: (() => void) | null = null;

function registerSmsReceiverBootstrap(): void {
  unregisterSmsReceiver?.();
  unregisterSmsReceiver = BroadcastBus.registerReceiver('android.provider.Telephony.SMS_RECEIVED', (intent) => {
    const from = String(intent?.extras?.from ?? '').trim();
    const body = String(intent?.extras?.body ?? '').trim();
    if (!from || !body) return;
    receiveIncomingSms(from, body, intent.extras?.verification as SmsVerification | undefined);
  });
}

registerSmsReceiverBootstrap();

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    unregisterSmsReceiver?.();
    unregisterSmsReceiver = null;
  });
}
