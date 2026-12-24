import React from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { usePageState } from '@/os/hooks/usePageState';
import { NotificationService } from '@/os/NotificationService';
import * as TimeService from '@/os/TimeService';
import { useAlipayStore } from '../state';
import { SimplePaymentPasswordModal } from '../components/SimplePaymentPasswordModal';
import { IcNavBack, IcNavForward } from '../res/icons';
import { enrichTransferRecord } from '../utils/bills';

const services = [
  ['账单', '/bill', '明细 交易记录 消费记录 历史账单 bills'],
  ['搜索账单', '/bill/search', '查账 转账记录 历史交易'],
  ['转账', '/pay/transfer', '转钱 好友 transfer'],
  ['收款码', '/pay/receive', '收钱 二维码 收付款 receive'],
  ['付款码', '/pay', '收付款 付钱 pay'],
  ['余额宝', '/yuebao', '理财 转入 转出 yuebao'],
  ['花呗', '/huabei', '还款 信用 额度 huabei'],
  ['余额', '/balance', '钱包 balance'],
  ['提现', '/funds?operation=withdraw', '转到银行卡'],
  ['充值', '/balance/recharge', '银行卡充值'],
  ['银行卡', '/bank-cards', '储蓄卡 绑卡'],
  ['通讯录', '/contacts', '联系人 好友 聊天'],
  ['总资产', '/assets', '资产'],
  ['支付设置', '/settings/payment', '支付密码'],
];

function Header({ title }: { title: string }) {
  const navigate = useNavigate();
  return <header className="relative flex h-14 shrink-0 items-center justify-center bg-white font-semibold">
    <button aria-label="返回" onClick={() => navigate(-1)} className="absolute left-2 p-2"><IcNavBack size={22} /></button>
    {title}
  </header>;
}

export function ServiceSearchPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = usePageState('query', params.get('q') ?? '');
  const matches = services.filter(([name, , aliases]) =>
    (name + ' ' + aliases).includes(query.trim().toLowerCase()));
  return <div className="flex h-full flex-col bg-[#f5f6f8] pt-10 text-gray-900">
    <div className="flex items-center gap-2 bg-white p-3">
      <button aria-label="返回" onClick={() => navigate(-1)}><IcNavBack size={22} /></button>
      <input autoFocus type="search" aria-label="搜索支付宝功能" placeholder="搜索支付宝功能"
        className="min-w-0 flex-1 rounded-lg bg-gray-100 px-3 py-2 outline-none"
        value={query} onChange={e => { setQuery(e.target.value); setParams({ q: e.target.value }, { replace: true }); }} />
      <button className="px-1 text-app-primary" onClick={() => (document.activeElement as HTMLElement)?.blur()}>搜索</button>
    </div>
    <div className="min-h-0 flex-1 overflow-y-auto p-3">
      <div className="mb-2 px-1 text-sm text-gray-500">{query ? '功能搜索结果' : '常用功能'}</div>
      <div className="rounded-xl bg-white px-4">{matches.map(([name, path]) =>
        <button key={path} onClick={() => navigate(path)}
          className="flex w-full items-center gap-3 border-b border-gray-100 py-3.5 text-left">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-blue-50 font-semibold text-app-primary">{name[0]}</span>
          <span className="flex-1">{name}</span><IcNavForward size={16} className="text-gray-400"/>
        </button>)}
        {!matches.length && <div className="py-10 text-center text-sm text-gray-500">未找到相关功能</div>}
      </div>
    </div>
  </div>;
}

const money = (v: number) => v.toFixed(2);

