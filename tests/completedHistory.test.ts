import { createElement, useContext } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, UNSAFE_NavigationContext, type Navigator } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { syncTracker } from '../os/utils/memoryHistoryTracker';

// Router disables useNavigate during server rendering. Dispatch to the same
// MemoryRouter navigator directly so the test can inspect its actual history.
vi.mock('react-router-dom', async importOriginal => {
  const router = await importOriginal<typeof import('react-router-dom')>();
  return {
    ...router,
    useNavigate: () => {
      const { navigator } = useContext(router.UNSAFE_NavigationContext);
      return (url: string | number, options?: { replace?: boolean }) => {
        if (typeof url === 'number') return navigator.go(url);
        if (options?.replace) navigator.replace(url);
        else navigator.push(url);
      };
    },
  };
});

type NavigationHook = () => { go(id: string, params: Record<string, string>): void; back(): void };
type AppNav = { useAppNavigate: NavigationHook; useEbayNavigation?: NavigationHook };
const apps = import.meta.glob<AppNav>('../apps/*/navigation.ts');
type Memory = Navigator & { index: number; location: { pathname: string; search: string } };

it.each(Object.keys(apps))('%s ordinary back preserves the parent and its query', async path => {
  const app = await apps[path]();
  const useNavigation = app.useEbayNavigation ?? app.useAppNavigate;
  function Probe() {
    const memory = useContext(UNSAFE_NavigationContext).navigator as Memory;
    useNavigation().back();
    expect(memory.index).toBe(1);
    expect(memory.location.pathname + memory.location.search).toBe('/parent?tab=2');
    return null;
  }
  const initialEntries = ['/', '/parent?tab=2', '/form?modal=open'];
  renderToStaticMarkup(createElement(MemoryRouter, { initialEntries }, createElement(Probe)));
});

async function complete(app: string, steps: string[], action: string) {
  const { useAppNavigate } = await apps[`../apps/${app}/navigation.ts`]();
  const stack: string[] = [];
  function Probe() {
    const memory = useContext(UNSAFE_NavigationContext).navigator as Memory;
    const { go } = useAppNavigate();
    memory.go(-memory.index);
    for (let i = 0; i < steps.length; i++) {
      if (i) memory.go(1);
      syncTracker(memory, memory.location);
    }
    go(action, { orderId: '42', id: '42', selectedArtists: '[]' });
    while (true) {
      stack.unshift(memory.location.pathname + memory.location.search);
      if (!memory.index) break;
      memory.go(-1);
    }
    return null;
  }
  renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: steps }, createElement(Probe)));
  return stack;
}

const flows: [string, string, string[], string][] = [
  ['Alipay', 'transfer.success.open', ['/pay/transfer/to-account', '/pay/transfer/amount?contactId=a', '/pay/transfer/amount?contactId=a&modal=password'], '/pay/transfer/success'],
  ['Alipay', 'balance.recharge.success.open', ['/balance/recharge', '/balance/recharge?modal=multi', '/balance/recharge?modal=multiPay'], '/balance/recharge/success'],
  ['Taobao', 'pay.success-open', ['/item/5?panel=sku', '/order/confirm', '/order/confirm?panel=pay'], '/order/success/42'],
  ['Taobao', 'pay.pending-open', ['/item/5?panel=sku', '/order/confirm'], '/orders/42'],
  ['Jingdong', 'confirm.pay-done', ['/item/5?panel=sku', '/order-confirm', '/order-confirm?panel=pay'], '/pay-success'],
  ['Ctrip', 'cashier.pay', ['/hotel/42/booking', '/cashier'], '/cashier/success'],
  ['Dianping', 'pay.success', ['/order/confirm', '/order/pay'], '/order/success'],
  ['Xianyu', 'order.paySuccess-open', ['/order/confirm', '/order/pay'], '/order/success/42'],
  ['Maoyan', 'cashier.confirm-submit', ['/seat/5?agree=open', '/order/confirm', '/pay'], '/pay/success'],
  ['Vipshop', 'return.confirm-open', ['/orders/42/refund', '/orders/42/refund/return'], '/orders/42/refund/progress'],
  ['Railway12306', 'refundConfirm.refundSuccess', ['/refund-confirm', '/refund-confirm?dialog=refundNotice'], '/refund-success'],
  ['Pinduoduo', 'paypwd.pay.done', ['/item/5?panel=sku', '/item/5?panel=pay', '/item/5?panel=pwd'], '/pay-success'],
  ['Pinduoduo', 'paypwd.pay.done', ['/item/5?panel=sku', '/item/5?panel=pay'], '/pay-success'],
  ['Luckin', 'order.submit-open', ['/order/confirm'], '/order/42'],
  ['Luckin', 'pay.success-open', ['/order/42?pay=1'], '/order/42/success'],
  ['Luckin', 'success.detail-open', ['/order/42', '/order/42/success'], '/order/42'],
  ['Didi', 'trip.finish.open', ['/call/waiting', '/trip/driver', '/trip/ongoing'], '/trip/finish'],
  ['Ximalaya', 'purchase.confirm', ['/member-purchase'], '/pay-success'],
  ['Douban', 'market.orderConfirm.payResult-open', ['/market/orderConfirm'], '/market/payResult/42'],
  ['Keep', 'course.complete.open', ['/course/training'], '/course/complete'],
  ['Spotify', 'auth.signup.complete.open', ['/login-landing', '/signup', '/signup/email', '/signup/artists'], '/signup/complete'],
];

it.each(flows)('%s %s removes finished steps only', async (app, action, steps, result) => {
  const origin = ['/', steps[0], '/previous?tab=2'];
  const stack = await complete(app, [...origin, ...steps], action);
  expect(stack.slice(0, -1)).toEqual(origin);
  expect(stack.at(-1)?.split('?')[0]).toBe(result);
});

it('returns to chat when transfer was initiated from chat', async () => {
  const chat = '/chat?contactId=42';
  const stack = await complete('Alipay', ['/', chat, '/pay/transfer/amount?contactId=42',
    '/pay/transfer/amount?contactId=42&modal=password'], 'transfer.success.open');
  expect(stack).toEqual(['/', chat, '/pay/transfer/success']);
});
