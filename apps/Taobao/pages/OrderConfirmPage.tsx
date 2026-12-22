import React from 'react';
import { usePageState } from '@/os/hooks/usePageState';
import { eligibleCoupon, useTaobaoStore } from '../state';
import { useTaobaoGestures } from '../hooks/useTaobaoGestures';
import { useStrings } from '../hooks/useStrings';
import { TopBar, Img, Price, ShopBadge, usePanel } from '../components/ui';
import { PayPanel } from '../components/PayPanel';
import { IcArrowRight } from '../res/icons';
import { formatMoney, fmt, maskPhone } from '../utils/format';
import { PaymentMethods } from '../components/PaymentMethods';
import { byFriend, byInstallment, splitInstallments } from '../utils/payment';
import { useOrderPayment } from '../hooks/useOrderPayment';

/**
 * 确认订单(spec: order.confirm + order.payPanel)
 * - 地址卡 → 地址列表(select 模式)
 * - 立即支付 → 创建待付款订单 + 打开支付弹层
 * - 弹层关闭 → 订单留在待付款;输满6位 → 待发货 + 支付成功页
 */
export default function OrderConfirmPage() {
  const { bindTap, go } = useTaobaoGestures();
  const submitted = React.useRef(false);
  const s = useStrings();
  const { value: panel, open: openPanel, searchParams } = usePanel();

  const checkout = useTaobaoStore((st) => st.checkout);
  const coupons = useTaobaoStore(st => st.coupons);
  const shop = useTaobaoStore(st => st.shops.find(s => s.id === checkout?.shopId));
  const setCoupon = useTaobaoStore(st => st.setCheckoutCoupon);
  const [couponOpen, setCouponOpen] = usePageState('couponOpen', false);
  const addresses = useTaobaoStore((st) => st.addresses);
  const orders = useTaobaoStore((st) => st.orders);
  const setCheckoutPayMethod = useTaobaoStore((st) => st.setCheckoutPayMethod);
  const setCheckoutNote = useTaobaoStore((st) => st.setCheckoutNote);
  const createOrder = useTaobaoStore((st) => st.createOrder);
  const payment = useOrderPayment(true);
  const panelOrder = searchParams.get('order');
  const pendingOrder = orders.find(o => o.id === panelOrder && o.status === 'pendingPayment')
    ?? (!panelOrder ? orders.find(o => o.status === 'pendingPayment') : undefined);

  if (!checkout && panel !== 'pay') {
    return (
      <div className="flex flex-col h-full bg-app-bg">
        <TopBar title={s.orderConfirmTitle} />
        <div className="flex-1 flex items-center justify-center text-app-text-muted text-[14px]">
          {s.noCheckoutItemsText}
        </div>
      </div>
    );
  }

  const addr = addresses.find((a) => a.id === checkout?.addressId) ?? addresses.find((a) => a.isDefault) ?? addresses[0];
  const lines = checkout?.lines ?? [];
  const itemTotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
  const payMethod = checkout?.payMethod ?? '支付宝';
  const choices = coupons.filter(c => eligibleCoupon(c, itemTotal, shop?.name));
  const selected = choices.find(c => c.id === checkout?.couponId);
  const payAmount = panel === 'pay' && pendingOrder ? pendingOrder.paidAmount :
    Math.round((itemTotal - (selected?.amount ?? 0)) * 100) / 100;
  const plan = payMethod === byInstallment ? splitInstallments(payAmount, checkout?.installmentCount) : undefined;

  return (
    <div className="flex flex-col h-full bg-app-bg">
      <TopBar title={<span className="text-[13px]">{s.orderConfirmShieldBanner}</span>} />

      <div className="flex-1 overflow-y-auto px-2.5" data-scroll-container="order-confirm" data-scroll-direction="vertical">
        {/* 买给自己/送给朋友 */}
        <div className="flex bg-app-surface rounded-t-xl mt-2 text-center text-[14px]">
          <div className="flex-1 py-2.5 font-semibold border-b-2 border-[#FF5000]">{s.buyForSelfLabel}</div>
          <div className="flex-1 py-2.5 text-app-text-muted">{s.giftToFriendLabel}</div>
        </div>

        {/* 地址卡 */}
        {addr && (
          <div
            {...bindTap('orderConfirm.address.change')}
            className="bg-app-surface px-3 py-3 flex items-center gap-2 cursor-pointer"
          >
            <span className="text-[#FF5000]">📍</span>
            <div className="flex-1">
              <div className="text-[15px] font-semibold">{addr.detail}</div>
              <div className="text-[12px] text-app-text-muted mt-0.5">
                {addr.region} · {addr.name} {maskPhone(addr.phone)}
                <span className="ml-1 text-[10px] border border-[#CCCCCC] rounded px-0.5">{s.numberProtectedLabel}</span>
              </div>
            </div>
            <IcArrowRight size={16} className="text-app-text-muted" />
          </div>
        )}

        {/* 商品卡 */}
        <div className="bg-app-surface rounded-b-xl px-3 pb-3">
          {lines.map((l) => (
            <div key={l.itemId + l.skuDesc} className="pt-3">
              <div className="flex gap-2.5">
                <Img src={l.image} className="w-20 h-20 rounded-lg object-cover shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-[13px] leading-snug line-clamp-2">{l.title}</div>
                  <div className="text-[11px] text-app-text-muted mt-1">{l.skuDesc}</div>
                  <div className="text-[11px] text-app-text-muted mt-0.5">{s.itemDetailGuaranteeNoReason} · {s.serviceFastRefundName}</div>
                </div>
                <div className="text-right shrink-0">
                  <Price value={l.price} size="m" />
                  <div className="text-[11px] text-app-text-muted mt-1">x{l.qty}</div>
                </div>
              </div>
            </div>
          ))}
          {/* 配送等行 */}
          <Row label={s.deliveryLabel} value={s.deliveryValueText} />
          <Row label={s.returnBenefitsLabel} value={s.returnBenefitsValueText} />
          <Row label={s.noteLabel} custom>
            <input
              {...bindTap({ kind: 'action', id: 'orderConfirm.note.edit' }, { onTrigger: () => {} })}
              placeholder={s.notePlaceholder}
              defaultValue={checkout?.note ?? ''}
              onChange={(e) => setCheckoutNote(e.target.value)}
              className="text-right text-[13px] bg-transparent border-none outline-none flex-1"
            />
          </Row>
        </div>

        {/* 价格明细 */}
        <div className="bg-app-surface rounded-xl mt-2 px-3 py-1">
          <Row label={s.itemTotalLabel} value={`¥${formatMoney(itemTotal)}`} />
          <button className="flex w-full items-center justify-between py-3 text-[13px]" aria-label="选择优惠券"
            aria-expanded={couponOpen} disabled={!choices.length} onClick={() => setCouponOpen(!couponOpen)}>
            优惠券
            <span className="max-w-[72%] truncate text-[#ff5000]">{selected ? selected.title + ' -¥' + selected.amount :
              choices.length ? choices.length + ' 张可用' : '暂无可用券'}{choices.length > 0 && (couponOpen ? ' ︿' : ' ﹀')}</span>
          </button>
          {couponOpen && <div className="rounded-lg bg-orange-50 px-3 text-[13px] text-[#c64800]">
            {choices.map(c => <button key={c.id} className="flex w-full items-center justify-between gap-2 border-b border-orange-100 py-3 text-left"
              aria-pressed={selected?.id === c.id} onClick={() => { setCoupon(c); setCouponOpen(false); }}>
              <span>{c.title} · {c.thresholdText}</span>
              <b className="shrink-0">{selected?.id === c.id && '✓ '}-¥{c.amount}</b>
            </button>)}
            <button className="w-full py-3" onClick={() => { setCoupon(undefined); setCouponOpen(false); }}>不使用优惠券</button>
          </div>}
          <Row label={s.platformDiscountLabel} value={s.notAvailableValueLabel} dim />
          <Row label={s.redPacketLabel} value={s.notAvailableValueLabel} dim />
          <div className="flex justify-between py-2.5 text-[13px]">
            <span className="font-semibold">{s.totalLabel}</span>
            <Price value={payAmount} size="m" />
          </div>
        </div>

        <PaymentMethods method={payMethod} amount={payAmount} count={checkout?.installmentCount}
          onSelect={setCheckoutPayMethod} />
      </div>

      {/* 底部支付栏 */}
      <div className="shrink-0 bg-app-surface border-t border-app-border flex items-center justify-end px-3 py-2 gap-2">
        <span className="text-[12px] text-app-text-muted mr-auto">{fmt(s.totalItemsCountFmt, { count: lines.reduce((sum, l) => sum + l.qty, 0) })}</span>
        <button
          disabled={plan?.length === 0}
          {...bindTap({ kind: 'action', id: 'orderConfirm.pay.open' }, {
            onTrigger: () => {
              if (!checkout || submitted.current) return;
              if (payMethod === byFriend) { go('friend.checkout'); return; }
              const orderId = createOrder(selected?.id);
              if (!orderId) return;
              submitted.current = true;

              payment.start(orderId, () => openPanel('pay', { order: orderId }));
            },
          })}
          className="rounded-full bg-gradient-to-r from-[#FF7A00] to-[#FF2000] text-white text-[15px] font-medium px-6 py-2.5 border-none cursor-pointer"
        >
          {plan ? (plan.length ? '支付首期 ¥' + plan[0].toFixed(2) : '请选择期数')
            : fmt(s.payNowFmt, { amount: formatMoney(payAmount) })}
        </button>
      </div>

      {/* 支付弹层 */}
      {panel === 'pay' && pendingOrder && (
        <PayPanel
          amount={payAmount}
          method={pendingOrder.payMethod ?? payMethod}
          onSuccess={() => payment.finish(pendingOrder.id)}
          onClose={() => payment.leave(pendingOrder.id)}
        />
      )}
    </div>
  );
}

function Row({
  label, value, dim, custom, children,
}: { label: string; value?: string; dim?: boolean; custom?: boolean; children?: React.ReactNode }) {
  return (
    <div className="flex justify-between items-center py-2.5 border-t border-[#F8F8F8] text-[13px] gap-3">
      <span className="text-app-text-muted shrink-0">{label}</span>
      {custom ? children : <span className={dim ? 'text-[#BBBBBB]' : 'text-app-text'}>{value}</span>}
    </div>
  );
}
