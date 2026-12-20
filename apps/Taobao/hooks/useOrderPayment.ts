import { useActivityResult } from '@/os/hooks/useActivityResult';
import type { ActivityResult, IntentPayload } from '@/os/types/manifest';
import { useStrings } from './useStrings';
import { useTaobaoGestures } from './useTaobaoGestures';
import { useTaobaoStore } from '../state';

export function useOrderPayment(fromCheckout: boolean) {
  const { go } = useTaobaoGestures();
  const s = useStrings();
  const markOrderPaid = useTaobaoStore(st => st.markOrderPaid);
  const finish = (orderId: string) => {
    if (markOrderPaid(orderId, fromCheckout)) go('pay.success-open', { orderId });
  };
  // Restored cashiers return the original order ID in the intent.
  const onResult = (result: ActivityResult, intent: IntentPayload) => {
    const id = intent.data?.orderId;
    if (result.resultCode === 'OK' && typeof id === 'string') finish(id);
  };
  useActivityResult('ACTION_PAY', onResult);

  const start = (orderId: string, openLocalPanel: () => void) => {
    const order = useTaobaoStore.getState().orders.find(o => o.id === orderId);
    if (order?.status !== 'pendingPayment') return;
    if ((order.payMethod ?? '支付宝') === '支付宝') {
      const intent = {
        action: 'ACTION_PAY', scheme: 'alipays',
        data: { amount: order.paidAmount, orderId, merchantName: '淘宝', subject: s.orderConfirmTitle },
      };
      if (window.__OS__?.startActivityForResult?.('alipay', intent, result => onResult(result, intent))) return;
    }
    openLocalPanel();
  };
  return { start, finish };
}
