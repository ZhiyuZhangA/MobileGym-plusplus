export const byFriend = '找朋友帮忙付';
export const byInstallment = '分期付款';
export const terms = [3, 6, 12];

// Assign any spare cents to the earliest payments, matching the backend.
export function splitInstallments(total: number, count = 3): number[] {
  const cents = Math.round(total * 100);
  if (!terms.includes(count) || cents < count) return [];
  return Array.from({ length: count }, (_, i) => (Math.floor(cents / count) + Number(i < cents % count)) / 100);
}

export function installmentSummary(plan: number[]) {
  const first = plan[0];
  const n = plan.filter(v => v === first).length;
  return n === plan.length ? `每期 ¥${first.toFixed(2)}` :
    `${n === 1 ? '首期' : '前' + n + '期每期'} ¥${first.toFixed(2)}，${plan.length - n === 1 ? '末期' : '其余每期'} ¥${plan[n].toFixed(2)}`;
}
