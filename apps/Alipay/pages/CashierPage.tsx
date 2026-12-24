import React, { useState, useEffect } from 'react';
import { backendWritten, callBackend, getPhoneId, submitPayment } from '@/os/backendClient';
import { captureClock } from '@/os/backendSystem';
import { refreshData } from '@/os/backend';
import { useSearchParams } from 'react-router-dom';
import { IcClose, IcDelete } from '../res/icons';
import { useAlipayStore } from '../state';
import { useAlipayGestures } from '../hooks/useAlipayGestures';
import { now } from '@/os/TimeService';
import type { ActivityResult } from '@/os/types/manifest';
import { useActivityContext } from '@/os/ActivityContext';
import { useLocale } from '@/apps/Alipay/locale';
import { useAlipayStrings } from '../hooks/useAlipayStrings';
import { localizeBankName } from '../utils/localizeBankName';
import { AddBankCardPage } from './AddBankCardPage';
import type { AlipayUserInfo } from '../types';
import { PayPinCapture } from '@/os/components/PayPinCapture';
import { usePageState } from '@/os/hooks/usePageState';

export function getCashierExpectedPassword(userInfo: Pick<AlipayUserInfo, 'paymentPassword'> | null | undefined): string {
  return String(userInfo?.paymentPassword ?? '');
}

