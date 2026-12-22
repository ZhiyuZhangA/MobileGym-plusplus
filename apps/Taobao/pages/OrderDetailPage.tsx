import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import * as TimeService from '@/os/TimeService';
import { useTaobaoStore } from '../state';
import { REFUND_TYPES } from '../constants';
import { useTaobaoGestures } from '../hooks/useTaobaoGestures';
import { useStrings } from '../hooks/useStrings';
import { TopBar, Img, Price, ShopBadge, BottomSheet, usePanel, useToast } from '../components/ui';
import { PayPanel } from '../components/PayPanel';
import { OrderCancellation } from '../components/OrderCancellation';
import { PaymentMethods } from '../components/PaymentMethods';
import { installmentSummary } from '../utils/payment';
import { useOrderPayment } from '../hooks/useOrderPayment';
import { formatCountdown, formatDateTime, formatRemain, fmt, maskPhone } from '../utils/format';
import type { TaobaoStringKey } from '../res/strings';
import { useDraftField } from '../working';

const SERVICE_ITEM_KEYS: { nameKey: TaobaoStringKey; descKey: TaobaoStringKey }[] = [
  { nameKey: 'serviceReturnGuaranteeName', descKey: 'serviceReturnGuaranteeDesc' },
  { nameKey: 'servicePriceGuardName', descKey: 'servicePriceGuardDesc' },
  { nameKey: 'serviceAllergyReturnName', descKey: 'serviceAllergyReturnDesc' },
  { nameKey: 'serviceFakeCompensationName', descKey: 'serviceFakeCompensationDesc' },
  { nameKey: 'serviceFastRefundName', descKey: 'serviceFastRefundDesc' },
  { nameKey: 'serviceNoReasonReturnName', descKey: 'serviceNoReasonReturnDesc' },
];

