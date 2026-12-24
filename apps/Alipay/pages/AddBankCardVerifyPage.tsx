import React from 'react';
import { usePageState } from '@/os/hooks/usePageState';
import * as TimeService from '@/os/TimeService';
import { SmsGateway } from '@/os/SmsGateway';
import type { AlipayBankCard } from '../types';

export type Challenge = { cardId: string; phone: string; code: string; sentAt: number };

export function AddBankCardVerifyPage({ challenge, card, resend, complete }: {
  challenge: Challenge; card: AlipayBankCard; resend: () => void; complete: () => void;
}) {
  const [input, setInput] = usePageState('verificationInput', '');
  const [error, setError] = usePageState('codeError', '');
  const [, refresh] = React.useReducer(n => n + 1, 0);
  React.useEffect(() => {
    const timer = window.setInterval(refresh, 1000);
    return () => window.clearInterval(timer);
  }, []);
  const remaining = Math.ceil((challenge.sentAt + 60000 - TimeService.now()) / 1000);
  const verify = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, 6);
    setInput(digits);
    setError('');
    if (digits.length !== 6) return;
    if (challenge.cardId !== card.id || challenge.phone !== card.reservedPhone ||
        !SmsGateway.canReceive(challenge.phone) || card.bound) setError('银行卡或手机号已变更，请返回重试');
    else if (TimeService.now() >= challenge.sentAt + 300000) setError('验证码已过期，请重新获取');
    else if (digits !== challenge.code) setError('验证码错误，请重新输入');
    else complete();
    setInput('');
  };
  return <div className="p-6">
    <h2 className="text-2xl font-semibold">请输入短信验证码</h2>
    <p className="mt-3 text-sm text-gray-500">已发送至 {challenge.phone.slice(0, 3)}****{challenge.phone.slice(-4)}，5 分钟内有效</p>
    <p className="my-4">{card.bankName}（{card.last4}）</p>
    <input aria-label="短信验证码" type="tel" autoComplete="off" value={input}
      className="w-full rounded-xl bg-white px-4 py-4 text-2xl tracking-[0.5em] outline-none"
      placeholder="验证码" onChange={e => verify(e.target.value)} />
    {error && <p className="mt-3 text-red-500" role="alert">{error}</p>}
    <button disabled={remaining > 0} onClick={() => { setInput(''); setError(''); resend(); }}
      className="mt-6 text-app-primary disabled:text-gray-500">{remaining > 0 ? remaining + ' 秒后可重发' : '重新获取验证码'}</button>
  </div>;
}
