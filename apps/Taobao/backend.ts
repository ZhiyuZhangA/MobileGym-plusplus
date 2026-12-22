import { TAOBAO_CONFIG } from './data';
import { useTaobaoStore } from './state';
import type { TaobaoState } from './types';

type Catalog = Pick<TaobaoState, 'shops' | 'items' | 'reviews' | 'hotSearch' | 'searchDiscover'>;
type TaobaoBackendState = Omit<TaobaoState, keyof Catalog> & { itemOrder: string[]; catalog?: Catalog };

/** Always rebuild from the seed, including when restoring a phone without any additions. */
export function applyTaobaoState({ itemOrder, catalog, ...state }: TaobaoBackendState): void {
  const byId = new Map([...TAOBAO_CONFIG.items, ...(catalog?.items ?? [])].map(item => [item.id, item]));
  const counts = new Map<string, number>();
  for (const review of catalog?.reviews ?? []) {
    counts.set(review.itemId, (counts.get(review.itemId) ?? 0) + 1);
  }
  const items = itemOrder.map((id) => {
    const item = byId.get(id);
    if (!item) throw new Error(`Taobao item not found: ${id}`);
    const added = counts.get(id) ?? 0;
    return added ? { ...item, reviewCount: item.reviewCount + added } : item;
  });
  // Keep the original delta on the store so readTaobaoState sends it back unchanged.
  const hydrated = {
    ...state, catalog, items,
    shops: [...TAOBAO_CONFIG.shops, ...(catalog?.shops ?? [])],
    reviews: [...(catalog?.reviews ?? []), ...TAOBAO_CONFIG.reviews],
    hotSearch: [...TAOBAO_CONFIG.hotSearch, ...(catalog?.hotSearch ?? [])],
    searchDiscover: [...TAOBAO_CONFIG.searchDiscover, ...(catalog?.searchDiscover ?? [])],
  };
  useTaobaoStore.setState(hydrated);
}

/** 从 store 读出要交给后端的状态;store 里的函数在转成 JSON 时会自动去掉 */
export function readTaobaoState(): TaobaoBackendState {
  const { shops, items, reviews, hotSearch, searchDiscover, ...state } = useTaobaoStore.getState();
  return { ...state, itemOrder: items.map((item) => item.id) };
}
