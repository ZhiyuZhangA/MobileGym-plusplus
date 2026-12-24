import { AddBankCardPage } from '../pages/AddBankCardPage';
import { useAlipayStore } from '../state';
import React, { useEffect } from 'react';
import { usePageState } from '@/os/hooks/usePageState';
import { IcClose, IcDelete, IcWallet, IcBuilding, IcNavForward } from '../res/icons';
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
  const [chosen, setSelectedMethodId] = usePageState('selectedMethodId', '');
  const selectedMethodId = chosen || defaultMethodId || 'balance';
  const [binding, setBinding] = usePageState('binding', false);
  const balance = useAlipayStore(s => s.balance.total);
  const boundCards = bankCards.filter(c => c.bound);
  const options = [
    { id: 'balance', label: s.account_balance, funds: balance },
    ...boundCards.map(c => ({ id: c.id, label: localizeBankName(c.bankName, isEnglish) + '(' + c.last4 + ')', funds: c.available })),
  ];
  const enough = (funds: number) => Math.round(funds * 100) >= Math.round(Number(amount) * 100);
  const payable = options.some(m => m.id === selectedMethodId && enough(m.funds));
  const { password, error, input, handleNumberClick, handleDelete } =
    usePaymentPin(visible && !binding && payable, expectedPassword, () => onSuccess(selectedMethodId));

  useEffect(() => {
    if (!visible) {
      setBinding(false);
      setSelectedMethodId('');
    }
  }, [visible, defaultMethodId, setBinding, setSelectedMethodId]);

  if (!visible) return null;
  if (binding) return <AddBankCardPage close={card => {
    setBinding(false);
    if (card && enough(card.available)) setSelectedMethodId(card.id);
  }} />;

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

            <div className="mb-4 w-full rounded-lg bg-gray-50">
              {options.map(m => <button key={m.id} data-method={m.id} disabled={!enough(m.funds)}
                className="flex w-full items-center gap-3 border-b border-gray-100 px-4 py-3 text-sm disabled:opacity-50"
                onClick={() => { input(''); setSelectedMethodId(m.id); }}>
                {m.id === 'balance' ? <IcWallet size={18} /> : <IcBuilding size={18} />}
                <span className="flex-1 text-left">{m.label}</span>
                {!enough(m.funds) ? s.cashier_insufficient_balance : m.id === selectedMethodId && <CheckIcon/>}
              </button>)}
              <button className="flex w-full items-center justify-between px-4 py-3 text-sm text-app-primary"
                onClick={() => setBinding(true)}>{isEnglish ? 'Add a bank card' : '添加银行卡'}<IcNavForward size={16}/></button>
            </div>

            {payable ? <PayPinCapture value={password} onChange={input} /> :
              <p className="text-sm text-gray-500">{isEnglish ? 'Choose another method' : '请选择其他付款方式或添加银行卡'}</p>}
            <div className="h-6 mt-2">
              {error && <div role="alert" className="text-[#FF3B30] text-sm">{s.incorrect_payment_password}</div>}
            </div>

            {error && (
              <button className="text-app-primary text-sm font-medium mt-2">{s.forgot_password}</button>
            )}
          </div>
        </div>

        {/* Keypad — always visible, pinned at bottom */}
        <div style={payable ? undefined : { display: 'none' }} className="bg-[#D2D5DB] p-1.5 grid grid-cols-3 gap-1.5 flex-shrink-0">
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
          <div style={payable ? undefined : { display: 'none' }} className="bg-[#D2D5DB]"></div>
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
