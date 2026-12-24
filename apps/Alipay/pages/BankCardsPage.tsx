import React from 'react';
import { useNavigate } from 'react-router-dom';
import BackDispatcher from '@/os/BackDispatcher';
import { usePageState } from '@/os/hooks/usePageState';
import { useAlipayStore } from '../state';
import { IcCard, IcNavBack, IcNavForward } from '../res/icons';
import { useLocale } from '../locale';
import { localizeBankName } from '../utils/localizeBankName';

export function BankCardsPage() {
  const navigate = useNavigate();
  const { bankCards, setCardBound, transferRecords } = useAlipayStore();
  const cards = bankCards.filter(c => c.bound);
  const [id, select] = usePageState('detailCardId', '');
  const [, label] = usePageState('cardLabel', '');
  const [panel, show] = usePageState('cardPanel', '');
  const card = cards.find(c => c.id === id);
  const en = useLocale() === 'en';
  const actions = en ? ['Balance', 'Card number', 'Bills', 'Unlink'] : ['查余额', '查卡号', '查账单', '解除绑定'];
  const hide = () => { show(''); select(''); label(''); };
  React.useEffect(() => {
    if (panel) return BackDispatcher.register('cards.detail', () => { if (window.__OS__?.state.activeAppId !== 'alipay') return false; hide(); return true; }, 520);
  });
  const bills = transferRecords.filter(r => card && (r.methodId === card.id ||
    r.paymentMethod?.endsWith('→ ' + card.bankName + '(' + card.last4 + ')')));
  return <div className="flex h-full flex-col bg-[#f5f7fa] pt-10 text-gray-900">
    <header className="relative flex h-14 shrink-0 items-center justify-center bg-white font-semibold">
      <button aria-label="返回" onClick={() => navigate(-1)} className="absolute left-3 p-2"><IcNavBack size={22}/></button>
      {en ? 'Bank cards' : '银行卡'}（{cards.length}）
      <button className="absolute right-4 text-sm text-app-primary" onClick={() => navigate('/bank-cards/add')}>{en ? 'Add' : '添加卡'}</button>
    </header>
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
      {cards.map((c, i) => <section key={c.id} className="overflow-hidden rounded-2xl bg-white">
        <div className={'p-5 text-white ' + (i % 2 ? 'bg-gradient-to-br from-[#019e94] to-[#006d74]' : 'bg-gradient-to-br from-[#2585ec] to-[#204fbd]')}>
          <div className="flex items-center gap-3 font-semibold"><IcCard size={24}/>{localizeBankName(c.bankName, en)}</div>
          <div className="mt-6 text-xl tracking-widest">••••　••••　••••　{c.last4}</div>
        </div>
        <div className="grid grid-cols-4 divide-x divide-gray-100 py-4">{actions.map((title, j) =>
          <button key={title} className="py-1 text-sm" onClick={() => {
            select(c.id); label(c.bankName + '(' + c.last4 + ')'); show(['balance', 'number', 'bills', 'unlink'][j]);
          }}>{title}</button>)}</div>
      </section>)}
      <button className="w-full rounded-xl bg-white py-4 font-medium text-app-primary" onClick={() => navigate('/bank-cards/add')}>
        ＋ <span>{en ? 'Add a bank card' : '添加银行卡'}</span>
      </button>
    </div>
    {card && panel && <div className="absolute inset-0 z-50 flex items-end bg-black/40" onClick={hide}>
      <div role="dialog" className="max-h-[72%] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-8" onClick={e => e.stopPropagation()}>
        <div className="mb-5 flex items-center justify-between font-semibold">
          {localizeBankName(card.bankName, en)}（{card.last4}）<button aria-label="关闭" className="px-3 text-xl" onClick={hide}>×</button>
        </div>
        {panel === 'balance' && <div className="text-center">{en ? 'Available balance' : '可用余额'}<div className="my-4 text-3xl font-semibold">¥{card.available.toFixed(2)}</div></div>}
        {panel === 'number' && <div className="my-5 text-center text-xl tracking-wide">{card.cardNumber ?? '该模拟卡未录入完整卡号'}</div>}
        {panel === 'bills' && (bills.length ? bills.map(r =>
          <button key={r.id} className="flex w-full items-center gap-3 border-b py-4" onClick={() => navigate('/bill/detail/' + r.id)}>
            <span className="flex-1 truncate text-left">{r.displayTitle || r.counterpartyName}</span>
            ¥{Math.abs(r.delta).toFixed(2)}<IcNavForward size={16}/>
          </button>) : <div className="py-6 text-center text-gray-500">{en ? 'No transactions' : '暂无交易记录'}</div>)}
        {panel === 'unlink' && <>
          <p>{en ? 'Unlink this card?' : '确认解除绑定？解绑后将无法使用此卡付款。'}</p>
          <div className="mt-5 flex gap-3">
            <button className="flex-1 rounded-xl bg-gray-100 py-3" onClick={hide}>{en ? 'Cancel' : '取消'}</button>
            <button className="flex-1 rounded-xl bg-red-500 py-3 text-white" onClick={() => { setCardBound(card.id, false); hide(); }}>{en ? 'Confirm' : '确认解绑'}</button>
          </div>
        </>}
      </div>
    </div>}
  </div>;
}