export const CashierPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const recordTransfer = useAlipayStore(s => s.recordTransfer);
  const huabei = useAlipayStore(s => s.huabei);
  const yuebao = useAlipayStore(s => s.yuebao);
  const bankCards = useAlipayStore(s => s.bankCards);
  const balance = useAlipayStore(s => s.balance);
  const userInfo = useAlipayStore(s => s.userInfo);
  const s = useAlipayStrings();
  const { bindTap, back } = useAlipayGestures();
  const { activityId } = useActivityContext();
  const locale = useLocale();
  const isEnglish = locale === 'en';
  const isPasswordModalVisible = searchParams.get('modal') === 'password';
  const [cancelDialogOpen, setCancelDialogOpen] = usePageState('cancelDialogOpen', false);
  const [password, setPassword] = usePageState('password', '');
  const [, setFailedInput] = usePageState<string | undefined>('failedInput', undefined);
  const [error, setError] = usePageState('error', '');
  const [busy, setBusy] = useState(false);

  const os = window.__OS__;
  const intentPayload =
    (os?.getIntentPayload?.(activityId) ?? os?.getIntentPayload?.('alipay')) as { data?: Record<string, any> } | null;
  const intentData = intentPayload?.data;
  const amount = intentData?.amount != null ? String(intentData.amount) : '0';
  const merchantName = intentData?.merchantName ?? s.cashier_merchant_fallback;
  const subject = intentData?.subject ?? '';
  const orderId = intentData?.orderId ?? undefined;
  const payable = Number(amount) || 0;

  const [binding, setBinding] = usePageState('binding', false);
  const cards = bankCards.filter(c => c.bound).map(c => ({
    id: c.id, name: localizeBankName(c.bankName, isEnglish) + '(' + c.last4 + ')',
    icon: '银', funds: c.available, color: '#1666ad',
  }));
  const tools = [
    { id: 'balance', name: s.account_balance, icon: '支', funds: balance.total, color: '#1677FF' },
    { id: 'yuebao', name: s.cashier_yuebao, icon: '余', funds: yuebao, color: '#FF6E30' },
  ];
  const credit = [{ id: 'huabei', name: s.huabei, icon: '花', funds: huabei, color: '#1677FF' }];
  const methods = [...cards, ...tools, ...credit];
  const enough = (m: typeof methods[number]) =>
    payable > 0 && Math.round(m.funds * 100) >= Math.round(payable * 100);
  const [selectedMethodId, setSelectedMethodId] = usePageState('selectedMethodId', methods.find(enough)?.id ?? '');
  const selected = methods.find(m => m.id === selectedMethodId && enough(m));
  const messages: Record<string, string> = {
    WRONG_PASSWORD: s.incorrect_payment_password,
    INSUFFICIENT: s.cashier_insufficient_balance,
    INVALID_AMOUNT: s.cashier_invalid_amount,
    EXPIRED: isEnglish ? 'Order expired' : '订单已超时，请重新下单',
    NETWORK: isEnglish ? 'Check payment status and retry' : '支付结果未确认，请重试',
  };

  const returnResult = (result: ActivityResult) => {
    if ((os?.getIntentPayload?.(activityId) ?? os?.getIntentPayload?.('alipay')) && os?.setResult) {
      os.setResult(result);
    } else {
      back();
    }
  };

  const handleClose = () => {
      setCancelDialogOpen(true);
  };

  const handleConfirmCancel = () => {
    setCancelDialogOpen(false);
    returnResult({ resultCode: 'CANCELED' });
  };

  const handleContinuePay = () => {
    setCancelDialogOpen(false);
  };

  const rejectPin = (pin: string) => {
    setFailedInput(pin);
    setPassword('');
    setError('WRONG_PASSWORD');
  };

  const pay = async (pin: string) => {
    if (!selected) return;
    setBusy(true);
    try {
      const travel = merchantName === '携程旅行';
      if (getPhoneId() && (merchantName === '淘宝' || travel)) {
        captureClock();
        await backendWritten();
        const result = await callBackend('PUT', travel ? 'alipay/ctrip/pay' : 'alipay/pay', {
          orderId, amount: payable, methodId: selected.id, password: pin,
          fromCheckout: intentData?.fromCheckout ?? false,
        });
        await refreshData(['alipay', travel ? 'ctrip' : 'taobao']);
        if (result.error) {
          if (result.error === 'WRONG_PASSWORD') rejectPin(pin);
          else setError(result.error);
          return;
        }
        returnResult({ resultCode: 'OK', data: { tradeNo: result.tradeNo,
          paymentMethod: selected.name, amount: payable, mockInput: pin, inputLength: pin.length } });
      } else {
        // Standalone MobileGym and callers without a Taobao order.
        recordTransfer({ counterpartyName: merchantName, delta: -payable, methodId: selected.id,
          orderId, subject, kind: 'payment', paymentMethod: selected.name });
        returnResult({ resultCode: 'OK', data: { tradeNo: 'T' + now(), standalone: true } });
      }
    } catch {
      setError('NETWORK');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!isPasswordModalVisible) {
      setPassword('');
      setFailedInput(undefined);
      setError('');
    }
  }, [isPasswordModalVisible]);

  // Submit only on a new input event. Restoring a failed six-digit attempt never pays.
  const input = (digits: string) => {
    if (busy) return;
    if (digits.length === 6 && digits !== getCashierExpectedPassword(userInfo)) {
      rejectPin(digits);
      return;
    }
    setFailedInput(undefined);
    setPassword(digits);
    setError('');
    if (digits.length !== 6) return;
    if (!selected) {
      setError('INSUFFICIENT');
    } else {
      submitPayment(() => pay(digits));
    }
  };
  const handleNumberClick = (num: string) => input(error ? num : (password + num).slice(0, 6));
  const handleDelete = () => { if (password) input(password.slice(0, -1)); };

  const CheckIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#1677FF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );

  const group = (title: string, rows: typeof methods, add = false) => (
    <section className="mt-3 rounded-2xl bg-white p-2">
      <h3 className="px-2 pb-1 pt-1 text-sm text-gray-500">{title}</h3>
      {rows.map(method => (
        <button key={method.id} data-method={method.id} disabled={!enough(method)}
          aria-pressed={selected?.id === method.id}
          className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left aria-pressed:bg-blue-50 disabled:opacity-50 disabled:grayscale"
          onClick={() => setSelectedMethodId(method.id)}>
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold text-white"
            style={{ backgroundColor: method.color }}>{method.icon}</span>
          <span className="flex-1 text-[15px] font-medium text-gray-900"><span>{method.name}</span>
            <span className="block text-xs font-normal text-gray-500">
              {!enough(method) && (method.id === 'huabei' && !isEnglish ? '额度不足 · ' : s.cashier_insufficient_balance + ' · ')}
              {isEnglish ? 'Available' : '可用'} ¥{method.funds.toFixed(2)}
            </span>
          </span>
          {selected?.id === method.id && <CheckIcon />}
        </button>
      ))}
      {add && <button onClick={() => setBinding(true)} className="flex w-full items-center gap-3 px-2 py-3 text-left font-medium">
        <span className="w-6 text-center text-xl text-app-primary">＋</span>
        <span>{isEnglish ? 'Add a bank card' : '添加银行卡'}</span><span className="ml-auto text-gray-400">›</span>
      </button>}
    </section>
  );

  if (binding) return <AddBankCardPage close={card => {
    setBinding(false);
    if (card && Math.round(card.available * 100) >= Math.round(payable * 100)) setSelectedMethodId(card.id);
  }} />;
  return (
    <div className="flex h-full w-full flex-col justify-end bg-[#232d42] text-gray-900">
      {/* Cancel confirmation dialog */}
      {cancelDialogOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/40">
          <div className="bg-white rounded-2xl w-[280px] overflow-hidden px-6 pt-6 pb-5">
            <div className="text-center">
              <div className="text-[17px] font-semibold text-gray-900">{s.cashier_cancel_title}</div>
              <div className="text-[14px] text-gray-500 mt-2 leading-relaxed">{s.cashier_cancel_hint}</div>
            </div>
            <div className="flex gap-3 mt-5">
              <button
                className="flex-1 py-2.5 rounded-full border border-[#1677FF] text-[#1677FF] text-[15px] font-medium active:bg-blue-50"
                onClick={handleConfirmCancel}
              >
                {s.cashier_abandon}
              </button>
              <button
                className="flex-1 py-2.5 rounded-full bg-[#1677FF] text-white text-[15px] font-medium active:bg-[#1266D9]"
                onClick={handleContinuePay}
              >
                {s.cashier_continue}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className={`flex min-h-0 flex-col overflow-hidden rounded-t-[28px] bg-gradient-to-b from-[#e9f4ff] to-[#f6f7fa] ${isPasswordModalVisible ? 'max-h-[94%]' : 'h-[93%]'}`}>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-2 pt-3">
          <div className="relative flex h-8 items-center justify-center text-sm">
            <button disabled={busy} aria-label={isEnglish ? 'Close' : '关闭收银台'} onClick={handleClose} className="absolute left-0 p-1">
              <IcClose size={22} />
            </button>
            {isPasswordModalVisible ? s.enter_payment_password : merchantName}
          </div>
          <div className="my-3 text-center text-[42px] font-semibold leading-tight">
            <span className="mr-1 text-2xl">¥</span>{payable.toFixed(2)}
          </div>
          {intentData?.installmentCount && <div className="text-center text-sm text-blue-600">
            第 1 / {intentData.installmentCount} 期 · 订单总额 ¥{Number(intentData.total).toFixed(2)}
          </div>}
          {subject && <div className="my-4 flex items-center gap-4 text-sm">
            <span className="shrink-0 text-gray-500">{isEnglish ? 'Item' : '商品'}</span>
            <span className="truncate font-medium">{subject}</span>
          </div>}
          {isPasswordModalVisible ? (
            <button onClick={() => back()} disabled={busy} className="w-full rounded-2xl bg-white p-2 text-left">
              <span className="flex items-center justify-between rounded-xl bg-blue-50 px-4 py-4 font-medium">
                {selected?.name ?? s.cashier_insufficient_balance}<CheckIcon/>
              </span>
              <span className="mt-2 block text-center text-xs text-gray-500"><span>{isEnglish ? 'Change' : '更换方式'}</span> ﹀</span>
            </button>
          ) : <>
            {group(isEnglish ? 'BankCard' : '银行卡', cards, true)}
            {group(isEnglish ? 'Payment tools' : '支付工具', tools)}
            {group(isEnglish ? 'Credit Loan' : '信用支付', credit)}
          </>}

          {/* Password dots (only visible when modal is open) */}
          {isPasswordModalVisible && (
            <div className="mt-8" data-keep-keyboard>
              <PayPinCapture boxed value={password} onChange={input} />
              {/* Error message space */}
              <div className="h-6 mt-1 flex items-center justify-center">
                {error && <span role="alert" className="text-[#FF3B30] text-sm">
                  {messages[error] ?? (isEnglish ? 'Payment unavailable' : '当前订单无法支付')}
                </span>}
                {busy && <span>{isEnglish ? 'Paying…' : '支付中…'}</span>}
              </div>
            </div>
          )}
        </div>

        {/* Bottom Area */}
        {!isPasswordModalVisible ? (
          <div className="flex-shrink-0 px-12 pb-5 pt-2">
            <button
              disabled={!selected}
              className="w-full py-3.5 rounded-full bg-[#1677FF] text-white font-medium text-[16px] active:bg-[#1266D9] disabled:bg-gray-300"
              {...(selected ? bindTap<HTMLButtonElement>('cashier.password.open') : {})}
            >
              {selected ? s.confirm_pay : s.cashier_insufficient_balance}
            </button>
            <div className="text-[11px] text-[#CCC] text-center mt-3">
              {s.cashier_provider}
            </div>
          </div>
        ) : (
          <div
            className="bg-white border-t border-[#E0E0E0]"
            style={{ paddingBottom: 'max(16px, env(safe-area-inset-bottom, 0px))' }}
          >
            {[[1,2,3],[4,5,6],[7,8,9]].map((row, ri) => (
              <div key={ri} className="flex border-b border-[#E0E0E0]">
                {row.map((num, ci) => (
                  <button
                    key={num}
                    {...bindTap<HTMLButtonElement>(
                      { kind: 'action', id: 'cashierPassword.keypad.press' },
                      { params: { digit: String(num) }, onTrigger: () => handleNumberClick(num.toString()) },
                    )}
                    className={`flex-1 h-[52px] text-[22px] font-medium text-gray-900 active:bg-[#E8E8E8] ${ci < 2 ? 'border-r border-[#E0E0E0]' : ''}`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            ))}
            <div className="flex">
              <div className="flex-1 h-[52px] border-r border-[#E0E0E0]" />
              <button
                {...bindTap<HTMLButtonElement>(
                  { kind: 'action', id: 'cashierPassword.keypad.press' },
                  { params: { digit: '0' }, onTrigger: () => handleNumberClick('0') },
                )}
                className="flex-1 h-[52px] text-[22px] font-medium text-gray-900 active:bg-[#E8E8E8] border-r border-[#E0E0E0]"
              >
                0
              </button>
              <button
                {...bindTap<HTMLButtonElement>(
                  { kind: 'action', id: 'cashierPassword.keypad.delete' },
                  { onTrigger: handleDelete },
                )}
                className="flex-1 h-[52px] flex items-center justify-center text-gray-900 active:bg-[#E8E8E8]"
              >
                <IcDelete size={22} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
