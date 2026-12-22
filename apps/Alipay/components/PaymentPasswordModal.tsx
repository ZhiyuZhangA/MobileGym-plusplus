import React, { useEffect } from 'react';
import { usePageState } from '@/os/hooks/usePageState';
import { IcClose, IcDelete, IcWallet, IcBuilding, IcNavForward, IcExpand, IcCollapse } from '../res/icons';
import { useAlipayGestures } from '../hooks/useAlipayGestures';
import { useAlipayStrings } from '../hooks/useAlipayStrings';
import { useLocale } from '@/apps/Alipay/locale';
import { localizeBankName } from '../utils/localizeBankName';
import { usePaymentPin } from '../payPin';
import { PayPinCapture } from '@/os/components/PayPinCapture';

interface BankCardInfo {
  id: string;
  bankName: string;
  last4: string;
  bound: boolean;
  available: number;
}

interface PaymentPasswordModalProps {
  visible: boolean;
  amount: string;
  payeeName: string;
  expectedPassword: string;
  onSuccess: (methodId: string) => void;
  bankCards?: BankCardInfo[];
  defaultMethodId?: string;
  actionPrefix?: string;
}

export const PaymentPasswordModal: React.FC<PaymentPasswordModalProps> = ({
  visible,
  amount,
  payeeName,
  expectedPassword,
  onSuccess,
  bankCards = [],
  defaultMethodId,
  actionPrefix = 'transferPassword',
}) => {
  const s = useAlipayStrings();
  const { bindTap, bindBack } = useAlipayGestures();
  const locale = useLocale();
  const isEnglish = locale === 'en';
  const [selectedMethodId, setSelectedMethodId] = usePageState('selectedMethodId', defaultMethodId ?? 'balance');
  const [expanded, setExpanded] = usePageState('expanded', false);
  const boundCards = bankCards.filter(c => c.bound);
  const { password, error, input, handleNumberClick, handleDelete } =
    usePaymentPin(visible, expectedPassword, () => onSuccess(selectedMethodId));

  useEffect(() => {
    if (visible) return;
    setExpanded(false);
    setSelectedMethodId(defaultMethodId ?? 'balance');
  }, [visible, defaultMethodId, setExpanded, setSelectedMethodId]);

  const handleSelectMethod = (id: string) => {
    setSelectedMethodId(id);
  };

  const handleConfirmExpanded = () => {
    setExpanded(false);
  };

  if (!visible) return null;

  const CheckIcon = ({ size = 16 }: { size?: number }) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#1677FF" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="w-full max-w-[430px] bg-app-bg rounded-t-xl overflow-hidden animate-in slide-in-from-bottom duration-300 flex flex-col max-h-[92%]"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        data-keep-keyboard
      >
        {/* Header */}
        <div className="relative bg-app-surface border-b border-gray-100 p-4 text-center flex-shrink-0">
          <button {...bindBack<HTMLButtonElement>({ stopPropagation: true })} className="absolute left-4 top-4 text-gray-400">
            <IcClose size={24} />
          </button>
          <span className="text-lg font-medium text-gray-900">{s.enter_payment_password}</span>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto min-h-0">
          <div className="bg-app-surface px-6 pt-6 pb-4 flex flex-col items-center border-b border-gray-100">
            <div className="text-sm text-gray-500 mb-2">{s.transfer_to_payee.replace('{payeeName}', payeeName)}</div>
            <div className="text-4xl font-bold text-gray-900 mb-4">¥{amount}</div>

            {/* Payment method selector — in-place expand/collapse */}
            <div className="w-full bg-gray-50 rounded-lg overflow-hidden mb-4">
              {/* Balance */}
              <button
                className="w-full flex items-center justify-between px-4 py-3 border-b border-gray-100"
                onClick={() => handleSelectMethod('balance')}
              >
                <div className="flex items-center gap-2.5">
                  <IcWallet className="text-app-primary" size={18} />
                  <span className="text-gray-900 text-sm">{s.account_balance}</span>
                </div>
                {selectedMethodId === 'balance' && <CheckIcon size={16} />}
              </button>

              {expanded ? (
                <>
                  {/* All bound bank cards */}
                  {boundCards.length > 0 && (
                    <>
                      <div className="px-4 pt-3 pb-1 text-xs text-gray-400">{s.payment_password_modal_bank_cards}</div>
                      {boundCards.map((card) => (
                        <button
                          key={card.id}
                          className="w-full flex items-center justify-between px-4 py-3 border-b border-gray-100"
                          onClick={() => handleSelectMethod(card.id)}
                        >
                          <div className="flex items-center gap-2.5">
                            <IcBuilding className="text-app-primary" size={18} />
                            <span className="text-gray-900 text-sm">{localizeBankName(card.bankName, isEnglish)} {s.payment_password_modal_debit_card} {isEnglish ? `(${card.last4})` : `（${card.last4}）`}</span>
                          </div>
                          {selectedMethodId === card.id && <CheckIcon size={16} />}
                        </button>
                      ))}
                    </>
                  )}

                  {/* Credit */}
                  <div className="px-4 pt-3 pb-1 text-xs text-gray-400">{s.payment_password_modal_credit}</div>
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                    <div className="flex items-center gap-2.5">
                      <IcWallet className="text-app-primary" size={18} />
                      <div className="text-left">
                        <div className="text-gray-900 text-sm">{s.payment_password_modal_mybank_loan}</div>
                        <div className="text-xs text-gray-400">{s.payment_password_modal_available_after_open}</div>
                      </div>
                    </div>
                  </div>

                  {/* Unavailable */}
                  <div className="px-4 pt-3 pb-1 text-xs text-gray-400">{s.payment_password_modal_unavailable_methods}</div>
                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 opacity-50">
                    <div className="flex items-center gap-2.5">
                      <IcWallet className="text-gray-400" size={18} />
                      <span className="text-gray-400 text-sm">{s.huabei}</span>
                    </div>
                  </div>

                  {/* Collapse button */}
                  <button
                    className="w-full flex items-center justify-center py-2"
                    onClick={() => setExpanded(false)}
                  >
                    <IcCollapse className="text-gray-400" size={18} />
                  </button>
                </>
              ) : (
                <>
                  {/* First bound card (compact) */}
                  {boundCards.length > 0 && (
                    <button
                      className="w-full flex items-center justify-between px-4 py-3 border-b border-gray-100"
                      onClick={() => handleSelectMethod(boundCards[0].id)}
                    >
                      <div className="flex items-center gap-2.5">
                        <IcBuilding className="text-app-primary" size={18} />
                        <span className="text-gray-900 text-sm">{localizeBankName(boundCards[0].bankName, isEnglish)} {isEnglish ? `(${boundCards[0].last4})` : `（${boundCards[0].last4}）`}</span>
                      </div>
                      {selectedMethodId === boundCards[0].id && <CheckIcon size={16} />}
                    </button>
                  )}

                  <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
                    <div className="flex items-center gap-2.5">
                      <IcWallet className="text-gray-400" size={18} />
                      <span className="text-gray-500 text-sm">{s.payment_password_modal_add_bank_card}</span>
                    </div>
                    <IcNavForward className="text-gray-400" size={14} />
                  </div>

                  {/* Expand button */}
                  <button
                    className="w-full flex items-center justify-center py-2"
                    onClick={() => setExpanded(true)}
                  >
                    <IcExpand className="text-gray-400" size={18} />
                  </button>
                </>
              )}
            </div>

            <PayPinCapture value={password} onChange={input} />
            <div className="h-6 mt-2">
              {error && <div role="alert" className="text-[#FF3B30] text-sm">{s.incorrect_payment_password}</div>}
            </div>

            {error && (
              <button className="text-app-primary text-sm font-medium mt-2">{s.forgot_password}</button>
            )}
          </div>
        </div>

        {/* Keypad — always visible, pinned at bottom */}
        <div className="bg-[#D2D5DB] p-1.5 grid grid-cols-3 gap-1.5 flex-shrink-0">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
            <button
              key={num}
              {...bindTap<HTMLButtonElement>(
                { kind: 'action', id: `${actionPrefix}.keypad.press` },
                { params: { digit: String(num) }, onTrigger: () => handleNumberClick(num.toString()) },
              )}
              className="bg-app-surface rounded h-14 text-2xl font-medium text-gray-900 active:bg-gray-200 shadow-sm"
            >
              {num}
            </button>
          ))}
          <div className="bg-[#D2D5DB]"></div>
          <button
            {...bindTap<HTMLButtonElement>(
              { kind: 'action', id: `${actionPrefix}.keypad.press` },
              { params: { digit: '0' }, onTrigger: () => handleNumberClick('0') },
            )}
            className="bg-app-surface rounded h-14 text-2xl font-medium text-gray-900 active:bg-gray-200 shadow-sm"
          >
            0
          </button>
          <button
            {...bindTap<HTMLButtonElement>(
              { kind: 'action', id: `${actionPrefix}.keypad.delete` },
              { onTrigger: handleDelete },
            )}
            className="bg-app-surface rounded h-14 flex items-center justify-center text-gray-900 active:bg-gray-200 shadow-sm"
          >
            <IcDelete size={24} />
          </button>
        </div>
      </div>
    </div>
  );
};
