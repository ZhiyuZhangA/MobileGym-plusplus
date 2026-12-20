import { useEffect, useRef } from 'react';
import { useActivityContext } from '../ActivityContext';
import type { ActivityResult, IntentPayload } from '../types/manifest';

type Handler = (result: ActivityResult, intent: IntentPayload) => void;

/** 各 App 登记的处理函数,按 "appId:action" */
const handlers = new Map<string, Handler>();

/**
 * 页面登记:我用这个 action 打开的页面(startActivityForResult)返回结果后做什么。
 * 手机从后端恢复时,那个页面会被重新打开,结果仍交给这里登记的函数,
 * 所以它要用的数据(如订单号)得从 intent 里取,不能用点击时的变量。
 */
export function useActivityResult(action: string, handler: Handler): void {
  const { appId } = useActivityContext();
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const key = `${appId}:${action}`;
    handlers.set(key, (result, intent) => handlerRef.current(result, intent));
    return () => {
      handlers.delete(key);
    };
  }, [appId, action]);
}

/** 把结果交给 appId 登记的处理函数 */
export function deliverResult(appId: string, intent: IntentPayload, result: ActivityResult): void {
  const handler = handlers.get(`${appId}:${intent.action}`);
  if (!handler) {
    console.error(`[OS] ${appId} has no handler for the result of ${intent.action}`);
    return;
  }
  handler(result, intent);
}
