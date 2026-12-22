// Simulate Taobao's copy text locally. The same product/SKU must replay identically.
export function shareText(target: string, title: string): string {
  const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  let seed = 2166136261;
  for (const char of target) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  function token(length: number) {
    let result = '';
    for (let i = 0; i < length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      result += alphabet[seed % alphabet.length];
    }
    return result;
  }
  const path = token(7);
  const tk = token(11);
  const code = 'HU' + (100 + seed % 900);
  return `【淘宝】https://e.tb.cn/h.${path}?tk=${tk} ${code} ${title}`;
}