export function HuabeiPage() {
  const navigate = useNavigate();
  const { huabei, huabeiDebt, transferRecords } = useAlipayStore();
  const [filter, setPanel] = usePageState('huabeiPanel', '');
  const panel = filter || '全部';
  const bills = transferRecords.filter(r => r.methodId === 'huabei' || r.kind === 'repayment');
  const filtered = bills.filter(r => panel === '全部' ||
    (panel === '还款' ? r.kind === 'repayment' : panel === '退款' ? r.kind === 'refund' : r.kind === 'payment'));
  const [showCredit, setShowCredit] = usePageState('showCredit', false);
  const total = Math.round((huabei + huabeiDebt) * 100) / 100;
  return <div className="flex h-full flex-col bg-[#f5f6f8] pt-10 text-gray-900">
    <Header title="花呗" />
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <button className="w-full rounded-2xl bg-gradient-to-br from-[#1785ff] to-[#1350c5] p-5 text-left text-white"
        aria-expanded={showCredit} onClick={() => setShowCredit(!showCredit)}>
        <span className="float-right text-sm">{showCredit ? '收起' : '额度详情 ›'}</span>
        <span className="text-sm">可用额度（元）</span><span className="mt-1 block text-4xl font-semibold">{money(huabei)}</span>
        <span className="mt-3 block text-sm">总额度 ¥{money(total)}</span>
        {showCredit && <span className="mt-3 block border-t border-white/30 pt-3 text-sm">
          已用额度 ¥{money(huabeiDebt)} · 使用比例 {total ? (100 * huabeiDebt / total).toFixed(1) : 0}%
          <span className="mt-2 block">还款或退款到账后，相应额度会恢复。</span>
        </span>}
      </button>
      <section className="my-4 rounded-2xl bg-white p-5">
        <div className="text-sm text-gray-500">待还金额（元）</div>
        <div className="mt-2 flex items-center justify-between">
          <strong className="text-3xl">{money(huabeiDebt)}</strong>
          {huabeiDebt > 0 ? <button onClick={() => navigate('/funds?operation=repay')}
            className="rounded-full bg-app-primary px-5 py-2.5 text-white">立即还款</button> :
            <span className="text-sm text-green-600">暂无待还款</span>}
        </div>
      </section>
      <section className="rounded-2xl bg-white p-4"><b>花呗账单</b>
        <div className="my-4 flex gap-2">{['全部', '消费', '还款', '退款'].map(name =>
          <button key={name} aria-pressed={name === panel} onClick={() => setPanel(name)}
            className="flex-1 rounded-full bg-gray-50 py-2 text-sm aria-pressed:bg-blue-50 aria-pressed:text-app-primary">{name}</button>)}</div>
        {!filtered.length && <p className="py-6 text-center text-sm text-gray-500">暂无{panel === '全部' ? '交易' : panel}记录</p>}
        {filtered.map(r => <button key={r.id} className="flex w-full items-center gap-3 border-b py-4 text-sm"
          onClick={() => navigate('/bill/detail/' + r.id)}>
          <span className="flex-1 truncate text-left">{r.displayTitle || r.counterpartyName}
            <span className="block truncate text-xs text-gray-500">{r.subject}</span></span>
          <span>{money(r.delta)}</span><IcNavForward size={14} />
        </button>)}
      </section>
    </div>
  </div>;
}

const titles: Record<string, string> = { deposit: '余额宝转入', redeem: '余额宝转出', repay: '花呗还款', withdraw: '余额提现' };

