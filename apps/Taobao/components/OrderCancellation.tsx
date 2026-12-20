import React from 'react';
import { useStrings } from '../hooks/useStrings';
import { useTaobaoGestures } from '../hooks/useTaobaoGestures';
import { useTaobaoStore } from '../state';
import { commitDraft, useDraftField } from '../working';
import { BottomSheet } from './ui';
import { strings } from '../res/strings';

const reasons = ['cancelExpensive', 'cancelWrongAddress', 'cancelNoHuabei', 'cancelNotNeeded', 'cancelOther'] as const;

export function OrderCancellation({ orderId, onCancelled }: { orderId: string; onCancelled: () => void }) {
  const s = useStrings();
  const { bindTap, back } = useTaobaoGestures();
  const cancel = useTaobaoStore(st => st.cancelOrder);
  const scope = ['orders', orderId, 'cancel'];
  const [reason, setReason] = useDraftField<string | null>(scope, 'reason', null);
  const dismiss = () => back();
  return (
    <BottomSheet title={s.cancelOrderTitle} onClose={dismiss}
      closeBinding={bindTap({ kind: 'action', id: 'orderDetail.cancel.dismiss' }, { onTrigger: dismiss })}>
      <div className="px-4 pt-1">
        <div className="bg-app-bg rounded-lg text-[12px] px-3 py-3 leading-5">{s.cancelOrderHint}</div>
        <div role="radiogroup" aria-label={s.cancelOrderTitle} className="pb-4">
          {reasons.map(key => (
            <button key={key} role="radio" aria-checked={strings[key] === reason}
              {...bindTap({ kind: 'action', id: 'orderDetail.cancel.reason' }, {
                params: { reason: strings[key] }, onTrigger: () => setReason(strings[key]),
              })}
              className="w-full h-12 flex items-center justify-between bg-transparent text-app-text text-[14px] border-none cursor-pointer"
            >
              {s[key]}
              <span aria-hidden className={`w-[17px] h-[17px] rounded-full border flex items-center justify-center text-xs ${
                reason === strings[key] ? 'bg-[#ff6500] text-white border-[#ff6500]' : 'border-[#ccc] text-transparent'
              }`}>✓</span>
            </button>
          ))}
        </div>
      </div>
      <div className="px-4 pt-3 pb-1 flex border-t border-app-border text-[15px] font-semibold">
        <button className="flex-1 h-11 text-white bg-[#ffad00] rounded-l-lg cursor-pointer border-none"
          {...bindTap({ kind: 'action', id: 'orderDetail.cancel.dismiss' }, { onTrigger: dismiss })}>
          {s.keepOrder}
        </button>
        <button className="flex-1 h-11 text-white bg-[#ff6000] rounded-r-lg cursor-pointer border-none disabled:opacity-50"
          disabled={!reason}
          {...bindTap({ kind: 'action', id: 'orderDetail.cancel.confirm' }, {
            params: { orderId },
            onTrigger: () => {
              if (!reason) return;
              commitDraft(scope, () => cancel(orderId, reason));
              dismiss();
              onCancelled();
            },
          })}>
          {s.confirmCancelOrder}
        </button>
      </div>
    </BottomSheet>
  );
}
