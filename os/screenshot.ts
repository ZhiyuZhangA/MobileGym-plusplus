import { NotificationService } from './NotificationService';
import { getPages } from './backendPage';
import { saveScreenshot } from './backendSystem';
import { now } from './TimeService';

let pending: Promise<void> | undefined;
export const pendingScreenshot = () => pending;

export function captureScreenshot() {
  if (pending) return;
  const page = getPages().at(-1);
  const source = page ? page.app + page.route.split('?')[0] : 'launcher';
  pending = (async () => {
    const { toJpeg } = await import('html-to-image');
    const root = document.getElementById('root')!;
    const image = await toJpeg(root, {
      pixelRatio: 1, quality: 0.93, skipFonts: true, backgroundColor: '#fff',
      filter: node => !(node instanceof HTMLElement) ||
        (!node.hasAttribute('data-system-shade') && getComputedStyle(node).display !== 'none' &&
         getComputedStyle(node).visibility !== 'hidden'),
    });
    if (!image.startsWith('data:image/jpeg;base64,')) throw new Error('Empty screen');
    saveScreenshot({ id: crypto.randomUUID(), timestamp: now(), source, image });
    NotificationService.push({ title: '已保存截屏', body: '可在聊天中选择图片发送' });
  })().catch(error => {
    console.error('Screenshot failed', error);
    NotificationService.push({ title: '截屏失败，请重试' });
  }).finally(() => { pending = undefined; });
}
