import React, { useCallback, useEffect, useRef } from 'react';
import { useNavigate, useLocation, UNSAFE_NavigationContext } from 'react-router-dom';
import { AppNavigatorRegistry } from '../../../os/AppNavigatorRegistry';
import { useAppNavigationHandler } from '../../../os/hooks/useAppNavigationHandler';
import { useActivityContext } from '../../../os/ActivityContext';
import { pendingPayment } from '../../../os/backendClient';
import type { DescribePage } from '../../../os/backendPage';
import { useAlipayStore } from '../state';

const describePage: DescribePage = (route, state) => {
  const [path, query] = route.split('?');
  if (['/chat', '/contacts/profile', '/pay/transfer/amount'].includes(path)) {
    const params = new URLSearchParams(query);
    const id = params.get('contactId') ?? params.get('id')?.replace(/^conv_p_/, '');
    const person = useAlipayStore.getState().contacts.find(c => String(c.id) === id);
    if (person) return {
      navigation: { page: path, panel: params.get('modal') },
      object: { type: 'Contact', identity: { account: person.account, name: person.name } },
    };
  }
  if (path === '/pay/cashier') {
    const panel = state.cancelDialogOpen ? 'cancel' : new URLSearchParams(query).get('modal');
    return { navigation: { page: 'CashierPage', panel } };
  }
  if (path.startsWith('/bill/detail/')) {
    const bill = useAlipayStore.getState().transferRecords.find(r => r.id === path.split('/').pop());
    return { navigation: { page: 'BillDetailPage' }, object: { type: 'Bill', identity: {
      merchant: bill?.counterpartyName, subject: bill?.subject, amount: bill?.delta, method: bill?.paymentMethod,
    } } };
  }
  return { navigation: { page: path === '/bill' ? 'BillsPage' : path } };
};

// 标准 App 桥接：系统返回/路由观测/（可选）外部导航
export const AlipayNavigationHandler: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { activityId } = useActivityContext();
  const { navigator } = React.useContext(UNSAFE_NavigationContext);
  const historyIndexRef = useRef(0);

  useEffect(() => {
    const memoryNavigator = navigator as any;
    if (typeof memoryNavigator?.index === 'number') {
      historyIndexRef.current = memoryNavigator.index;
    }
  }, [location, navigator]);

  const handleBackPress = useCallback((): boolean => {
    if (pendingPayment()) return true;
    const memoryNavigator = navigator as any;
    const currentIndex =
      typeof memoryNavigator?.index === 'number' ? memoryNavigator.index : historyIndexRef.current;

    if (currentIndex > 0) {
      navigate(-1);
      return true;
    }
    return false;
  }, [navigate, navigator]);

  // Per-activity navigation registration (activity-system level)
  useEffect(() => {
    // 默认 replace=true 兼容已有调用，但尊重显式 { replace: false }（singleTask 启动需要 push 才能保留 '/' 在历史栈底）。
    const navFn = (path: string, opts?: { replace?: boolean }) => {
      navigate(path, { replace: opts?.replace ?? true });
    };
    AppNavigatorRegistry.registerActivity(activityId, { navigate: navFn, back: handleBackPress }, 'alipay');

    return () => {
      AppNavigatorRegistry.unregisterActivity(activityId);
    };
  }, [activityId, handleBackPress, navigate]);

  // Per-app navigation registration (app-lifecycle level)
  useAppNavigationHandler('alipay', { onBack: handleBackPress, describePage });

  return null;
};
