/** 状态后端(src/mobile_backend)的地址 */
export const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || 'http://127.0.0.1:8010';

/** 半个表情符号(屏幕键盘退格会留下):后端存得进却读不出,发送前换成 U+FFFD */
const HALF_CHAR = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** 这台手机的编号,来自网址 ?phone=<id>;没有则不使用后端 */
export function getPhoneId(): string | null {
  return new URLSearchParams(globalThis.location?.search).get('phone');
}

/** 读写这台手机在后端的数据;path 例如 'taobao/state' */
export async function callBackend(method: 'GET' | 'PUT', path: string, body?: unknown) {
  const phoneId = getPhoneId();
  if (!phoneId) throw new Error('The backend needs ?phone=<id> in the page URL');
  const url = `${BACKEND_URL}/phones/${encodeURIComponent(phoneId)}/${path}`;
  const text = JSON.stringify(body, (_key, value) =>
    typeof value === 'string' ? value.replace(HALF_CHAR, '\uFFFD') : value,
  );
  const response = await fetch(url, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: text,
  });
  if (!response.ok) throw new Error(`${method} ${url}: ${response.status}`);
  return response.status === 204 ? undefined : response.json();
}

let writes: Promise<void> = Promise.resolve();
// A checkout includes a request, store refresh and the return to the calling app.
// Keep this outside 'writes': the checkout itself drains earlier writes.
let payment: Promise<void> | undefined;
export function submitPayment(submit: () => Promise<void>) {
  if (!payment) payment = submit().finally(() => { payment = undefined; });
}
export function pendingPayment() { return payment; }
let stopped = false;
/** 没写成功的 path;同一个 path 后来写成功了就不算 */
const failed = new Map<string, unknown>();

/** 把手机里的变化写到后端;排队发送,保证先后顺序 */
export function writeBackend(path: string, body: unknown): void {
  if (stopped) return;
  writes = writes
    .then(() => callBackend('PUT', path, body))
    .then(() => void failed.delete(path))
    .catch((error) => {
      failed.set(path, error);
      console.error(`[Backend] ${path} not saved:`, error);
    });
}

/** 等排队的写入全部发完;有没写成功的就抛错,说明后端已经和手机不一致 */
export async function backendWritten(): Promise<void> {
  // Another write can join the queue while the preceding request is in flight.
  let pending;
  do {
    pending = writes;
    await pending;
  } while (pending !== writes);
  if (failed.size) throw failed.values().next().value;
}

// Only the embedded viewer on this phone's backend can request a sync or navigation.
if (typeof window !== 'undefined' && window.parent !== window && getPhoneId()) {
  window.addEventListener('message', async (event) => {
    if (event.source !== window.parent || event.origin !== new URL(BACKEND_URL).origin) return;
    const port = event.ports[0];
    if (!port || event.data?.phone !== getPhoneId() || event.data?.type !== 'rewind-viewer') return;
    const sim = window.__SIM__;
    const os = window.__OS__;
    if (!sim || !os) return port.postMessage({ ready: false });
    try {
      await sim.waitForData(['taobao']);
      switch (event.data.command) {
        case 'alipay': os.launchApp('alipay'); break;
        case 'taobao': os.launchApp('taobao'); break;
        case 'redbook': os.launchApp('redbook'); break;
        case 'dida': os.launchApp('dida'); break;
        case 'clock': os.launchApp('clock'); break;
        case 'notes': os.launchApp('notes'); break;
        case 'ctrip': os.launchApp('ctrip'); break;
        case 'gmail': os.launchApp('gmail'); break;
        case 'sms': os.launchApp('sms'); break;
        case 'slack': os.launchApp('slack'); break;
        case 'gallery': os.launchApp('gallery'); break;
        case 'file_manager': os.launchApp('file_manager'); break;
        case 'calendar': os.launchApp('calendar'); break;
        case 'back': os.handleBack(); break;
        case 'home': os.goHome(); break;
        case 'ready':
        case 'sync': break;
        default: return;
      }
      // Allow page effects and the queued reportPages microtask to publish their writes.
      await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      await sim.backendWritten(event.data.command !== 'ready');
      port.postMessage({ ready: true });
    } catch (error) {
      port.postMessage({ error: String(error) });
    }
  });
}

/** 重置手机会清空 App 数据、关掉所有 App,这些不能写到后端。重新加载网页后恢复写入 */
export function stopBackendWrites(): void {
  stopped = true;
}
