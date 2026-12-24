import React from 'react';
import { useNavigate } from 'react-router-dom';
import { usePageState } from '@/os/hooks/usePageState';
import BackDispatcher from '@/os/BackDispatcher';
import { SmsGateway } from '@/os/SmsGateway';
import * as TimeService from '@/os/TimeService';
import { BANK_OPTIONS } from '../constants';
import { useAlipayStore } from '../state';
import type { AlipayBankCard } from '../types';
import { IcNavBack, IcNavForward } from '../res/icons';
import { AddBankCardVerifyPage, type Challenge } from './AddBankCardVerifyPage';

const clean = (s: string) => s.replace(/储蓄卡|信用卡|借记卡/g, '');
const bankName = (c: AlipayBankCard) => BANK_OPTIONS.find(b =>
  c.bankCode ? b.id === c.bankCode : b.bankName === clean(c.bankName) || b.bankName === '中国' + clean(c.bankName)
)?.bankName ?? clean(c.bankName);

export function AddBankCardPage({ close }: { close?: (card?: AlipayBankCard) => void }) {
  const navigate = useNavigate();
  const { bankCards, setCardBound } = useAlipayStore();
  const [stage, setStep] = usePageState('bindingStep', '');
  const step = stage || 'select';
  const [bank, setBank] = usePageState('bankChoice', '');
  const [number, setNumber] = usePageState('cardNumber', '');
  const [phone, setPhone] = usePageState('reservedPhone', '');
  const [, setLabel] = usePageState('cardLabel', '');
  const [cardId, setCardId] = usePageState('bindingCardId', '');
  const [error, setError] = usePageState('bindingError', '');
  const [challenge, setChallenge] = usePageState<Challenge | null>('challenge', null);
  const card = bankCards.find(c => c.id === cardId);
  const banks = [...new Set([...BANK_OPTIONS.map(b => b.bankName), ...bankCards.map(bankName)])];
  const matches = bankCards.filter(c => bankName(c) === bank);
  const candidates = matches.filter(c => !c.bound);
  const finish = () => close ? close(step === 'done' ? card : undefined) : navigate(-1);
  const back = () => {
    setError('');
    if (step === 'done' || step === 'select') return finish();
    if (step === 'verify') { setChallenge(null); setStep('phone'); return; }
    setPhone('');
    setCardId('');
    setLabel('');
    if (step === 'phone' && !number) setStep('cards');
    else { setStep(''); setBank(''); }
  };
  React.useEffect(() => BackDispatcher.register('alipay.bind', () => {
    if (window.__OS__?.state.activeAppId !== 'alipay') return false;
    back();
    return true;
  }, 800));
  const choose = (c?: AlipayBankCard) => {
    if (!c) return setError('未查询到该银行卡，请核对卡号');
    if (c.bound) return setError('该银行卡已绑定');
    setBank(bankName(c));
    setCardId(c.id);
    setLabel(c.bankName + '(' + c.last4 + ')');
    setStep('phone');
    setError('');
  };
  const send = () => {
    if (!card || card.bound) return setError('请重新选择银行卡');
    if (!/^1[0-9]{10}$/.test(phone) || phone !== card.reservedPhone) return setError('与银行预留手机号不一致');
    if (!SmsGateway.canReceive(phone)) return setError('该号码不属于本机，无法接收验证码');
    const { code } = SmsGateway.sendVerificationCode({
      from: bank, template: '【{app}】尾号' + card.last4 + '绑卡验证码：{code}，5分钟内有效',
      verification: { sourceApp: 'alipay', purpose: 'bindCard', recipient: phone, cardLast4: card.last4 },
    });
    setChallenge({ phone, code, cardId, sentAt: TimeService.now() });
    setError('');
    setStep('verify');
  };
  const primary = 'mt-5 w-full rounded-xl bg-app-primary py-3 font-medium text-white disabled:opacity-40';
  const field = 'w-full rounded-xl bg-white px-4 py-4 text-lg outline-none';
  return <div className="fixed inset-0 z-[220] flex flex-col bg-[#f5f7fa] pt-10 text-gray-900">
    <header className="relative flex h-14 shrink-0 items-center justify-center bg-white font-semibold">
      <button aria-label="返回" className="absolute left-3 p-2" onClick={back}><IcNavBack size={22}/></button>
      {step === 'verify' ? '验证手机号' : '添加银行卡'}
    </header>
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      {step === 'select' && <>
        <div className="mb-3 text-sm text-gray-500">输入本人银行卡号</div>
        <input aria-label="银行卡号" placeholder="请输入银行卡号" className={field} inputMode="numeric"
          value={number} onChange={e => { setNumber(e.target.value.replace(/\D/g, '').slice(0, 19)); setError(''); }} />
        <button className={primary} disabled={number.length < 16} onClick={() => choose(bankCards.find(c => c.cardNumber === number))}>下一步</button>
        {error && <div role="alert" className="mt-3 text-red-500">{error}</div>}
        <div className="my-4 text-sm text-gray-500">或选择银行快捷绑卡</div>
        <div className="rounded-2xl bg-white px-4">{banks.map(name =>
          <button key={name} onClick={() => { setNumber(''); setError(''); setBank(name); setStep('cards'); }}
            className="flex w-full items-center gap-3 border-b border-gray-100 py-4 text-left">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-blue-50 font-bold text-app-primary">{name.replace(/^中国(?=..银行)/,'')[0]}</span>
            <span className="flex-1">{name}</span><IcNavForward size={16} className="text-gray-400" />
          </button>)}</div>
      </>}
      {step === 'cards' && <>
        <h2 className="my-4 text-xl font-semibold">{bank}</h2>
        {candidates.map(c => <button key={c.id} className="mb-3 flex w-full items-center justify-between rounded-xl bg-white p-4"
          onClick={() => choose(c)}>{c.bankName}（{c.last4}）<IcNavForward size={18} /></button>)}
        {!candidates.length && <p role="alert">{matches.length ? '该行银行卡已全部绑定' : '未查询到可签约的银行卡'}</p>}
      </>}
      {step === 'phone' && card && <>
        <div className="my-5 rounded-xl bg-white p-5">
          <div className="font-semibold">{card.bankName}（{card.last4}）</div>
          <p className="mt-2 text-sm text-gray-500">持卡人　{card.holderName}</p>
        </div>
        <input aria-label="银行预留手机号" type="tel" placeholder="请输入银行预留手机号" className={field}
          value={phone} onChange={e => { setPhone(e.target.value.replace(/\D/g, '').slice(0, 11)); setError(''); }} />
        <button className={primary} disabled={phone.length !== 11} onClick={send}>获取验证码</button>
      </>}
      {step === 'verify' && challenge && card && <AddBankCardVerifyPage challenge={challenge} card={card} resend={send}
        complete={() => { setCardBound(card.id, true); setChallenge(null); setStep('done'); }} />}
      {step === 'done' && card && <div className="pt-16 text-center">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-app-primary text-3xl text-white">✓</span>
        <h2 className="my-5 text-xl font-semibold">添加成功</h2>{card.bankName}（{card.last4}）
        <button className={primary} onClick={finish}>完成</button>
      </div>}
      {step !== 'select' && error && <p role="alert" className="mt-3 text-red-500">{error}</p>}
    </div>
  </div>;
}
