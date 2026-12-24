import type { DescribePage } from '@/os/backendPage';
import { useCtripStore } from './state';
import type { CtripState } from './types';

const fields = [
  'user','hotelCity','hotelReviews','settings','travelers','contacts','orders','notifications',
  'searchHistory','favoriteHotels','favoriteAttractions','browseHistory','pinnedChats',
  'invoiceJobs','flightPriceAlerts','taskAudit','pendingId',
] as const;
type Saved = Pick<CtripState, typeof fields[number]>;
export function readCtripState(): Saved {
  const state = useCtripStore.getState();
  return Object.fromEntries(fields.map(key => [key, state[key]])) as Saved;
}
export function applyCtripState(data: Saved) {
  useCtripStore.setState({ ...data, _csLog: [] });
}

export const describeCtrip: DescribePage = (route, state) => {
  const [path, search] = route.split('?');
  const params = new URLSearchParams(search);
  const [, section, id, step] = path.split('/');
  const store = useCtripStore.getState();
  const flight = section === 'flight' && store.flights.find(f => f.id === id);
  const hotel = section === 'hotel' && store.hotels.find(h => h.id === id);
  const orderId = section === 'orders' ? id : section === 'cashier' ? params.get('orderId') || store.pendingId : null;
  const order = store.orders.find(o => o.id === orderId);
  const selection: Record<string, unknown> = {};
  for (const key of ['from','to','date','city','q','fare','addon','checkIn','checkOut','direct','rooms',
    'adults','children','period','sort','directOnly','chips','priceId','starFilter','moreTag','stage','month']) {
    const value = state[key] ?? params.get(key);
    if (value != null) selection[key] = value;
  }
  const target = flight ? { type:'Flight', identity:{flightNo:flight.flightNo, from:flight.from, to:flight.to} }
    : hotel ? { type:'Hotel', identity:{city:hotel.city, name:hotel.name,
        room:hotel.rooms.find(r=>r.id===params.get('roomId'))?.name} }
    : order ? { type:'Booking', identity:{title:order.title, subtitle:order.subtitle, date:order.date} } : undefined;
  return {navigation:{ page: target ? section + '/' + (step || (section==='cashier' ? id || 'pay' : 'detail')) : path,
    panel:params.get('panel'), selection }, object:target };
};

export function expireTravelBookings(timestamp: number) {
  const {orders,pendingId} = useCtripStore.getState();
  const expired = orders.filter(o => o.status==='unpaid' && o.deadline && o.deadline<=timestamp);
  if (!expired.length) return;
  useCtripStore.setState({
    pendingId: expired.some(o=>o.id===pendingId) ? null : pendingId,
    orders: orders.map(o=>expired.includes(o) ? {
      ...o, status:'cancelled', statusText:'已超时取消', deadline:null,
    } : o),
  });
}
