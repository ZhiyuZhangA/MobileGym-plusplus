import React, { useRef } from 'react';
import { Price } from './ui';
import { useTaobaoGestures } from '../hooks/useTaobaoGestures';
import { useStrings } from '../hooks/useStrings';
import type { TaobaoStringKey } from '../res/strings';
import { PayPinCapture } from '@/os/components/PayPinCapture';
import { usePageState } from '@/os/hooks/usePageState';
import { useAlipayStore } from '@/apps/Alipay/state';

const CHANNEL_KEYS: TaobaoStringKey[] = ['payChannelBankCard', 'payChannelHuabei', 'payChannelFamilyCard'];

/**
 * 非支付宝渠道的本地模拟弹层，与收银台共用任务配置的模拟密码。
 */
export function PayPanel({
  amount, method, onSuccess, onClose,
}: {
  amount: number;
  method: string;
  onSuccess: () => void;
  onClose: () => void;
}) {
  const { bindTap } = useTaobaoGestures();
  const s = useStrings();
  const [digits, setDigits] = usePageState('payDigits', '');
  const expected = useAlipayStore(st => st.userInfo.paymentPassword);
  const [failedInput, setFailedInput] = usePageState<string | undefined>('failedInput', undefined);
  const [channel, setChannel] = usePageState('payChannel', 0);
  const channels = CHANNEL_KEYS.map((k) => s[k]);
  const doneRef = useRef(false);

  const apply = (next: string) => {
    const clipped = next.replace(/\D/g, '').slice(0, 6);
    const wrong = clipped.length === 6 && clipped !== expected;
    setFailedInput(wrong ? clipped : undefined);
    setDigits(wrong ? '' : clipped);
    if (clipped.length === 6 && !wrong && !doneRef.current) {
      doneRef.current = true;
      onSuccess();
    }
  };

  const press = (d: string) => apply(digits + d);

  return (
    <div className="absolute inset-0 z-40">
      <div className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="absolute left-0 right-0 bottom-0 bg-app-surface rounded-t-2xl" data-keep-keyboard>
        <PayPinCapture value={digits} onChange={apply} />
        <div className="relative pt-4 pb-2 text-center">
          <button
            {...bindTap({ kind: 'action', id: 'pay.panel.close' }, { onTrigger: onClose })}
            className="absolute left-3 top-3 w-7 h-7 rounded-full bg-[#F5F5F5] text-app-text-muted border-none cursor-pointer"
          >
            ✕
          </button>
          <div className="text-[15px] font-semibold">{s.enterPayPasswordTitle}</div>
          <div className="mt-2"><Price value={amount} size="l" /></div>
          <div className="text-[13px] text-app-text-muted mt-1">{method}</div>
        </div>

        {/* 渠道 */}
        <div className="px-6">
          {channels.map((c, i) => (
            <button
              key={c}
              {...bindTap({ kind: 'action', id: 'pay.channel.select.option' }, {
                params: { channel: c }, onTrigger: () => setChannel(i),
              })}
              className="w-full flex items-center justify-between h-9 bg-transparent border-none cursor-pointer text-[13px]"
            >
              <span className="text-app-text">{c}</span>
              {channel === i && <span className="text-[#1677FF]">✓</span>}
            </button>
          ))}
        </div>

        {/* 密码格 */}
        <div className="flex justify-center gap-2 mt-2 px-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <span
              key={i}
              className={`w-11 h-11 rounded-lg border flex items-center justify-center text-[20px] ${
                i === digits.length ? 'border-[#1677FF]' : 'border-[#E5E5E5]'
              }`}
            >
              {i < digits.length ? '●' : ''}
            </span>
          ))}
        </div>

        {failedInput && <div className="text-center text-red-500 text-sm" role="alert">支付密码不正确</div>}
        {/* 数字键盘 */}
        <div
          {...bindTap({ kind: 'action', id: 'pay.password.input' }, { onTrigger: () => {} })}
          className="grid grid-cols-3 gap-px bg-[#E5E5E5] mt-4"
        >
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k, i) => (
            <button
              key={i}
              disabled={k === ''}
              onClick={() => {
                if (k === '⌫') setDigits((d) => d.slice(0, -1));
                else if (k) press(k);
              }}
              className="h-12 bg-app-surface text-[20px] font-medium border-none cursor-pointer active:bg-[#F5F5F5] disabled:bg-[#FAFAFA]"
            >
              {k}
            </button>
          ))}
        </div>
        <div className="h-4 bg-app-surface" />
      </div>
    </div>
  );
}
