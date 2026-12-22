import { matchPath } from 'react-router-dom';
import type { DescribePage } from '@/os/backendPage';
import { NAVIGATION_DECLARATION } from './navigation.declaration';
import { useTaobaoStore } from './state';

// Use the same route declarations as the app. Only the current location is an
// anchor. The navigation history remains private to snapshot restoration.
export const describeTaobaoPage: DescribePage = (route, state) => {
  const [path, query] = route.split('?');
  const search = new URLSearchParams(query);
  const entry = NAVIGATION_DECLARATION.routes.find(r => matchPath(r.path, path));
  const page = entry?.component ?? 'HomePage';
  const params = entry && matchPath(entry.path, path)?.params;
  const selection: Record<string, unknown> = {};
  for (const key of ['tab', 'sort', 'mode', 'manage', 'q', 'type']) {
    if (search.has(key)) selection[key] = search.get(key);
  }
  for (const key of ['tab', 'scope', 'manage', 'reviewTag', 'prefs', 'searchOpen', 'deleteMode']) {
    if (state[key] != null) selection[key] = state[key];
  }
  const panel = state.confirming ? 'addressConfirmation' : state.reasonOpen ? 'reason'
    : search.get('region') === 'open' ? 'region' : search.get('panel');
  const navigation = { page, panel, selection };
  const order = params?.orderId ?? search.get('orderId') ?? search.get('order');
  const parents = order ? [{ type: 'Order', identity: { id: order } }] : [];
  if (page === 'FriendPayPage' || page === 'FriendPayWaitingPage') {
    const request = useTaobaoStore.getState().orders.find(o => o.id === order)?.friendPay;
    return { navigation, object: { type: 'FriendPay', parents, identity: { phone: request?.phone ?? state.helperPhone ?? '' } } };
  }
  if (page === 'AddressEditPage' || state.confirming) {
    const id = (state.confirming as { id?: string } | null)?.id ?? search.get('id');
    const field = panel === 'region' ? 'region' : typeof state.activeField === 'string' ? state.activeField : undefined;
    return { navigation, object: { type: 'Address', identity: id ? { id } : { new: true }, parents, field } };
  }
  if (order) return { navigation, object: { type: 'Order', identity: { id: order } } };
  if (params?.itemId) return { navigation, object: { type: 'Product', identity: { id: params.itemId } } };
  if (params?.shopId) return { navigation, object: { type: 'Shop', identity: { id: params.shopId } } };
  if (params?.chatId) {
    const chat = useTaobaoStore.getState().chats.find(c => c.id === params.chatId);
    const identity = chat?.phone ? { phone: chat.phone } : { id: params.chatId };
    return { navigation, object: { type: 'Chat', identity } };
  }
  if (page === 'CartPage' && state.cartTarget) {
    const target = state.cartTarget as { id: string; field: string };
    const row = useTaobaoStore.getState().cart.find(item => item.id === target.id);
    if (row) return { navigation, object: {
      type: 'CartItem', identity: { id: row.id, itemId: row.itemId, sku: row.skuDesc }, field: target.field,
      parents: [{ type: 'Cart' }, { type: 'Product', identity: { id: row.itemId } }],
    } };
  }
  if (page === 'OrderConfirmPage') {
    const checkout = useTaobaoStore.getState().checkout;
    if (checkout) return { navigation, object: { type: 'Checkout', identity: {
      shopId: checkout.shopId, products: checkout.lines.map(l => ({ itemId: l.itemId, sku: l.skuDesc })),
    } } };
  }
  return { navigation };
};
