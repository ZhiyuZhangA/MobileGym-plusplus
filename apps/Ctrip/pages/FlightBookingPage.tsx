import React from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { usePageState } from '@/os/hooks/usePageState';
import { maskIdCard, useCtripStore } from '../state';
import { useCtripGestures } from '../hooks/useCtripGestures';
import { TopBar, Price, BottomSheet, usePanel } from '../components/ui';
import { flightPriceOn, isFlightAvailableOn, flightAddons, canDepart } from '../utils/flightAvailability';
import { systemMonthDay, travelDate } from '../utils/travelDate';

const policies = [
  { label:'不购买保险', price:0 },
  { label:'航意航延组合险', price:30 },
  { label:'尊享全保', price:60 },
];
const steps = ['填写信息','选择服务','核对订单'];
const field = 'w-full rounded-xl bg-[#f3f6fa] px-3 py-3 text-[15px] border-none';
const action = 'rounded-full bg-[#0086f6] py-3 text-white font-semibold w-full';

export default function FlightBookingPage() {
  const { no } = useParams();
  const [sp, replace] = useSearchParams();
  const date = sp.get('date') || systemMonthDay(1);
  const { go, backOr } = useCtripGestures();
  const { value: panel, open, close } = usePanel();
  const flight = useCtripStore(s => s.flights.find(f => f.id === no));
  const travelers = useCtripStore(s => s.travelers);
  const stage = sp.get('stage')==='2' ? 2 : sp.get('stage')==='1' ? 1 : 0;
  const setStage = (step:number) => {
    const params = new URLSearchParams(sp);
    params.set('stage',String(step));
    replace(params,{replace:true});
  };
  const [ids, select] = usePageState('passengers',(sp.get('passengers') || '').split(',').filter(Boolean));
  const passengers = travelers.filter(p => ids.includes(p.id));
  const [contact, setContact] = usePageState('contact',passengers[0]?.phone || '');
  const [insurance, setInsurance] = usePageState('insurance',policies[0].label);
  const [name, setName] = usePageState('passengerName','');
  const [documentNo, setDocument] = usePageState('document','');
  const [error, warn] = usePageState('validation','');
  const submitted = React.useRef(false);
  const addon = flightAddons.find(x=>x.id===sp.get('addon')) || flightAddons[0];
  const policy = policies.find(x=>x.label===insurance) || policies[0];
  const flexible = sp.get('fare') === 'flex';
  const fare = flexible ? '经济舱 灵活' : '经济舱 特价';
  const price = flight ? flightPriceOn(flight,date) + (flexible ? 320 : 0) : 0;
  const count = passengers.length;
  const amount = (price + addon.price + policy.price) * count;
  const record = useCtripStore(s=>s.recordTaskAudit);
  React.useEffect(()=>{
    if (flight) record('flightBookingDraft',{flightId:flight.id, flightNo:flight.flightNo,
      from:flight.from, to:flight.to, date, amount, fare, count});
  },[record,flight,date,amount,fare,count]);

  if (!flight || !isFlightAvailableOn(flight,date) || !canDepart(flight,date))
    return <><TopBar title="机票预订" backTo="/flight/search"/><p className="p-4">该航班已不可预订，请返回重新选择。</p></>;

  const toggle = (id:string) => {
    const next = ids.includes(id) ? ids.filter(x=>x!==id) : [...ids,id];
    select(next);
    if (!contact || contact.includes('*')) setContact(travelers.find(p=>next.includes(p.id))?.phone || '');
    warn('');
  };
  const add = () => {
    const store = useCtripStore.getState();
    if (!name.trim() || !/^\d{17}[\dX]$/i.test(documentNo)) return warn('请填写姓名和18位身份证号');
    if (travelers.some(p=>p.idCard===documentNo.toUpperCase())) return warn('该乘机人已存在，请直接选择');
    store.addTraveler(name,documentNo.toUpperCase(),'');
    const all = useCtripStore.getState().travelers;
    select([...ids,all[all.length-1].id]);
    setName(''); setDocument(''); warn(''); close();
  };
  const next = () => {
    if (!count) return warn('请至少选择一位乘机人');
    if (passengers.some(p=>!p.idCard.trim())) return warn('请先在常用出行人中补全证件号');
    if (!/^1\d{10}$/.test(contact) && !(contact.includes('*') && passengers.some(p=>p.phone===contact)))
      return warn('请填写11位联系手机号');
    if (!canDepart(flight,date)) return warn('已过预订时间，请重新选择航班');
    warn('');
    if (stage<2) {setStage(stage+1); return;}
    if (submitted.current) return;
    submitted.current = true;
    useCtripStore.getState().startBooking({
      category:'flight', title:flight.from+' → '+flight.to,
      subtitle:[date,flight.airline+flight.flightNo,fare,count+'人'].join(' · '),
      date:travelDate(date), amount, details:{
        flightNo:flight.flightNo, fromAirport:flight.fromAirport, toAirport:flight.toAirport,
        depart:flight.depart, arrive:flight.arrive, fare, farePrice:price, contact,
        passengers:passengers.map(({name,idCard,phone})=>({name,idCard,phone})),
        insurance, insurancePrice:policy.price, addon:addon.label, addonPrice:addon.price,
      },
    });
    go('flightBooking.toCashier');
  };

  return <div className="flex flex-col h-full bg-[#f3f6fa] text-[#15263c]">
    <TopBar title="机票预订" onBack={()=>stage ? setStage(stage-1) : backOr('/flight/search')}/>
    <div className="flex justify-around bg-white pb-3 pt-1 text-sm">
      {steps.map((s,i)=><span key={s} className={stage===i?'text-[#0086f6] font-bold':'text-gray-400'}>{i+1} {s}</span>)}
    </div>
    <div key={stage} className="flex-1 overflow-y-auto p-3 space-y-3 text-sm" data-scroll-container="main">
      <section className="bg-white p-4 rounded-2xl">
        <b className="text-lg">{flight.from} → {flight.to}</b><span className="float-right text-[#0086f6]">{date}</span>
        <p className="text-gray-500 py-2">{flight.airline} {flight.flightNo} · {fare}</p>
        <div className="flex justify-between items-center">
          <div><b className="text-2xl">{flight.depart}</b><div>{flight.fromAirport}</div></div>
          <div className="text-center text-xs text-gray-500">{flight.duration}<div>{flight.transfer?'中转 '+flight.transfer:'直飞'}</div></div>
          <div className="text-right"><b className="text-2xl">{flight.arrive}</b><div>{flight.toAirport}</div></div>
        </div>
      </section>
      {stage!==1 && <section className="bg-white p-4 rounded-2xl space-y-3">
        <div><b className="text-base">乘机人</b>
          <button className="text-[#0086f6] float-right" onClick={()=>stage ? setStage(0) : open('passenger')}>{stage?'修改':'+ 添加/选择'}</button></div>
        {passengers.map(p=><div key={p.id}><b>{p.name}</b><div className="text-gray-500 text-xs mt-1">身份证 {maskIdCard(p.idCard)}</div></div>)}
        <label className="block">联系手机
          {stage ? <b className="float-right">{contact}</b> : <input className={field+' mt-2'} placeholder="接收出票短信的手机号" inputMode="tel"
            value={contact} maxLength={11} onChange={e=>{warn('');setContact(e.target.value)}}/>}</label>
      </section>}
      {stage===1 && <section className="bg-white p-4 rounded-2xl">
        <b className="text-base">出行保险</b>
        {policies.map(x=><button key={x.label} aria-pressed={insurance===x.label} onClick={()=>setInsurance(x.label)}
          className="flex items-center gap-3 w-full text-left py-4">
          <span className="flex-1">{x.label}</span>¥{x.price}/人
          <span className={insurance===x.label?'text-[#0086f6]':'text-gray-300'}>{insurance===x.label?'●':'○'}</span>
        </button>)}
      </section>}
      <section className="bg-white p-4 rounded-2xl space-y-2">
        <b className="text-base">费用明细</b>
        <div>含税票价<span className="float-right">¥{price} × {count}</span></div>
        <div>{addon.label}<span className="float-right">¥{addon.price} × {count}</span></div>
        <div>{insurance}<span className="float-right">¥{policy.price} × {count}</span></div>
      </section>
    </div>
    <div className="bg-white px-4 py-3">
      {error && !panel && <p className="text-red-600 text-center text-sm pb-2">{error}</p>}
      <div className="flex items-center justify-between">
        <div>{count}人 <Price value={amount} size="l"/></div>
        <button data-keep-keyboard onPointerDown={e=>e.preventDefault()} onClick={()=>{document.activeElement instanceof HTMLElement && document.activeElement.blur(); next()}}
          className="rounded-full bg-[#ff7025] px-6 py-3 font-bold text-white">{['下一步','核对订单','提交订单'][stage]}</button>
      </div>
    </div>
    {panel==='passenger' && <BottomSheet title="选择乘机人" onClose={close}>
      <div className="p-4 space-y-3">
        {travelers.map(p=><button key={p.id} onClick={()=>toggle(p.id)} aria-pressed={ids.includes(p.id)}
          className="block w-full text-left py-2"><span className="float-right text-[#0086f6]">{ids.includes(p.id)?'✓':'○'}</span>
          {p.name}<div className="text-xs text-gray-500">{maskIdCard(p.idCard)}</div>
        </button>)}
        <button className="text-[#0086f6]" onClick={()=>{warn('');open('add')}}>+ 新增乘机人</button>
        <button className={action} onClick={close}>确定</button>
      </div>
    </BottomSheet>}
    {panel==='add' && <BottomSheet title="新增乘机人" onClose={()=>{warn('');setName('');setDocument('');close()}}>
      <div className="p-4 space-y-3">
        <input className={field} placeholder="证件姓名" value={name} onChange={e=>{warn('');setName(e.target.value)}}/>
        <input className={field} placeholder="身份证号" maxLength={18} value={documentNo} onChange={e=>{warn('');setDocument(e.target.value)}}/>
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <button data-keep-keyboard onPointerDown={e=>e.preventDefault()} className={action} onClick={add}>保存并选择</button>
      </div>
    </BottomSheet>}
  </div>;
}
