import React from 'react';
import { useStrings } from '../hooks/useStrings';
import { useTaobaoGestures } from '../hooks/useTaobaoGestures';

// Store stable method values in both checkout and order snapshots.
const methods = [
  ['支付宝', 'payAlipay', '支', '#1677ff'],
  ['分期付款', 'payInstallment', '分', '#ff8300'],
  ['花呗分期', 'payHuabeiInstallment', '花', '#179de8'],
  ['找朋友帮忙付', 'payAskFriend', '代', '#32b9ee'],
] as const;

export function PaymentMethods({ method, onSelect, orderId }: {
  method: string; onSelect: (value: string) => void; orderId?: string;
}) {
  const s = useStrings();
  const { bindTap } = useTaobaoGestures();
  return (
    <div className="bg-app-surface rounded-xl mt-2 px-3 py-1" role="radiogroup" aria-label={s.payMethodLabel}>
      {methods.map(([value, label, icon, color]) => (
        <button key={value} role="radio" aria-checked={method === value}
          {...bindTap({ kind: 'action', id: orderId ? 'orderDetail.payMethod.select.option' : 'orderConfirm.payMethod.select.option' }, {
            params: orderId ? { method: value, orderId } : { method: value },
            onTrigger: () => onSelect(value),
          })}
          className="w-full h-11 flex items-center gap-2.5 text-[14px] text-app-text font-medium bg-transparent border-none cursor-pointer"
        >
          <span aria-hidden className="w-5 h-5 rounded-full text-white text-xs leading-5 font-semibold" style={{backgroundColor: color}}>{icon}</span>
          {s[label]}
          {value === '分期付款' && <span className="text-[10px] text-[#FF5000] bg-[#FFF1E8] rounded px-1">{s.installmentSubsidyText}</span>}
          <span aria-hidden className={`ml-auto w-5 h-5 flex items-center justify-center rounded-full border text-xs ${
            method === value ? 'bg-[#FF6200] border-[#FF6200] text-white' : 'border-[#CCCCCC] text-transparent'
          }`}>✓</span>
        </button>
      ))}
    </div>
  );
}
