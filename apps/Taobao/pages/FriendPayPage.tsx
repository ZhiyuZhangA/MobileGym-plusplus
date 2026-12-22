import React from 'react';
import { useParams } from 'react-router-dom';
import { Bell, CircleHelp, MessageCircle, MessagesSquare, UserRound } from 'lucide-react';
import * as TimeService from '@/os/TimeService';
import { KeyboardService } from '@/os/keyboard/KeyboardService';
import { usePageState } from '@/os/hooks/usePageState';
import { TopBar, usePanel, useToast } from '../components/ui';
import { useTaobaoGestures } from '../hooks/useTaobaoGestures';
import { useTaobaoStore } from '../state';
import { commitDraft, useDraftField } from '../working';
import { formatCountdown, maskPhone } from '../utils/format';
import { byFriend } from '../utils/payment';

export function FriendPayPage() {
  const { searchParams, value: panel, open } = usePanel();
  const { back, go } = useTaobaoGestures();
  const orderId = searchParams.get('orderId');
  const order = useTaobaoStore(s => s.orders.find(o => o.id === orderId));
  const checkout = useTaobaoStore(s => s.checkout);
  const scope = ['orders', orderId ?? 'new', 'friendPay'];
  const [phone, setPhone] = useDraftField(scope, 'helperPhone', '');
  const [error, setError] = useDraftField(scope, 'helperError', '');
  const submitted = React.useRef(false);
  const amount = orderId ? order?.paidAmount :
    checkout && checkout.lines.reduce((sum, line) => sum + line.qty * line.price, 0) - (checkout.couponDiscount ?? 0);
  const validPhone = /^\d{11}$/.test(phone);

  const send = () => {
    if (!validPhone) return setError('请输入 11 位数字手机号');
    if (order?.payDeadline != null && order.payDeadline <= TimeService.now()) return setError('订单已超时');
    setError('');
    open('confirm');
  };

  const confirm = () => {
    if (!validPhone || submitted.current) return;
    submitted.current = true;
    const request = { phone, requestedAt: TimeService.now(), reminders: [] };
    let id = '';
    commitDraft(scope, () => {
      const store = useTaobaoStore.getState();
      if (orderId) {
        if (store.requestFriendPay(orderId, request)) id = orderId;
      } else if (store.checkout?.payMethod === byFriend) {
        id = store.createOrder(store.checkout.couponId, request);
      }
    });
    if (id) go('friend.sent', { orderId: id });
    else {
      submitted.current = false;
      setError('订单已失效，请返回核对订单');
      back();
    }
  };

  return <div className="flex h-full flex-col bg-white text-[#171c26]">
    <TopBar title="帮我付" />
    <div className="min-h-0 flex-1 overflow-auto px-6 pb-6">
      <div className="mb-10 mt-10 text-center">
        <div className="text-sm text-gray-500">订单金额</div>
        <div className="mt-2 text-[40px] font-semibold leading-tight"><span className="text-2xl">¥ </span>{amount?.toFixed(2) ?? '--'}</div>
      </div>
      <label className="block font-semibold">手机号查找帮付人
        <input type="tel" inputMode="numeric" placeholder="请输入帮付人手机号"
          data-action="friendPay.phone" value={phone} onChange={e => {
            setPhone(e.target.value);
            setError('');
          }}
          className="mt-3 h-12 w-full rounded-lg bg-[#f5f6f8] px-4 text-base font-normal outline-none focus:ring-1 focus:ring-orange-400" />
      </label>
      <div className="min-h-12 py-2 text-sm">
        {error && <span role="alert" className="text-red-500">{error}</span>}
      </div>
      <button className="h-12 w-full rounded-xl bg-gradient-to-r from-[#ff8600] to-[#ff5000] font-semibold text-white disabled:opacity-50"
        data-action="friendPay.send" data-keep-keyboard onPointerDown={e => e.preventDefault()}
        disabled={!phone || !amount || !!order?.friendPay} onClick={() => {
          (document.activeElement as HTMLElement)?.blur();
          KeyboardService.hide();
          send();
        }}>发送</button>
    </div>
    {panel === 'confirm' && validPhone && <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/45 px-9">
      <div role="dialog" aria-label="确认发送" className="w-full rounded-2xl bg-white pt-6 text-center">
        <div className="px-3 text-base font-semibold">确认发送给 {phone}？</div>
        <div className="mb-5 mt-2 text-sm text-gray-500">代付金额 ¥{amount?.toFixed(2)}</div>
        <div className="flex border-t border-gray-100">
          <button className="h-12 flex-1 border-r border-gray-100" onClick={() => back()}>取消</button>
          <button className="h-12 flex-1 font-semibold text-[#ff5000]" data-action="friendPay.confirm" onClick={confirm}>确定</button>
        </div>
      </div>
    </div>}
  </div>;
}

