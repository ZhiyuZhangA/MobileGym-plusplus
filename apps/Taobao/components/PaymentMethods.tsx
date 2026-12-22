import React from 'react';
import { useStrings } from '../hooks/useStrings';
import { useTaobaoGestures } from '../hooks/useTaobaoGestures';
import { byFriend, byInstallment, installmentSummary, splitInstallments, terms } from '../utils/payment';

// Store stable method values in both checkout and order snapshots.
const methods = [
  ['支付宝', 'payAlipay', '支', '#1677ff'],
  ['分期付款', 'payInstallment', '分', '#ff8300'],
  [byFriend, 'payAskFriend', '代', '#32b9ee'],
] as const;

export function PaymentMethods({ method, onSelect, orderId, amount, count = 3 }: {
  method: string; onSelect: (value: string, count?: number) => void; orderId?: string;
  amount: number; count?: number;
}) {
  const s = useStrings();
  const { bindTap } = useTaobaoGestures();
  const group = React.useRef<HTMLDivElement>(null);
  const selectedPlan = splitInstallments(amount, count);
  return (
    <div ref={group} className="bg-app-surface rounded-xl mt-2 px-3 py-1" role="radiogroup" aria-label={s.payMethodLabel}>
      {methods.map(([value, label, icon, color]) => (
        <React.Fragment key={value}>
        <button role="radio" aria-checked={method === value}
          disabled={value === byInstallment && !splitInstallments(amount).length}
          {...bindTap({ kind: 'action', id: orderId ? 'orderDetail.payMethod.select.option' : 'orderConfirm.payMethod.select.option' }, {
            params: orderId ? { method: value, orderId } : { method: value },
            onTrigger: () => {
              onSelect(value, value === byInstallment ? count : undefined);
              if (value === byInstallment) requestAnimationFrame(() => group.current?.scrollIntoView({ block: 'nearest' }));
            },
          })}
          className="w-full h-11 flex items-center gap-2.5 text-[14px] text-app-text font-medium bg-transparent border-none cursor-pointer"
        >
          <span aria-hidden className="w-5 h-5 rounded-full text-white text-xs leading-5 font-semibold" style={{backgroundColor: color}}>{icon}</span>
          <span>{s[label]}</span>
          {value === byInstallment && <span className="text-[10px] text-[#FF5000] bg-[#FFF1E8] rounded px-1">{s.installmentSubsidyText}</span>}
          <span aria-hidden className={`ml-auto w-5 h-5 flex items-center justify-center rounded-full border text-xs ${
            method === value ? 'bg-[#FF6200] border-[#FF6200] text-white' : 'border-[#CCCCCC] text-transparent'
          }`}>✓</span>
        </button>
        {method === byInstallment && value === method && <div className="pb-3">
          <div className="grid grid-cols-3 gap-2">
            {terms.map(term => {
              const plan = splitInstallments(amount, term);
              return <button key={term} disabled={!plan.length} aria-pressed={term === count}
                onClick={() => onSelect(byInstallment, term)}
                className="rounded-lg border border-gray-200 py-2 text-sm aria-pressed:border-[#ff5000] aria-pressed:bg-orange-50 aria-pressed:text-[#ff5000] disabled:opacity-40">
                <b>{term} 期</b><span className="block mt-1 text-[11px]">{plan.length ? '首期 ¥' + plan[0].toFixed(2) : '不可用'}</span>
              </button>;
            })}
          </div>
          <div className="mt-2 text-xs text-app-text-muted">{selectedPlan.length
            ? installmentSummary(selectedPlan) + ' · 免息' : '请重新选择期数'}</div>
        </div>}
        </React.Fragment>
      ))}
    </div>
  );
}