/** 订单详情(spec: orders.detail + refundType/service/pay 弹层) */
export default function OrderDetailPage() {
  const { orderId = '' } = useParams();
  const { value: panel, open: openPanel } = usePanel();
  const { bindTap, back, go } = useTaobaoGestures();
  const s = useStrings();
  const [toast, showToast] = useToast();

  const order = useTaobaoStore((st) => st.orders.find((o) => o.id === orderId));
  const payment = useOrderPayment(false);
  const setOrderPayMethod = useTaobaoStore(st => st.setOrderPayMethod);
  const beginCheckout = useTaobaoStore(st => st.beginCheckout);
  const deleteOrder = useTaobaoStore(st => st.deleteCancelledOrder);
  const confirmReceipt = useTaobaoStore((st) => st.confirmReceipt);
  const extendReceipt = useTaobaoStore((st) => st.extendReceipt);
  const buyAgain = useTaobaoStore((st) => st.buyAgain);

  const [refundType, setRefundType] = useDraftField<string>(['orders', orderId], 'refundType', REFUND_TYPES[0].label);
  const [tick, setTick] = useState(0);

  // 倒计时刷新(模拟时间)
  useEffect(() => {
    if (order?.status !== 'pendingPayment' && order?.status !== 'shipped') return;
    const t = window.setInterval(() => setTick((v) => v + 1), 1000);
    return () => window.clearInterval(t);
  }, [order?.status]);
  void tick;

  if (!order) {
    return (
      <div className="flex flex-col h-full bg-app-bg">
        <TopBar title={s.orderDetailTitle} />
        <div className="flex-1 flex items-center justify-center text-app-text-muted">{s.orderNotFound}</div>
      </div>
    );
  }

  const now = TimeService.now();
  const pending = order.status === 'pendingPayment';
  const expired = pending && order.payDeadline != null && order.payDeadline <= now;
  const closed = order.status === 'cancelled';
  const canRefund = order.status === 'pendingShip' || order.status === 'shipped' || order.status === 'completed';
  const countdown = pending && order.payDeadline && order.payDeadline > now
    ? formatCountdown(order.payDeadline - now) : '';
  const count = order.lines.reduce((total, line) => total + line.qty, 0);
  const statusHead =
    order.status === 'pendingPayment'
      ? { title: s.orderStatusPendingPayment, sub: countdown ? fmt(s.autoCloseCountdownFmt, { time: countdown }) : '' }
      : order.status === 'pendingShip'
        ? { title: s.orderStatusPendingShip, sub: s.itemDetailGuarantee48h }
        : order.status === 'shipped'
          ? { title: s.orderStatusShipped, sub: order.autoConfirmAt ? fmt(s.autoConfirmCountdownFmt, { time: formatRemain(order.autoConfirmAt - now) }) : '' }
          : order.status === 'completed'
            ? { title: s.orderStatusCompleted, sub: '' }
            : { title: s.orderStatusRefunded, sub: '' };

  return (
    <div className="flex flex-col h-full bg-app-bg">
      <TopBar title={closed ? (
        <div className="leading-tight">{s.orderStatusCancelled}
          <div className="text-[12px] font-normal mt-0.5">{order.cancelReason}</div>
        </div>
      ) : pending && !countdown ? s.orderStatusPendingPayment : s.orderDetailTitle} />

      <div className="flex-1 overflow-y-auto px-2.5 pb-3" data-scroll-container="order-detail" data-scroll-direction="vertical">
        {!closed && (!pending || countdown) && (
          <div className="mt-2 bg-gradient-to-r from-[#FF5000] to-[#FF7A45] rounded-t-xl text-white px-3 py-3">
            <div className="text-[17px] font-bold">{statusHead.title}</div>
            {statusHead.sub && <div className="text-[12px] opacity-90 mt-0.5">{statusHead.sub}</div>}
          </div>
        )}

        {/* 物流摘要 + 地址 */}
        <div className={`bg-app-surface px-3 py-2.5 ${closed || (pending && !countdown) ? 'mt-2 rounded-t-xl' : ''}`}>
          {order.status === 'shipped' || order.status === 'completed' ? (
            <div
              {...bindTap('orders.logistics-open', { params: { orderId: order.id } })}
              className="text-[13px] cursor-pointer pb-2 border-b border-[#F5F5F5]"
            >
              <span className="text-[#FF5000] font-semibold">
                {order.logistics.noLogistics ? s.noLogisticsShippedText : (order.logistics.nodes[0]?.status ?? s.orderStatusShipped)}
              </span>
              {!order.logistics.noLogistics && order.logistics.nodes[0] && (
                <span className="text-app-text-muted ml-2">{order.logistics.nodes[0].desc}</span>
              )}
              <span className="text-app-text-muted float-right">›</span>
            </div>
          ) : null}
          <div className="flex gap-2 pt-2">
            <span>📍</span>
            <div className="flex-1 text-[13px]">
              <div>{order.addressSnapshot.full}</div>
              <div className="text-app-text-muted text-[12px] mt-0.5">
                {order.addressSnapshot.name} {maskPhone(order.addressSnapshot.phone)}
                <span className="ml-1 text-[10px] border border-[#CCCCCC] rounded px-0.5">{s.numberProtectedLabel}</span>
              </div>
            </div>
            {pending && (
              <button {...bindTap('orderDetail.address.change', { params: { orderId } })}
                className="shrink-0 self-center border border-[#ff6000] text-[#ff5600] bg-app-surface text-xs rounded-full px-2.5 py-1.5 cursor-pointer">
                {s.changeOrderAddress}
              </button>
            )}
          </div>
        </div>

        {/* 商品 */}
        <div className="bg-app-surface rounded-b-xl px-3 py-2.5 mt-px">
          <div className="flex items-center text-[13px] mb-1">
            <ShopBadge badge={order.shopBadge} />
            <span className="font-semibold">{order.shopName}</span>
            <button className="ml-auto text-[13px] text-[#ff5000]" {...bindTap('order.chat-open', {
              onTrigger: () => {
                const chatId = useTaobaoStore.getState().ensureShopChat(order.shopId);
                go('order.chat-open', { orderId: order.id, chatId });
              },
            })}>联系商家</button>
          </div>
          {order.lines.map((l) => (
            <div
              key={l.itemId}
              {...bindTap('orderDetail.item-open', { params: { itemId: l.itemId } })}
              className="flex gap-2.5 py-2 cursor-pointer"
            >
              <Img src={l.image} className="w-18 h-18 w-20 h-20 rounded-lg object-cover shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="text-[13px] line-clamp-2 leading-snug">{l.title}</div>
                <div className="text-[11px] text-app-text-muted mt-0.5">{l.skuDesc}</div>
                <div className="text-[11px] text-[#FF5000] mt-0.5">{s.noReasonReturnUnsupported}</div>
              </div>
              <div className="text-right shrink-0">
                <Price value={l.price} size="s" />
                <div className="text-[11px] text-app-text-muted">x{l.qty}</div>
              </div>
            </div>
          ))}
          <div className="flex justify-end gap-2 mt-1">
            <button
              {...bindTap({ kind: 'action', id: 'orderDetail.order.buyAgain' }, {
                params: { orderId: order.id },
                onTrigger: () => { buyAgain(order.id); showToast(s.addedToCartToast); },
              })}
              className="text-[12px] rounded-full border border-[#DDDDDD] bg-app-surface px-3 py-1.5 cursor-pointer"
            >
              {s.addToCart}
            </button>
            {canRefund && (
              <button
                {...bindTap({ kind: 'action', id: 'orderDetail.refund.open' }, {
                  params: { orderId: order.id },
                  onTrigger: () => openPanel('refundType'),
                })}
                className="text-[12px] rounded-full border border-[#DDDDDD] bg-app-surface px-3 py-1.5 cursor-pointer"
              >
                {s.applyAfterSalesLabel}
              </button>
            )}
          </div>
          {order.gift && (
            <div className="flex justify-between text-[12px] text-app-text-muted border-t border-[#F8F8F8] pt-2 mt-2">
              <span>{fmt(s.giftLabelFmt, { name: order.gift })}</span><span>{s.oneItemLabel}</span>
            </div>
          )}
        </div>

        {/* 金额 */}
        <div className="bg-app-surface rounded-xl mt-2 px-3 py-1">
          <KV k={fmt(s.itemTotalFmt, { count })} v={`¥${order.itemTotal}`} />
          {order.shopDiscount > 0 && <KV k={order.couponTitle || s.shopDiscountLabel} v={`-¥${order.shopDiscount}`} red />}
          <KV k={s.shippingFeeLabel} v={`¥${order.shippingFee}`} />
          <div className="flex justify-between py-2.5 text-[13px]">
            <span className="font-semibold">{order.installments ? '订单总额' : pending ? s.needToPayLabel : closed ? s.amountDue : s.paidAmountLabel}</span>
            <Price value={order.paidAmount} size="m" />
          </div>
          {order.installments && !closed && <>
            <KV k={order.installments.length + ' 期免息'} v={installmentSummary(order.installments)} />
            {order.status === 'refunded' ? <KV k="首期已退款" v="剩余分期已取消" /> :
              <KV k={pending ? '本次应付' : '已付第 1 期'} v={'¥' + order.installments[0].toFixed(2)} red />}
            {!!order.paidInstallments && <KV k="剩余待付" v={'¥' + (order.paidAmount - order.installments[0]).toFixed(2)} />}
          </>}
        </div>

        {pending && order.friendPay && <div className="mt-2 rounded-xl bg-app-surface p-3 text-sm">
          <div>已邀请 {maskPhone(order.friendPay.phone)} 帮忙付</div>
          <button className="mt-2 text-[#ff5000]" onClick={() => setOrderPayMethod(orderId, '支付宝')}>取消代付，自己付款</button>
        </div>}
        {pending && !expired && !order.friendPay && <PaymentMethods method={order.payMethod ?? '支付宝'} orderId={orderId}
          amount={order.paidAmount} count={order.installments?.length}
          onSelect={(method, count) => setOrderPayMethod(orderId, method, count)} />}

        {/* 订单信息 */}
        <div className="bg-app-surface rounded-xl mt-2 px-3 py-1">
          {order.note && <KV k={s.noteLabel} v={order.note} />}
          {order.tradeNo && <KV k="支付宝交易号" v={order.tradeNo} />}
          <div className="flex justify-between items-center py-2.5 text-[13px]">
            <span className="text-app-text-muted">{fmt(s.orderNoFmt, { no: order.orderNo })}</span>
            <button
              {...bindTap({ kind: 'action', id: 'orderDetail.orderNo.copy' }, {
                onTrigger: () => {
                  window.__OS__?.clipboard?.copyText?.(order.orderNo, 'taobao');
                  showToast(s.copiedToast);
                },
              })}
              className="text-[12px] text-app-text border border-[#DDDDDD] rounded-full px-2 py-0.5 bg-app-surface cursor-pointer"
            >
              {s.copyLabel}
            </button>
          </div>
          {order.paidAt && order.payMethod && <KV k={s.payMethodLabel} v={order.payMethod} />}
          {order.cancelledAt && <KV k={s.closedAtLabel} v={formatDateTime(order.cancelledAt)} />}
          <KV k={s.transactionSnapshotLabel} v={s.transactionSnapshotDesc} />
          <KV k={s.createdAtLabel} v={formatDateTime(order.createdAt)} />
          {order.paidAt && <KV k={s.paidAtLabel} v={formatDateTime(order.paidAt)} />}
          {order.shippedAt && <KV k={s.shippedAtLabel} v={formatDateTime(order.shippedAt)} />}
          {order.completedAt && <KV k={s.completedAtLabel} v={formatDateTime(order.completedAt)} />}
        </div>

        {/* 服务保障 */}
        <div className="bg-app-surface rounded-xl mt-2 px-3 py-2.5 mb-3">
          <div className="flex justify-between items-center">
            <span className="text-[14px] font-semibold">{s.serviceGuaranteeLabel}</span>
            <button
              {...bindTap({ kind: 'action', id: 'orderDetail.service.open' }, {
                onTrigger: () => openPanel('service'),
              })}
              className="text-[12px] text-app-text-muted bg-transparent border-none cursor-pointer"
            >
              {s.moreArrow}
            </button>
          </div>
          <div className="flex gap-3 mt-1.5 text-[12px] text-app-text-muted">
            <span>🛡️ {s.serviceReturnGuaranteeName}</span><span>{s.servicePriceGuardName}</span><span>{s.serviceFakeCompensationName}</span><span>{s.serviceFastRefundName}</span>
          </div>
        </div>
      </div>

      {/* 底部操作栏 */}
      <div className="shrink-0 bg-app-surface border-t border-app-border flex items-center justify-end px-3 py-2 gap-2">
        {pending && (
          <>
            <button {...bindTap({ kind: 'action', id: 'orderDetail.cancel.open' }, {
              params: { orderId }, onTrigger: () => openPanel('cancel'),
            })}
              className="shrink-0 flex flex-col items-center gap-0.5 px-2 text-[11px] text-app-text-muted bg-transparent border-none cursor-pointer">
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                <path d="M10 20H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v6M14 14l7 7m0-7-7 7" />
              </svg>
              {s.cancelLabel}
            </button>
            <div className="flex-1 text-right leading-tight text-[13px]">
              <div><span className="text-[11px] text-app-text-muted mr-1">{fmt(s.totalItemsCountFmt, { count })}</span>
                {order.installments ? '首期' : s.cartTotalLabel} <Price value={order.installments?.[0] ?? order.paidAmount} size="m" /></div>
              {order.shopDiscount > 0 && <div className="text-[#ff6000] text-xs mt-1">{s.shopDiscountLabel} -¥{order.shopDiscount}</div>}
            </div>
            <button disabled={expired}
              {...bindTap({ kind: 'action', id: 'orderDetail.pay.open' }, {
                params: { orderId }, onTrigger: () => payment.start(orderId, () => openPanel('pay')),
              })}
              className="shrink-0 min-w-[108px] h-11 rounded-lg bg-gradient-to-r from-[#FF7900] to-[#FF5000] text-white px-3 leading-tight border-none cursor-pointer disabled:grayscale disabled:opacity-60"
            >
              <span className="block text-[15px] font-semibold">{expired ? '订单已超时' : order.friendPay ? '查看代付' :
                order.installments ? '支付首期' : s.continuePaymentLabel}</span>
              {countdown && <span className="block text-[11px]">{fmt(s.remainingTimeFmt, { time: countdown })}</span>}
            </button>
          </>
        )}
        {closed && (
          <div className="w-full flex gap-2 text-[13px] font-medium">
            <button className="flex-1 h-10 bg-app-bg rounded-lg border-none text-app-text cursor-pointer"
              {...bindTap({ kind: 'action', id: 'orderDetail.delete.open' }, { onTrigger: () => openPanel('delete') })}>
              {s.deleteClosedOrder}
            </button>
            <button className="flex-1 h-10 bg-app-bg rounded-lg border-none text-app-text cursor-pointer"
              {...bindTap({ kind: 'action', id: 'orderDetail.order.buyAgain' }, {
                params: { orderId }, onTrigger: () => { buyAgain(orderId); showToast(s.addedToCartToast); },
              })}>{s.addToCart}</button>
            <button className="flex-1 h-10 bg-[#ff6000] rounded-lg border-none text-white cursor-pointer"
              {...bindTap('orderDetail.reorder', {
                beforeTrigger: () => beginCheckout({ shopId: order.shopId, lines: order.lines, source: 'buyNow' }),
              })}>{s.buyAgainLabel}</button>
          </div>
        )}
        {order.status === 'shipped' && (
          <>
            <button
              {...bindTap({ kind: 'action', id: 'orders.receipt.extend' }, {
                params: { orderId: order.id },
                onTrigger: () => { extendReceipt(order.id); showToast(s.extendedReceiptToast); },
              })}
              className="text-[13px] rounded-full border border-[#DDDDDD] bg-app-surface px-3.5 py-2 cursor-pointer"
            >
              {s.extendReceiptLabel}
            </button>
            <button
              {...bindTap('orders.logistics-open', { params: { orderId: order.id } })}
              className="text-[13px] rounded-full border border-[#DDDDDD] bg-app-surface px-3.5 py-2 cursor-pointer"
            >
              {s.viewLogisticsLabel}
            </button>
            <button
              {...bindTap({ kind: 'action', id: 'orderDetail.receipt.confirm' }, {
                params: { orderId: order.id },
                onTrigger: () => openPanel('confirmReceipt'),
              })}
              className="text-[13px] rounded-full bg-gradient-to-r from-[#FF9402] to-[#FF5000] text-white px-3.5 py-2 border-none cursor-pointer"
            >
              {s.confirmReceiptLabel}
            </button>
          </>
        )}
        {order.status === 'completed' && (
          <>
            <button
              {...bindTap('orders.logistics-open', { params: { orderId: order.id } })}
              className="text-[13px] rounded-full border border-[#DDDDDD] bg-app-surface px-3.5 py-2 cursor-pointer"
            >
              {s.viewLogisticsLabel}
            </button>
            <button
              {...bindTap({ kind: 'action', id: 'orderDetail.order.buyAgain' }, {
                params: { orderId: order.id },
                onTrigger: () => { buyAgain(order.id); showToast(s.addedToCartToast); },
              })}
              className="text-[13px] rounded-full bg-gradient-to-r from-[#FF9402] to-[#FF5000] text-white px-3.5 py-2 border-none cursor-pointer"
            >
              {s.buyAgainLabel}
            </button>
          </>
        )}
      </div>

      {pending && panel === 'cancel' && (
        <OrderCancellation orderId={orderId} onCancelled={() => showToast(s.cancelOrderSuccess)} />
      )}
      {closed && panel === 'delete' && (
        <BottomSheet title={s.deleteClosedOrder} onClose={() => back()}>
          <div className="px-4 text-center text-sm py-3">{s.deleteOrderPrompt}</div>
          <div className="flex gap-2 px-4 py-2 text-sm">
            <button className="flex-1 h-10 rounded-lg bg-app-bg text-app-text border-none cursor-pointer" onClick={() => back()}>{s.cancelLabel}</button>
            <button className="flex-1 h-10 rounded-lg bg-[#ff6000] text-white border-none cursor-pointer"
              {...bindTap({ kind: 'action', id: 'orderDetail.delete.confirm' }, {
                params: { orderId }, onTrigger: () => { deleteOrder(orderId); back(2); },
              })}>{s.deleteLabel}</button>
          </div>
        </BottomSheet>
      )}

      {/* 售后类型弹层 */}
      {canRefund && panel === 'refundType' && (
        <BottomSheet onClose={() => back()} title={s.selectAfterSalesTypeTitle}>
          <div className="px-4 pb-2">
          <div className="flex gap-2 items-center mb-1">
            <Img src={order.lines[0].image} className="w-12 h-12 rounded-lg" />
            <div className="flex-1 min-w-0">
              <div className="text-[13px] line-clamp-1">{order.lines[0].title}</div>
              <div className="text-[11px] text-app-text-muted">{order.lines[0].skuDesc}</div>
            </div>
          </div>
          <div className="text-[11px] text-[#C2410C] bg-[#FFF7EC] rounded px-2 py-1 mb-1">{s.returnGuaranteeBannerText}</div>
          {REFUND_TYPES.map((t) => (
            <button
              key={t.id}
              {...bindTap({ kind: 'action', id: 'refund.type.select.option' }, {
                params: { type: t.label },
                onTrigger: () => setRefundType(t.label),
              })}
              className="w-full flex items-center justify-between py-3 bg-transparent border-none border-b border-[#F8F8F8] cursor-pointer"
            >
              <span className="text-left">
                <span className="text-[14px]">{t.label}</span>
                <span className="block text-[11px] text-app-text-muted mt-0.5">{t.desc}</span>
              </span>
              <span className={`w-5 h-5 rounded-full border text-[12px] leading-4 ${
                refundType === t.label ? 'bg-[#FF5000] border-[#FF5000] text-white' : 'border-[#CCCCCC] text-transparent'
              }`}>✓</span>
            </button>
          ))}
          <button
            {...bindTap('refund.form-open', { params: { orderId: order.id, type: refundType } })}
            className="w-full h-11 rounded-full bg-gradient-to-r from-[#FF7A00] to-[#FF2000] text-white text-[15px] border-none cursor-pointer mt-3 mb-2"
          >
            {s.nextStepLabel}
          </button>
          </div>
        </BottomSheet>
      )}

      {/* 服务保障弹层 */}
      {panel === 'service' && (
        <BottomSheet onClose={() => back()} title={s.serviceGuaranteeLabel}>
          <div className="px-4 pb-3 grid grid-cols-2 gap-2">
            {SERVICE_ITEM_KEYS.map((item) => (
              <div key={item.nameKey} className="bg-[#FAFAFA] rounded-xl p-3">
                <div className="text-[13px] font-semibold">{s[item.nameKey]} <span className="text-[#00B578]">✓</span></div>
                <div className="text-[11px] text-app-text-muted mt-1 leading-relaxed">{s[item.descKey]}</div>
              </div>
            ))}
          </div>
        </BottomSheet>
      )}

      {/* 继续付款弹层 */}
      {pending && panel === 'pay' && (
        <PayPanel
          amount={order.paidAmount}
          method={order.payMethod ?? '支付宝'}
          onSuccess={() => payment.finish(orderId)}
          onClose={() => back()}
        />
      )}

      {/* 确认收货弹层(复用 orders.list 的 actionId) */}
      {panel === 'confirmReceipt' && (
        <BottomSheet onClose={() => back()} title={s.confirmReceiptTitle}>
          <div className="px-4 pb-2">
            <div className="text-[12px] text-app-text-muted mb-2">{s.confirmReceiptHint}</div>
            <button
              {...bindTap({ kind: 'action', id: 'orders.confirmReceipt.confirm' }, {
                params: { orderId: order.id },
                onTrigger: () => { confirmReceipt(order.id); back(); showToast(s.confirmReceiptSuccessToast); },
              })}
              className="w-full h-11 rounded-full bg-gradient-to-r from-[#FF7A00] to-[#FF2000] text-white text-[15px] border-none cursor-pointer mb-2"
            >
              {s.confirmReceiptLabel}
            </button>
          </div>
        </BottomSheet>
      )}
      {toast}
    </div>
  );
}

function KV({ k, v, red }: { k: string; v: string; red?: boolean }) {
  return (
    <div className="flex justify-between py-2.5 border-b border-[#F8F8F8] text-[13px] last:border-0">
      <span className="text-app-text-muted">{k}</span>
      <span className={red ? 'text-[#FF0036]' : 'text-app-text'}>{v}</span>
    </div>
  );
}
