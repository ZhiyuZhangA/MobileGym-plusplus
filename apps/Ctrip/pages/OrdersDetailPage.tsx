import { now } from '@/os/TimeService';
import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useCtripStore } from '../state';
import { useCtripGestures } from '../hooks/useCtripGestures';
import { useCtripStrings } from '../hooks/useCtripStrings';
import { TopBar, Img, Price, BottomSheet, usePanel } from '../components/ui';

/** 订单详情(spec orders.detail)。待支付+倒计时;立即支付→cashier;取消订单→cancel。 */
export default function OrdersDetailPage() {
  const s = useCtripStrings();
  const { id = '' } = useParams();
  const {value:panel,open,close} = usePanel();
  const navigate = useNavigate();
  const hotels = useCtripStore(s => s.hotels);
  const { bindTap } = useCtripGestures();
  const orders = useCtripStore((s) => s.orders);
  const resumePayment = useCtripStore((s) => s.resumePayment);
  const order = orders.find((o) => o.id === id);
  const [time, setTime] = React.useState(now);
  const left = Math.max(0, Math.ceil(((order?.deadline ?? time) - time) / 1000));
  const unpaid = order?.status === 'unpaid';
  React.useEffect(() => {
    if (!unpaid || !order?.deadline) return;
    const tick = window.setInterval(() => setTime(now()), 1000);
    return () => window.clearInterval(tick);
  }, [order?.deadline, unpaid]);
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');

  if (!order) {
    return (
      <div className="flex flex-col h-full bg-[#F5F6F8]">
        <TopBar title={s.t('订单详情')} />
        <div className="flex-1 flex items-center justify-center text-[14px] text-[#999999]">{s.t('未找到该订单')}</div>
      </div>
    );
  }

  const hotel = hotels.find(h=>h.name===order.title);
  const canViewTicket = order.category==='flight' && (order.status==='upcoming'||order.status==='completed');
  const contacts = [
    hotel ? {title:'联系酒店', path:'/hotel/'+hotel.id+'/cs'} : {title:'联系客服', path:'/cs'},
    {title:'行程助手', path:'/trip'},
  ];
  if (hotel) contacts.push({title:'酒店详情', path:'/hotel/'+hotel.id});

  const canCancel = order.status === 'unpaid' || order.status === 'upcoming';

  return (
    <div className="flex flex-col h-full bg-[#F5F6F8]">
      <TopBar title={s.t('订单详情')} />
      <div className="flex-1 overflow-y-auto pb-16" data-scroll-container="main" data-scroll-direction="vertical">
        {/* 状态 */}
        <div className={`px-4 py-4 ${unpaid ? 'bg-[#FF6A2C]' : 'bg-[#0086F6]'} text-white`}>
          <div className="text-[18px] font-semibold">{order.statusText}</div>
          {unpaid && !!order.deadline && <div className="text-[13px] opacity-90 mt-1">请在 {mm}:{ss} 内完成支付,超时订单自动取消</div>}
        </div>

        {/* 金额 */}
        <div className="bg-white px-4 py-3">
          <div className="flex items-center justify-between">
            <span className="text-[14px] text-[#333333]">{s.t('在线支付金额')}</span>
            <Price value={order.price} size="m" />
          </div>
        </div>

        {/* 房源/行程 */}
        <div className="bg-white mt-2 px-4 py-3 flex gap-3">
          {order.image ? <Img src={order.image} className="w-16 h-16 rounded-lg object-cover shrink-0" /> : <div className="w-16 h-16 rounded-lg bg-[#EAF4FF]" />}
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-semibold line-clamp-2">{order.title}</div>
            <div className="text-[12px] text-[#999999] mt-1">{order.subtitle}</div>
              <div className="text-sm mt-2">{order.date} {order.details?.depart} {order.details?.fromAirport} {order.details?.arrive} {order.details?.toAirport}</div>
              {order.details?.passengers?.map(p=><div key={p.idCard}>{p.name} · 证件尾号 {p.idCard.slice(-4)}</div>)}
              <div className="text-sm">{order.details?.name} {order.details?.contact}</div>
              <div className="text-sm">{order.details?.addon} {order.details?.insurance}</div>
              <div className="text-xs mt-1 text-gray-500 break-all">订单号 {order.id}</div>
              {order.refundInfo && <div className="text-sm text-green-700">{order.refundInfo}</div>}
              {order.payMethod==='alipay' && <div className="text-sm">支付方式 · 支付宝</div>}
          </div>
        </div>

        {/* 取消规则 */}
        <div className="bg-white mt-2 px-4 py-3">
          <div className="text-[14px] font-semibold mb-1">{s.t('取消规则')}</div>
          <div className="text-[12px] text-[#666666]">{s.t('付款前可免费取消。本模拟订单退订后全额原路退回。')}</div>
        </div>

        {/* 联系/导航 */}
        <div className="bg-white mt-2 flex">
          {contacts.map(({title,path}) => (
            <button key={title} onClick={()=>navigate(path)} className="flex-1 py-3 text-sm text-[#0086F6]">{title}</button>
          ))}
          {canViewTicket && <button onClick={()=>open('ticket')} className="flex-1 py-3 text-sm text-[#0086F6]">电子客票</button>}
        </div>
        {canViewTicket && panel==='ticket' && <BottomSheet title="电子客票" onClose={close}>
          <div className="px-5 pb-6">
            <div className="text-xs text-gray-500">模拟行程凭证 · {order.date}</div>
            <h3 className="text-xl font-semibold my-2">{order.title}</h3>
            <div className="text-sm">{order.subtitle}</div>
            {order.details && <div className="py-4">
              {order.details.fromAirport} {order.details.depart} → {order.details.toAirport} {order.details.arrive}
            </div>}
            {order.details?.passengers?.map(p=><div key={p.idCard} className="border-t border-dashed py-3">
              {p.name} · 证件尾号 {p.idCard.slice(-4)}
            </div>)}
            <div className="text-xs text-gray-500 break-all">订单号 {order.id}</div>
          </div>
        </BottomSheet>}

        {/* 入住必读 */}
        <div className="bg-white mt-2 px-4 py-3 text-[12px] text-[#666666]">{order.category === 'hotel' ? s.t('入住必读:请携带有效证件办理入住,如有特殊需求请提前联系。') : s.t('出行提示:请提前到达并核对行程信息。')}</div>
      </div>

      {/* 底部 */}
      <div className="shrink-0 bg-white border-t border-[#EEEEEE] flex items-center justify-end gap-2 px-3 py-2">
        {canCancel && (
          <button {...bindTap('orderDetail.toCancel', { params: { id: order.id } })} className="text-[14px] text-[#333333] border border-[#DDDDDD] rounded-full px-5 py-2 bg-white cursor-pointer">{s.t('取消订单')}</button>
        )}
        {unpaid && (
          <button
            {...bindTap('orderDetail.toCashier', { beforeTrigger: () => resumePayment(order.id) })}
            className="text-[14px] text-white bg-gradient-to-r from-[#FF9F45] to-[#FF6A2C] rounded-full px-6 py-2 border-none cursor-pointer"
          >{s.t('立即支付')}</button>
        )}
      </div>
    </div>
  );
}