const channels = [
  { name: '淘宝聊天', color: '#ff6241', Icon: MessageCircle },
  { name: 'QQ', color: '#42a5f5', Icon: Bell },
  { name: '微信', color: '#51cd10', Icon: MessagesSquare },
];

export function FriendPayWaitingPage() {
  const { orderId = '' } = useParams();
  const order = useTaobaoStore(s => s.orders.find(o => o.id === orderId));
  const friend = order?.friendPay;
  const remind = useTaobaoStore(s => s.remindFriend);
  const { go } = useTaobaoGestures();
  const [toast, showToast] = useToast();
  const [info, setInfo] = usePageState('helpInfo', false);
  const [, tick] = React.useReducer(n => n + 1, 0);
  const left = (order?.payDeadline ?? 0) - TimeService.now();
  const active = !!friend && left > 0 && order?.status === 'pendingPayment';
  React.useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [active]);
  return <div className="flex h-full flex-col bg-[#f2f5f8] text-[#161b29]">
    <TopBar title="帮我付-等待付款页面" transparent />
    <div className="min-h-0 flex-1 overflow-auto px-4 pb-6 text-center">
      <h2 className="mt-12 text-[27px] font-bold">{active ? '发起成功，待付款' : '代付已结束'}</h2>
      <div className="mt-2 text-sm text-gray-500">{active ? '剩余支付时间 ' + formatCountdown(left) : '请查看订单状态'}</div>
      <div className="mt-5 flex gap-2 font-semibold">
        <button className="h-11 flex-1 rounded-md bg-white text-gray-600" onClick={() => go('tabbar.home-open', {}, { popTo: '/', popToInclusive: true })}>回首页逛逛</button>
        <button className="h-11 flex-1 rounded-md bg-[#ff6000] text-white" onClick={() => go('friend.detail', { orderId })}>查看订单</button>
      </div>
      {active && <div className="mt-6 rounded-lg bg-white px-4 pb-9 pt-4">
        <button className="ml-auto flex items-center gap-1 text-sm text-gray-500" onClick={() => setInfo(!info)}><CircleHelp size={15} />帮付说明</button>
        {info && <p className="mt-3 rounded-lg bg-orange-50 p-3 text-left text-sm">对方完成付款后订单才会生效。可在订单详情取消代付，改为自己付款。提醒仅在模拟环境中记录。</p>}
        <div className="mx-auto mt-1 flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-orange-200 to-orange-500 text-white"><UserRound size={30} /></div>
        <div className="mt-2 text-sm">淘宝用户 · {maskPhone(friend.phone)}</div>
        <div className="mt-4 font-semibold">还没有人帮你付款，提醒Ta</div>
        <div className="mt-7 flex justify-evenly">
          {channels.map(({ name, color, Icon }) => <button key={name} data-action="friendPay.remind" onClick={() => {
            remind(orderId, name);
            showToast(name === '淘宝聊天' ? '已发送淘宝聊天提醒' : '已记录' + name + '提醒');
          }} className="flex flex-col items-center gap-2 text-xs text-gray-500">
            <span className="flex h-11 w-11 items-center justify-center rounded-full text-white" style={{ backgroundColor: color }}><Icon size={24} fill="currentColor" /></span>
            {name}
          </button>)}
        </div>
      </div>}
    </div>
    {toast}
  </div>;
}
