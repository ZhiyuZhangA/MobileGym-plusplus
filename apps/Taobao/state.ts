import { createAppStoreWithActions } from '@/os/createAppStore';
import * as TimeService from '@/os/TimeService';
import { nextPhoneId } from '@/os/backendSystem';
import { byFriend, byInstallment, splitInstallments } from './utils/payment';
import { maskPhone } from './utils/format';
import { manifest } from './manifest';
import { DATA_VERSION } from './constants';
import { TAOBAO_CONFIG } from './data';
import type {
  TaobaoState, TaobaoActions, TbCartItem, TbOrder, TbOrderLine, TbChat, TbChatMessage, TbAddress, FriendPay,
} from './types';

const initialState: TaobaoState = JSON.parse(JSON.stringify(TAOBAO_CONFIG));

let seq = 0;
const genId = (prefix: string) => {
  const suffix = seq++;
  return nextPhoneId('taobao', prefix) ?? `${prefix}_${TimeService.now()}_${suffix}`;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

function userChat(chats: TbChat[], phone: string): TbChat {
  return chats.find(c => c.kind === 'user' && c.phone === phone) ?? {
    id: `ch_user_${phone}`, kind: 'user', phone, shopId: null,
    name: `淘宝用户 · ${maskPhone(phone)}`, avatar: '/@app-assets/Taobao/avatars/user.svg',
    unread: 0, isSticky: false, messages: [],
  };
}

function friendPayChats(chats: TbChat[], order: TbOrder, request: FriendPay, reminder = false): TbChat[] {
  const chat = userChat(chats, request.phone);
  const message: TbChatMessage = {
    id: genId('m'), sender: 'me', type: 'text', orderId: order.id,
    friendPay: { action: reminder ? 'reminder' : 'request', amount: order.paidAmount },
    content: `${reminder ? '提醒一下，' : ''}请你帮我代付 ¥${order.paidAmount.toFixed(2)}`,
    timestamp: reminder ? TimeService.now() : request.requestedAt,
  };
  return [{ ...chat, messages: [...chat.messages, message] }, ...chats.filter(c => c.id !== chat.id)];
}

export function eligibleCoupon(coupon: TaobaoState['coupons'][number], total: number, shopName?: string) {
  const threshold = coupon.thresholdText.match(/满\s*([\d.]+)/);
  return !coupon.used && (['购物', '通用', '全场', '全店'].includes(coupon.scope) || coupon.scope === shopName)
    && !coupon.validText.includes('已过期') && coupon.amount > 0 && coupon.amount < total
    && (threshold ? total >= Number(threshold[1]) : coupon.thresholdText.includes('无门槛'));
}

function shippingAddress(addr: TbAddress) {
  return {
    addressId: addr.id,
    addressSnapshot: {
      name: addr.name,
      phone: addr.phone,
      full: addr.region.replace(/ /g, '') + addr.detail,
    },
  };
}

/** AI 购物助手脚本化回复(P2,不接真模型) */
function aiReply(input: string): string {
  if (/订单|物流|快递/.test(input)) return '你可以在「我的淘宝-我的订单」里查看订单状态和物流信息哦~';
  if (/护手霜|美妆|礼盒/.test(input)) return '为你推荐清风山旗舰店的山雾香氛护手霜,2000+人付款,好评关键词:包装精美、滋润不油。';
  if (/便宜|比价|价格/.test(input)) return '在商品详情页和购物车里点「明细」可以查看近3个月价格走势,买贵了还能申请价保~';
  return '收到!我可以帮你找商品、查订单、比价格,描述得越具体我找得越准哦~';
}

export const useTaobaoStore = createAppStoreWithActions<TaobaoState, TaobaoActions>(
  manifest.id,
  initialState,
  (set, get) => ({
    // ---------- 搜索 ----------
    submitSearch: (q) => {
      const word = q.trim();
      if (!word) return;
      set((s) => ({
        searchHistory: [word, ...s.searchHistory.filter((w) => w !== word)].slice(0, 10),
      }));
    },
    removeSearchHistory: (word) => {
      set((s) => ({ searchHistory: s.searchHistory.filter((w) => w !== word) }));
    },

    // ---------- 详情 / SKU ----------
    addToCart: (itemId, skuDesc, qty) => {
      const item = get().items.find((i) => i.id === itemId);
      if (!item) return;
      set((s) => {
        const existing = s.cart.find(
          (c) => c.itemId === itemId && c.skuDesc === skuDesc && !c.invalid,
        );
        if (existing) {
          return {
            cart: s.cart.map((c) =>
              c.id === existing.id ? { ...c, qty: c.qty + qty } : c,
            ),
          };
        }
        const entry: TbCartItem = {
          id: genId('c'), itemId, skuDesc, qty, price: item.price,
          selected: false, invalid: false, addedAt: TimeService.now(),
        };
        return { cart: [entry, ...s.cart] };
      });
    },
    toggleFavorite: (itemId) => {
      set((s) => ({
        favorites: s.favorites.includes(itemId)
          ? s.favorites.filter((f) => f !== itemId)
          : [itemId, ...s.favorites],
      }));
    },
    recordFootprint: (itemId) => {
      const time = TimeService.now();
      const localDay = TimeService.calendarParts(time).dayNumber;
      set((s) => {
        const previous = s.footprints.find(f =>
          f.itemId === itemId && TimeService.calendarParts(f.date).dayNumber === localDay);
        return { footprints: [previous ?? { itemId, date: time }, ...s.footprints.filter(f => f !== previous)] };
      });
    },

    // ---------- 购物车 ----------
    toggleCartSelect: (cartItemId) => {
      set((s) => ({
        cart: s.cart.map((c) =>
          c.id === cartItemId && !c.invalid ? { ...c, selected: !c.selected } : c,
        ),
      }));
    },
    toggleCartShopSelect: (shopId) => {
      const { cart, items } = get();
      const inShop = (c: TbCartItem) =>
        items.find((i) => i.id === c.itemId)?.shopId === shopId && !c.invalid;
      const allSelected = cart.filter(inShop).every((c) => c.selected);
      set((s) => ({
        cart: s.cart.map((c) => (inShop(c) ? { ...c, selected: !allSelected } : c)),
      }));
    },
    toggleCartSelectAll: () => {
      const valid = get().cart.filter((c) => !c.invalid);
      const allSelected = valid.length > 0 && valid.every((c) => c.selected);
      set((s) => ({
        cart: s.cart.map((c) => (c.invalid ? c : { ...c, selected: !allSelected })),
      }));
    },
    changeCartQty: (cartItemId, delta) => {
      set((s) => ({
        cart: s.cart.map((c) =>
          c.id === cartItemId ? { ...c, qty: Math.max(1, c.qty + delta) } : c,
        ),
      }));
    },
    deleteCartItems: (cartItemIds) => {
      set((s) => ({ cart: s.cart.filter((c) => !cartItemIds.includes(c.id)) }));
    },
    moveCartToFavorites: (cartItemIds) => {
      set((s) => {
        const moved = s.cart.filter((c) => cartItemIds.includes(c.id)).map((c) => c.itemId);
        return {
          cart: s.cart.filter((c) => !cartItemIds.includes(c.id)),
          favorites: [...new Set([...moved, ...s.favorites])],
        };
      });
    },
    setPriceAlert: (itemId) => {
      set((s) => ({
        priceAlerts: s.priceAlerts.includes(itemId) ? s.priceAlerts : [...s.priceAlerts, itemId],
      }));
    },

    // ---------- 下单 / 支付 ----------
    beginCheckout: ({ lines, shopId, source, sourceCartLineIds }) => {
      const def = get().addresses.find((a) => a.isDefault) ?? get().addresses[0];
      set(() => ({
        checkout: {
          lines, shopId, source,
          sourceCartLineIds: sourceCartLineIds ? [...new Set(sourceCartLineIds)] : undefined,
          addressId: def ? def.id : '',
          payMethod: '支付宝',
          note: '',
        },
      }));
    },
    setCheckoutAddress: (addressId) => {
      set((s) => (s.checkout ? { checkout: { ...s.checkout, addressId } } : {}));
    },
    setCheckoutPayMethod: (m, count = 3) => {
      set((s) => (s.checkout ? { checkout: { ...s.checkout, payMethod: m,
        installmentCount: m === byInstallment ? count : undefined } } : {}));
    },
    setCheckoutNote: (note) => {
      set((s) => (s.checkout ? { checkout: { ...s.checkout, note } } : {}));
    },
    setCheckoutCoupon: coupon => set(s => s.checkout ? { checkout: {
      ...s.checkout, couponId: coupon?.id, couponTitle: coupon?.title, couponDiscount: coupon?.amount,
    } } : {}),
    createOrder: (couponId, friendPay) => {
      const s = get();
      const ck = s.checkout;
      if (!ck || ck.lines.length === 0) return '';
      const shop = s.shops.find((x) => x.id === ck.shopId);
      const addr = s.addresses.find((a) => a.id === ck.addressId) ?? s.addresses[0];
      const itemTotal = round2(ck.lines.reduce((sum, l) => sum + l.price * l.qty, 0));
      const coupon = s.coupons.find(c => c.id === couponId && eligibleCoupon(c, itemTotal, shop?.name));
      if (couponId && !coupon) return '';
      if ((ck.payMethod === byFriend) !== !!friendPay) return '';
      const paidAmount = round2(itemTotal - (coupon?.amount ?? 0));
      const installments = ck.payMethod === byInstallment ? splitInstallments(paidAmount, ck.installmentCount) : undefined;
      if (installments && !installments.length) return '';
      const orderId = genId('o');
      const order: TbOrder = {
        id: orderId,
        orderNo: `33${String(TimeService.now())}9${String(seq).padStart(3, '0')}`,
        shopId: ck.shopId,
        shopName: shop ? shop.name : '',
        shopBadge: shop ? shop.badge : 'taobao',
        lines: ck.lines,
        itemTotal,
        shopDiscount: coupon?.amount ?? 0,
        ...(coupon && { couponId: coupon.id, couponTitle: coupon.title }),
        shippingFee: 0,
        paidAmount, friendPay, installments, paidInstallments: installments ? 0 : undefined,
        note: ck.note || undefined,
        status: 'pendingPayment',
        ...shippingAddress(addr),
        payMethod: ck.payMethod,
        createdAt: TimeService.now(),
        paidAt: null, shippedAt: null, completedAt: null,
        payDeadline: TimeService.now() + (friendPay ? 24 : 2) * 3600_000,
        autoConfirmAt: null,
        logistics: { noLogistics: false, company: null, trackingNo: null, nodes: [] },
        reviewed: false,
        gift: null,
      };
      // 购物车来源:移除已购入的选中项
      const boughtCartIds =
        ck.source === 'cart'
          ? ck.sourceCartLineIds?.length
            ? ck.sourceCartLineIds
            : s.cart.filter((c) => c.selected && !c.invalid).map((c) => c.id)
          : [];
      set((st) => ({
        orders: [order, ...st.orders],
        chats: friendPay ? friendPayChats(st.chats, order, friendPay) : st.chats,
        checkout: friendPay ? null : st.checkout,
        coupons: st.coupons.map(c => c.id === couponId ? { ...c, used: true } : c),
        cart: st.cart.filter((c) => !boughtCartIds.includes(c.id)),
      }));
      return orderId;
    },
    setOrderAddress: (orderId, addressId) => {
      const addr = get().addresses.find(a => a.id === addressId);
      if (!addr) return;
      set(s => ({ orders: s.orders.map(o => o.id === orderId && o.status === 'pendingPayment'
        ? { ...o, ...shippingAddress(addr) } : o) }));
    },
    setOrderPayMethod: (orderId, payMethod, count = 3) => {
      set(s => ({ orders: s.orders.map(o => o.id === orderId && o.status === 'pendingPayment'
        ? { ...o, payMethod, friendPay: undefined,
          installments: payMethod === byInstallment ? splitInstallments(o.paidAmount, count) : undefined,
          paidInstallments: payMethod === byInstallment ? 0 as const : undefined } : o) }));
    },
    requestFriendPay: (orderId, friendPay) => {
      const order = get().orders.find(o => o.id === orderId);
      if (!order || order.status !== 'pendingPayment' || order.friendPay ||
          (order.payDeadline != null && order.payDeadline <= TimeService.now())) return false;
      set(s => ({
        chats: friendPayChats(s.chats, order, friendPay),
        orders: s.orders.map(o => o.id === orderId ? {
          ...o, payMethod: byFriend, friendPay, installments: undefined, paidInstallments: undefined,
          payDeadline: o.payDeadline ?? TimeService.now() + 24 * 3600_000,
        } : o),
      }));
      return true;
    },
    remindFriend: (orderId, channel) => {
      const order = get().orders.find(o => o.id === orderId);
      const request = order?.friendPay;
      if (!order || !request || order.status !== 'pendingPayment' ||
          (order.payDeadline != null && order.payDeadline <= TimeService.now())) return;
      set(s => ({
        chats: channel === '淘宝聊天' ? friendPayChats(s.chats, order, request, true) : s.chats,
        orders: s.orders.map(o => o.id === orderId
          ? { ...o, friendPay: { ...request, reminders: [...request.reminders, channel] } } : o),
      }));
    },
    cancelOrder: (orderId, reason) => {
      if (!reason.trim()) return;
      const order = get().orders.find(o => o.id === orderId && o.status === 'pendingPayment');
      if (!order) return;
      set(s => ({
        coupons: s.coupons.map(c => c.id === order.couponId ? { ...c, used: false } : c),
        orders: s.orders.map(o => o.id === orderId && o.status === 'pendingPayment'
        ? { ...o, status: 'cancelled' as const, friendPay: undefined, payDeadline: null, cancelReason: reason, cancelledAt: TimeService.now() }
        : o) }));
    },
    deleteCancelledOrder: (orderId) => {
      set(s => ({ orders: s.orders.filter(o => o.id !== orderId || o.status !== 'cancelled') }));
    },
    markOrderPaid: (orderId, fromCheckout = false) => {
      const order = get().orders.find(o => o.id === orderId);
      if (!order || order.status !== 'pendingPayment') return false;
      const payMethod = order.payMethod ?? '支付宝';
      if (payMethod === byFriend) return false;
      set((s) => ({
        orders: s.orders.map((o) =>
          o.id === orderId
            ? {
                ...o,
                status: 'pendingShip' as const,
                paidInstallments: o.installments ? 1 as const : undefined,
                payMethod,
                paidAt: TimeService.now(),
                payDeadline: null,
              }
            : o,
        ),
        checkout: fromCheckout ? null : s.checkout,
      }));
      return true;
    },

    // ---------- 订单 ----------
    confirmReceipt: (orderId) => {
      set((s) => ({
        orders: s.orders.map((o) =>
          o.id === orderId
            ? { ...o, status: 'completed' as const, completedAt: TimeService.now(), autoConfirmAt: null }
            : o,
        ),
      }));
    },
    extendReceipt: (orderId) => {
      set((s) => ({
        orders: s.orders.map((o) =>
          o.id === orderId && o.autoConfirmAt
            ? { ...o, autoConfirmAt: o.autoConfirmAt + 3 * 86400000 }
            : o,
        ),
      }));
    },
    buyAgain: (orderId) => {
      const order = get().orders.find((o) => o.id === orderId);
      if (!order) return;
      set((s) => {
        const entries: TbCartItem[] = order.lines.map((l: TbOrderLine) => ({
          id: genId('c'), itemId: l.itemId, skuDesc: l.skuDesc, qty: l.qty,
          price: l.price, selected: true, invalid: false, addedAt: TimeService.now(),
        }));
        return { cart: [...entries, ...s.cart] };
      });
    },
    deleteRefundRecord: (refundId) => {
      set((s) => ({ refunds: s.refunds.filter((r) => r.id !== refundId) }));
    },
    submitRefund: (orderId, refundType, reason) => {
      const order = get().orders.find((o) => o.id === orderId);
      if (!order || order.status === 'refunded') return;
      set((s) => ({
        refunds: [
          {
            id: genId('rf'), orderId,
            line: order.lines[0],
            shopName: order.shopName, shopBadge: order.shopBadge,
            refundType, reason,
            amount: order.installments?.[0] ?? order.paidAmount,
            // 模拟秒批
            status: 'success' as const,
            createdAt: TimeService.now(),
          },
          ...s.refunds,
        ],
        orders: s.orders.map((o) =>
          o.id === orderId ? { ...o, status: 'refunded' as const, paidInstallments: o.installments ? 0 as const : undefined } : o,
        ),
      }));
    },
    submitReview: (orderId, itemId, content) => {
      set((s) => ({
        myReviews: [
          { orderId, itemId, content, timestamp: TimeService.now() },
          ...s.myReviews,
        ],
        orders: s.orders.map((o) => (o.id === orderId ? { ...o, reviewed: true } : o)),
      }));
    },

    // ---------- 地址 ----------
    saveAddress: (addr) => {
      set((s) => {
        if (addr.id) {
          return {
            addresses: s.addresses.map((a) =>
              a.id === addr.id ? { ...a, ...addr, id: addr.id! } : a,
            ),
          };
        }
        return {
          addresses: [...s.addresses, { ...addr, id: genId('addr'), isDefault: false }],
        };
      });
    },
    setDefaultAddress: (addressId) => {
      set((s) => ({
        addresses: s.addresses.map((a) => ({ ...a, isDefault: a.id === addressId })),
      }));
    },

    // ---------- 店铺 / 消息 ----------
    toggleFollowShop: (shopId) => {
      set((s) => ({
        followedShops: s.followedShops.includes(shopId)
          ? s.followedShops.filter((x) => x !== shopId)
          : [shopId, ...s.followedShops],
      }));
    },
    joinShopMember: (shopId) => {
      set((s) => ({
        memberShops: s.memberShops.includes(shopId) ? s.memberShops : [...s.memberShops, shopId],
      }));
    },
    ensureShopChat: (shopId) => {
      const existing = get().chats.find((c) => c.shopId === shopId);
      if (existing) return existing.id;
      const shop = get().shops.find((s) => s.id === shopId);
      const chatId = `ch_${shopId}`;
      set((s) => ({
        chats: [
          {
            id: chatId, kind: 'shop' as const, shopId,
            name: shop ? shop.name : '店铺客服',
            avatar: shop ? shop.logo : '',
            unread: 0, isSticky: false,
            messages: [{
              id: genId('m'), sender: 'peer' as const, type: 'text' as const,
              content: `欢迎光临${shop ? shop.name : '本店'},请问有什么可以帮到宝的呢~`,
              timestamp: TimeService.now(),
            }],
          },
          ...s.chats,
        ],
      }));
      return chatId;
    },
    shareToContact: (phone, name, cards) => {
      if (!cards.length) return;
      const chat = userChat(get().chats, phone);
      const messages = cards.map(({ content, itemId }): TbChatMessage => ({
        id: genId('m'), sender: 'me', type: itemId ? 'itemCard' : 'text',
        itemId, content, timestamp: TimeService.now(),
      }));
      set(s => ({ chats: [
        { ...chat, name, messages: [...chat.messages, ...messages] },
        ...s.chats.filter(c => c.id !== chat.id),
      ] }));
    },
    sendChatMessage: (chatId, content, orderId) => {
      const chat = get().chats.find((c) => c.id === chatId);
      if (!chat || !content.trim()) return;
      const mine: TbChatMessage = {
        id: genId('m'), sender: 'me', type: 'text', content: content.trim(),
        ...(orderId && { orderId }),
        timestamp: TimeService.now(),
      };
      const replies: TbChatMessage[] = [];
      if (chat.kind === 'ai') {
        replies.push({
          id: genId('m'), sender: 'peer', type: 'text', content: aiReply(content),
          timestamp: TimeService.now() + 1000,
        });
      } else if (chat.kind === 'shop') {
        const order = get().orders.find(o => o.id === orderId && o.shopId === chat.shopId);
        const tracking = order?.logistics.trackingNo;
        let reply = '亲亲您好,客服这边收到啦,马上为您处理哦~';
        if (order && /发货|物流|快递|咨询订单/.test(content)) {
          if (order.status === 'refunded') reply = '该订单已退款，请在退款详情中查看。';
          else if (order.status === 'cancelled') reply = '该订单已取消。';
          else if (order.status === 'pendingPayment') reply = '该订单尚未付款，付款后安排发货。';
          else if (tracking) reply = '物流信息：' + (order.logistics.company ?? '') + ' ' + tracking;
          else reply = '该订单暂时没有物流单号，您可以在订单详情里查看进度。';
        } else if (order && /退款|退货/.test(content)) {
          reply = order.status === 'refunded' ? '已退款 ¥' + (order.installments?.[0] ?? order.paidAmount) : '请从该订单详情页提交退款申请。';
        }
        replies.push({
          id: genId('m'), sender: 'peer', type: 'text',
          content: reply,
          timestamp: TimeService.now() + 1000,
        });
      }
      set((s) => ({
        chats: s.chats.map((c) =>
          c.id === chatId ? { ...c, messages: [...c.messages, mine, ...replies] } : c,
        ),
      }));
    },
    sendChatPhoto: (chatId, shot) => {
      const message: TbChatMessage = { id: genId('m'), sender: 'me', type: 'image', content: '[图片]',
        screenshotId: shot.id, source: shot.source, timestamp: TimeService.now() };
      set(s => ({ chats: s.chats.map(c => c.id === chatId ? { ...c, messages: [...c.messages, message] } : c) }));
    },
    sendChatItemCard: (chatId, itemId) => {
      set((s) => ({
        chats: s.chats.map((c) =>
          c.id === chatId
            ? {
                ...c,
                messages: [
                  ...c.messages,
                  {
                    id: genId('m'), sender: 'me' as const, type: 'itemCard' as const,
                    content: '', itemId, timestamp: TimeService.now(),
                  },
                ],
              }
            : c,
        ),
      }));
    },
    confirmChatAddress: (chatId, messageId) => {
      set((s) => ({
        chats: s.chats.map((c) =>
          c.id === chatId
            ? {
                ...c,
                messages: [
                  ...c.messages.map((m) =>
                    m.id === messageId ? { ...m, confirmed: true } : m,
                  ),
                  {
                    id: genId('m'), sender: 'me' as const, type: 'text' as const,
                    content: '已确认收货地址', timestamp: TimeService.now(),
                  },
                ],
              }
            : c,
        ),
      }));
    },
    toggleChatSticky: (chatId) => {
      set((s) => ({
        chats: s.chats.map((c) => (c.id === chatId ? { ...c, isSticky: !c.isSticky } : c)),
      }));
    },
    deleteChat: (chatId) => {
      set((s) => ({ chats: s.chats.filter((c) => c.id !== chatId) }));
    },
    clearAllUnread: () => {
      set((st) => ({ chats: st.chats.map((c) => ({ ...c, unread: 0 })) }));
    },
    markChatRead: (chatId) => {
      set((s) => ({
        chats: s.chats.map((c) => (c.id === chatId ? { ...c, unread: 0 } : c)),
      }));
    },

    // ---------- 收藏 / 其他 ----------
    removeFavorite: (itemId) => {
      set((s) => ({ favorites: s.favorites.filter((f) => f !== itemId) }));
    },
    claimCenterCoupon: (title, amount, thresholdText) => {
      set((s) => {
        const claimed = s.claimedCenterCoupons ?? [];
        if (claimed.includes(title)) return {};
        return {
          claimedCenterCoupons: [...claimed, title],
          coupons: [
            { id: genId('cp'), title, amount, thresholdText,
              scope: '购物', validText: '618品类周专享', used: false },
            ...s.coupons,
          ],
        };
      });
    },
    claimHomeCoupon: () => {
      set((s) =>
        s.homeCouponClaimed
          ? {}
          : {
              homeCouponClaimed: true,
              coupons: [
                {
                  id: genId('cp'), title: '消费券', amount: 250, thresholdText: '满500可用',
                  scope: '购物', validText: '618 开门红专享', used: false,
                },
                ...s.coupons,
              ],
            },
      );
    },
  }),
  {
    persistName: `${manifest.id}_v${DATA_VERSION}`,
    partialize: (state) => {
      const result: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(state)) {
        if (typeof v !== 'function') result[k] = v;
      }
      return result as Partial<TaobaoState>;
    },
  },
);
