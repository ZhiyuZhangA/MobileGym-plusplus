import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useActivityResult } from '@/os/hooks/useActivityResult';
import { deliverResult } from '@/os/hooks/useActivityResult';
import { backendWritten, getPhoneId } from '@/os/backendClient';
import { now } from '@/os/TimeService';
import { useCtripStore } from '../state';
import { useCtripGestures } from '../hooks/useCtripGestures';
import { TopBar, Price } from '../components/ui';
import type { IntentPayload } from '@/os/types/manifest';

export default function CashierMainPage() {
  const { go } = useCtripGestures();
  const navigate = useNavigate();
  const order = useCtripStore(s => s.orders.find(o => o.id === s.pendingId));
  const [error, setError] = React.useState('');
  const [opening, setOpening] = React.useState(false);

  useActivityResult('ACTION_PAY', (result, intent) => {
    setOpening(false);
    if (result.resultCode !== 'OK') {
      setError('已取消支付，订单仍待付款');
      return;
    }
    const id = intent.data?.orderId;
    const state = useCtripStore.getState();
    const current = state.orders.find(o => o.id === id);
    if (!current) return;
    if (!getPhoneId() && current.status === 'unpaid' && result.data?.standalone) {
      // A standalone simulator has already debited its local Alipay store.
      useCtripStore.setState({ pendingId: null, orders: state.orders.map(o => o !== current ? o : {
        ...o, status:'upcoming', statusText: o.category === 'hotel' ? '待入住' :
          ['train','flight'].includes(o.category) ? '已出票' : '待使用',
        deadline:null, payMethod:'alipay', tradeNo:String(result.data?.tradeNo),
      }) });
    } else if (current.status !== 'upcoming' || current.tradeNo !== result.data?.tradeNo) {
      setError('请在订单详情核对交易状态');
      return;
    }
    go('cashier.pay', { orderId: current.id });
  });

  const pay = async () => {
    if (!order || opening || order.status !== 'unpaid') return;
    if (order.deadline && order.deadline <= now()) {
      setError('订单已超时，请重新预订');
      return;
    }
    const intent: IntentPayload = { action:'ACTION_PAY', scheme:'alipays',
      data: { amount:order.price, orderId:order.id, merchantName:'携程旅行',
        subject:order.title + ' · ' + order.subtitle } };
    setError('');
    setOpening(true);
    try {
      await backendWritten();
      if (window.__OS__?.startActivityForResult('alipay', intent,
        result => deliverResult('ctrip', intent, result))) return;
    } catch {
      // The order stays unpaid, including when the OS cannot open Alipay.
    }
    setOpening(false);
    setError('暂时无法打开支付宝，请重试');
  };

  return <div className="flex flex-col h-full bg-[#F4F6FA] text-[#14243b]">
    <TopBar title="携程收银台" onBack={()=>navigate(order ? '/orders/'+order.id : '/orders',{replace:true})}/>
    {order?.status === 'unpaid' ? <>
      <div className="flex-1 overflow-y-auto p-4" data-scroll-container="main">
        <div className="text-center py-6">
          <div className="text-sm text-gray-500">应付金额</div>
          <Price value={order.price} size="l" className="text-[34px]"/>
          <div className="mt-4 font-semibold">{order.title}</div>
          <div className="text-sm text-gray-600 mt-1">{order.subtitle}</div>
        </div>
        <div className="rounded-2xl p-4 bg-white">
          <div className="text-xs text-gray-500">支付方式</div>
          <div className="flex items-center gap-3 py-4">
            <b className="rounded-lg bg-[#1677ff] w-9 h-9 text-center text-white text-2xl leading-9">支</b>
            <div className="flex-1"><b>支付宝</b><div className="text-xs mt-1 text-gray-500">可选择银行卡、余额、余额宝或花呗</div></div>
            <span className="text-[#1677ff] text-xl">✓</span>
          </div>
        </div>
        {error && <div role="alert" className="text-center text-sm text-orange-600 mt-5">{error}</div>}
      </div>
      <div className="p-4 bg-white">
        <button disabled={opening} onClick={pay} className="w-full rounded-full bg-[#ff7025] py-3 text-white font-semibold disabled:opacity-60">
          支付宝支付 ¥{order.price}
        </button>
      </div>
    </> : <button onClick={()=>navigate('/orders',{replace:true})} className="m-5 p-4 bg-white rounded-xl">查看订单</button>}
  </div>;
}
