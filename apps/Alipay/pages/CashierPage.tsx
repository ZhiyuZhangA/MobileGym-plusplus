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
import { DefaultAvatar } from '../components/DefaultAvatar';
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

  const maskedPhone = userInfo?.phone
    ? `${userInfo.phone.slice(0, 3)}******${userInfo.phone.slice(-2)}`
    : '';

  const methods = [
    { id: 'huabei', name: s.huabei, icon: '花', funds: huabei, color: '#1677FF' },
    { id: 'yuebao', name: s.cashier_yuebao, icon: '余', funds: yuebao, color: '#FF6E30' },
    { id: 'balance', name: s.account_balance, icon: '支', funds: balance.total, color: '#1677FF' },
    ...bankCards.filter(c => c.bound).map(c => ({
      id: c.id, name: localizeBankName(c.bankName, isEnglish) + '(' + c.last4 + ')',
      icon: '银', funds: c.available, color: '#00B578',
    })),
  ];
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
      if (getPhoneId() && merchantName === '淘宝') {
        captureClock();
        await backendWritten();
        const result = await callBackend('PUT', 'alipay/pay', {
          orderId, amount: payable, methodId: selected.id, password: pin,
          fromCheckout: intentData?.fromCheckout ?? false,
        });
        await refreshData(['alipay', 'taobao']);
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

  return (
    <div className="w-full h-full bg-[#EDF3FC] flex flex-col">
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

      {/* User info area at top */}
      {!isPasswordModalVisible && (
        <div className="flex-shrink-0 flex flex-col items-center pt-14 pb-6">
          <div className="w-[48px] h-[48px] rounded-lg overflow-hidden bg-white mb-2 shadow-sm">
            {userInfo?.avatar ? (
              <img src={userInfo.avatar} className="w-full h-full object-cover" alt="" />
            ) : (
              <DefaultAvatar iconSize={24} />
            )}
          </div>
          <span className="text-[15px] text-[#303C50]">{maskedPhone}</span>
        </div>
      )}

      {/* White payment card */}
      <div className={`flex-1 bg-white rounded-t-[20px] flex flex-col overflow-hidden ${isPasswordModalVisible ? 'mt-12' : ''}`}>
        <div className={`flex-1 px-5 pt-4 pb-2 ${isPasswordModalVisible ? 'overflow-hidden' : 'overflow-y-auto'}`}>
          {/* Header */}
          <div className="flex items-center justify-between mb-3 relative">
            <button disabled={busy} aria-label={isEnglish ? 'Close' : '关闭收银台'} onClick={handleClose} className="p-1 -ml-1">
              <IcClose size={20} className="text-gray-400" />
            </button>
            {isPasswordModalVisible && (
              <span className="text-[16px] font-medium text-[#333] absolute left-1/2 -translate-x-1/2">
                {s.enter_payment_password}
              </span>
            )}
            <button
              disabled={busy || (!isPasswordModalVisible && !selected)}
              {...(isPasswordModalVisible ? { onClick: () => back() } : selected ? bindTap<HTMLButtonElement>('cashier.password.open') : {})}
              className="text-[14px] text-[#1677FF] disabled:text-gray-400"
            >
              {isPasswordModalVisible ? (isEnglish ? 'Change' : '更换方式') : s.cashier_use_password}
            </button>
          </div>

          {/* Merchant + Amount */}
          <div className="text-center mb-3">
            <div className="text-[14px] text-[#333]">{merchantName}</div>
            {intentData?.installmentCount && <div className="mt-1 text-sm text-[#1677ff]">
              第 1 / {intentData.installmentCount} 期 · 订单总额 ¥{Number(intentData.total).toFixed(2)}
            </div>}
            <div className="flex items-baseline justify-center mt-1">
              <span className="text-[18px] font-bold text-gray-900 mr-0.5">¥</span>
              <span className="text-[36px] font-bold text-gray-900 leading-tight">
                {Number(amount).toFixed(2)}
              </span>
            </div>
          </div>

          {/* Account + Order info — 行间无分割线 */}
          <div className="pt-3 mt-2">
            <div className="flex justify-between py-2">
              <span className="text-[13px] text-[#999]">{s.cashier_account}</span>
              <span className="text-[13px] text-[#333]">{maskedPhone}</span>
            </div>
            {subject && (
              <div className="flex justify-between py-2">
                <span className="text-[13px] text-[#999]">{s.order_info}</span>
                <span className="text-[13px] text-[#333] max-w-[72%] truncate">{subject}</span>
              </div>
            )}
          </div>

          {isPasswordModalVisible ? (
            <div className="text-center text-sm text-gray-500 py-2">{selected?.name ?? s.cashier_insufficient_balance}</div>
          ) : (
            <div className="-mx-2 mt-3 rounded-xl bg-[#F8F8F8] border border-gray-100 px-4 divide-y divide-gray-100">
              {methods.map(method => (
                <button key={method.id} data-method={method.id} disabled={!enough(method)}
                  className="w-full flex items-center gap-3 py-2.5 text-left active:bg-gray-200/60 disabled:grayscale disabled:opacity-50 disabled:cursor-not-allowed"
                  onClick={() => setSelectedMethodId(method.id)}>
                  <span className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[13px] font-bold"
                    style={{ backgroundColor: method.color }}>{method.icon}</span>
                  <span className="flex-1 text-[15px] text-[#333]">{method.name}
                    <span className="block text-xs text-gray-500">
                      {enough(method) ? (isEnglish ? 'Available' : '可用') + ' ¥' + method.funds.toFixed(2)
                        : method.id === 'huabei' && !isEnglish ? '额度不足' : s.cashier_insufficient_balance}
                    </span>
                  </span>
                  {selected?.id === method.id && <CheckIcon />}
                </button>
              ))}
            </div>
          )}

          {/* Password dots (only visible when modal is open) */}
          {isPasswordModalVisible && (
            <div className="mt-8" data-keep-keyboard>
              <PayPinCapture value={password} onChange={input} />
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
          <div className="flex-shrink-0 px-5 pb-5 pt-2">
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