export function FundsPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const operation = params.get('operation') ?? '';
  const title = titles[operation];
  const state = useAlipayStore();
  const counts = new Map<string, number>();
  const cards = state.bankCards.map(c => {
    const label = c.bankName + '(' + c.last4 + ')';
    const n = (counts.get(label) ?? 0) + 1;
    counts.set(label, n);
    return { id: c.id, label: n === 1 ? label : label + ' #' + n, value: c.available, bound: c.bound };
  }).filter(c => c.bound);
  const balance = { id: 'balance', label: '余额', value: state.balance.total };
  const fund = { id: 'yuebao', label: '余额宝', value: state.yuebao };
  const credit = { id: 'huabei', label: '花呗', value: state.huabeiDebt };
  const sources = operation === 'redeem' ? [fund] : operation === 'withdraw' ? [balance]
    : operation === 'repay' ? [balance, fund, ...cards] : [balance, ...cards];
  const destinations = operation === 'repay' ? [credit] : operation === 'deposit' ? [fund]
    : operation === 'withdraw' ? cards : [balance, ...cards];
  const [chosenSource, setSource] = usePageState('source', '');
  const [chosenDestination, setDestination] = usePageState('destination', '');
  const [picker, setPicker] = usePageState('accountPicker', '');
  const source = chosenSource || sources[0].label;
  const destination = chosenDestination || destinations[0]?.label || '';
  const [amount, setAmount] = usePageState('amount', '');
  const from = sources.find(a => a.label === source);
  const to = destinations.find(a => a.label === destination);
  const cents = Math.round(Number(amount) * 100);
  const limit = Math.round(Math.min(from?.value ?? 0, operation === 'repay' ? credit.value : Infinity) * 100);
  const invalid = !title || !to || !from || !Number.isSafeInteger(cents) || cents <= 0 || cents > limit;
  const pinOpen = params.get('pin') === '1';
  const commit = () => {
    if (invalid || !from || !to) return;
    const update = (id: string, value: number) =>
      (Math.round(value * 100) + (from.id === id ? -cents : to.id === id ? cents : 0)) / 100;
    const label = source + ' → ' + destination;
    const now = TimeService.now();
    const bill = enrichTransferRecord({
      id: 'fund_' + crypto.randomUUID(), counterpartyName: title, counterpartyAvatar: '', subject: title,
      displayTitle: title, delta: (operation === 'redeem' ? cents : -cents) / 100, timestamp: now,
      methodId: from.id, paymentMethod: label, description: label, includeInBudget: false,
      balanceDelta: from.id === 'balance' ? -cents / 100 : to.id === 'balance' ? cents / 100 : 0,
      kind: operation === 'repay' ? 'repayment' : operation === 'withdraw' ? 'withdrawal' : 'fund',
    }, state.bankCards);
    useAlipayStore.setState({
      balance: { ...state.balance, total: update('balance', balance.value) },
      yuebao: update('yuebao', fund.value), huabei: update('huabei', state.huabei),
      huabeiDebt: operation === 'repay' ? (Math.round(credit.value * 100) - cents) / 100 : credit.value,
      bankCards: state.bankCards.map(c => ({ ...c, available: update(c.id, c.available) })),
      transferRecords: [bill, ...state.transferRecords],
    });
    navigate(-2);
    NotificationService.push({ appId: 'alipay', title: title + '成功', body: '¥' + money(cents / 100) + '  ' + label,
      importance: 'high', route: '/bill/detail/' + bill.id });
  };
  const accountRow = (name: string, accounts: typeof sources, current: string, choose: (value: string) => void) => (
    <div className="border-b">
      <button className="flex w-full items-center justify-between py-4" disabled={accounts.length < 2}
        aria-expanded={picker === name} onClick={() => setPicker(picker === name ? '' : name)}>
        <span>{name}</span><span className="flex items-center gap-2">{current || '暂无银行卡'}{accounts.length > 1 && <IcNavForward size={16} />}</span>
      </button>
      {picker === name && <div className="mb-3 rounded-xl bg-blue-50 px-3 text-sm">
        {accounts.map(a => <button key={a.id} aria-pressed={current === a.label}
          className="flex w-full items-center justify-between py-3 text-left aria-pressed:text-app-primary"
          onClick={() => { choose(a.label); setPicker(''); }}>
          <span>{a.label}</span><span>{name === '转出账户' && '¥' + money(a.value)}{current === a.label && ' ✓'}</span>
        </button>)}
      </div>}
    </div>
  );
  return <div className="h-full overflow-y-auto bg-[#f5f6f8] pt-10 text-gray-900">
    <Header title={title} />
    <div className="m-4 rounded-2xl bg-white p-5">
      {accountRow('转出账户', sources, source, setSource)}
      {accountRow('转入账户', destinations, destination, setDestination)}
      <div className="mt-5 text-sm">{title}金额</div>
      <div className="flex items-center gap-2 border-b py-4 text-3xl">¥
        <input inputMode="decimal" aria-label="金额" placeholder="0.00" className="min-w-0 flex-1 outline-none"
          value={amount} onChange={e => { if (/^\d{0,9}(\.\d{0,2})?$/.test(e.target.value)) setAmount(e.target.value); }} />
        <button onClick={() => setAmount(money(limit / 100))} className="text-sm text-app-primary">全部</button>
      </div>
      <div className="mt-3 text-sm text-gray-500">可用 ¥{money(from?.value ?? 0)} {operation === 'repay' && ' · 待还 ¥' + money(credit.value)}</div>
      {(!to || cents > limit) && <div className="mt-2 text-sm text-red-500">{!to ? '请先绑定银行卡' : operation === 'repay' && cents > credit.value * 100 ? '超过待还金额' : '余额不足'}</div>}
      <button disabled={invalid} className="mt-6 w-full rounded-lg bg-app-primary py-3 text-white disabled:opacity-40"
        onClick={() => navigate('/funds?operation=' + operation + '&pin=1')}>确认{title}</button>
    </div>
    <SimplePaymentPasswordModal visible={pinOpen} expectedPassword={state.userInfo.paymentPassword} onSuccess={commit} />
  </div>;
}
