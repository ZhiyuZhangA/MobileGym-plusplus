import { useActivityResult } from '@/os/hooks/useActivityResult';
import { useActivityContext } from '@/os/ActivityContext';
import { expectReturnRoute } from '@/os/backendPage';
import type { ActivityResult, IntentPayload } from '@/os/types/manifest';
import { useStrings } from './useStrings';
import { useTaobaoGestures } from './useTaobaoGestures';
import { useTaobaoStore } from '../state';
import { byFriend, byInstallment } from '../utils/payment';

export function useOrderPayment(fromCheckout: boolean) {
  const { activityId } = useActivityContext();
  const { go } = useTaobaoGestures();
  const s = useStrings();
  const markOrderPaid = useTaobaoStore(st => st.markOrderPaid);
  const finish = (orderId: string) => {
    if (markOrderPaid(orderId, fromCheckout)) go('pay.success-open', { orderId });
  };
  const leave = (orderId: string) => {
    if (!fromCheckout) return;
    useTaobaoStore.setState({ checkout: null });
    expectReturnRoute(activityId, '/orders/' + orderId);
    go('pay.pending-open', { orderId });
  };
  // Restored cashiers return the original order ID in the intent.
  const onResult = (result: ActivityResult, intent: IntentPayload) => {
    const id = intent.data?.orderId;
    if (typeof id !== 'string') return;
    const order = useTaobaoStore.getState().orders.find(o => o.id === id);
    if (result.resultCode === 'OK') {
      if (order?.status === 'pendingShip' && order.tradeNo === result.data?.tradeNo) {
        expectReturnRoute(activityId, '/order/success/' + id);
        go('pay.success-open', { orderId: id });
      } else if (order?.status === 'pendingPayment' && result.data?.standalone) {
        finish(id);
      }
    } else if (order?.status === 'pendingPayment') leave(id);
  };
  useActivityResult('ACTION_PAY', onResult);

  const start = (orderId: string, openLocalPanel: () => void) => {
    const order = useTaobaoStore.getState().orders.find(o => o.id === orderId);
    if (order?.status !== 'pendingPayment') return;
    if (order.payMethod === byFriend) {
      go(order.friendPay ? 'friend.wait' : 'friend.order', { orderId });
      return;
    }
    if ((order.payMethod ?? '支付宝') === '支付宝' || order.payMethod === byInstallment) {
      const intent = {
        action: 'ACTION_PAY', scheme: 'alipays',
        data: { amount: order.installments?.[0] ?? order.paidAmount, orderId, merchantName: '淘宝', fromCheckout,
          ...(order.installments && { installmentCount: order.installments.length, total: order.paidAmount }),
          subject: order.lines.map(line => line.title).join('、') || s.orderConfirmTitle },
      };
      if (window.__OS__?.startActivityForResult?.('alipay', intent, result => onResult(result, intent))) return;
      onResult({ resultCode: 'FAILED' }, intent);
      return;
    }
    openLocalPanel();
  };
  return { start, finish, leave };
}
