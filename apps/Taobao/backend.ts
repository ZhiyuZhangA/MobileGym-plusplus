import { TAOBAO_CONFIG } from './data';
import { useTaobaoStore } from './state';
import type { TaobaoState } from './types';

/** 后端保存的淘宝状态(src/mobile_backend/apps/taobao/model.py):不含商品目录,只有商品顺序 */
type TaobaoBackendState = Omit<
  TaobaoState,
  'shops' | 'items' | 'reviews' | 'hotSearch' | 'searchDiscover'
> & { itemOrder: string[] };

/** 用后端的状态覆盖 store;商品目录仍取自前端,只按 itemOrder 排序 */
export function applyTaobaoState({ itemOrder, ...state }: TaobaoBackendState): void {
  const items = itemOrder.map((id) => {
    const item = TAOBAO_CONFIG.items.find((i) => i.id === id);
    if (!item) throw new Error(`Taobao item not found: ${id}`);
    return item;
  });
  useTaobaoStore.setState({ ...state, items });
}

/** 从 store 读出要交给后端的状态;store 里的函数在转成 JSON 时会自动去掉 */
export function readTaobaoState(): TaobaoBackendState {
  const { shops, items, reviews, hotSearch, searchDiscover, ...state } = useTaobaoStore.getState();
  return { ...state, itemOrder: items.map((item) => item.id) };
}
