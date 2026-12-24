// Read local Office Open XML parts as text. Never load external relationships or execute macros.
export const officeText = /\.(docx|pptx|xlsx)$/i;

async function xmlParts(blob: Blob, wanted: RegExp) {
  if (blob.size > 40_000_000) throw new Error('文件过大');
  const data = new DataView(await blob.arrayBuffer());
  const short = (i: number) => data.getUint16(i, true);
  const long = (i: number) => data.getUint32(i, true);
  let end = data.byteLength - 22;
  while (end >= Math.max(0, data.byteLength - 65557) && long(end) !== 0x06054b50) end--;
  if (end < 0 || long(end) !== 0x06054b50) throw new Error('文件格式错误');
  const result = new Map<string, XMLDocument>();
  let start = long(end + 16);
  let budget = 16_000_000;
  for (let i = 0; i < short(end + 10); i++) {
    if (long(start) !== 0x02014b50) throw new Error('无效的目录');
    const len = short(start + 28);
    const name = new TextDecoder().decode(new Uint8Array(data.buffer, start + 46, len));
    const local = long(start + 42), method = short(start + 10), size = long(start + 20);
    start += 46 + len + short(start + 30) + short(start + 32);
    if (!wanted.test(name)) continue;
    const pos = local + 30 + short(local + 26) + short(local + 28);
    if (long(local) !== 0x04034b50 || (method !== 0 && method !== 8)) throw new Error('不支持的压缩格式');
    const stream = blob.slice(pos, pos + size).stream();
    const reader = (method === 8 ? stream.pipeThrough(new DecompressionStream('deflate-raw')) : stream).getReader();
    const decoder = new TextDecoder();
    let text = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      budget -= value.byteLength;
      if (budget < 0) { await reader.cancel(); throw new Error('文件过大'); }
      text += decoder.decode(value, { stream: true });
    }
    if (/<!DOCTYPE/i.test(text)) throw new Error('无效的 XML');
    const doc = new DOMParser().parseFromString(text + decoder.decode(), 'application/xml');
    if (doc.querySelector('parsererror')) throw new Error('无效的 XML');
    result.set(name, doc);
  }
  if (!result.size) throw new Error('缺少内容');
  return result;
}

const elements = (node: Document | Element, tag: string) => Array.from(node.getElementsByTagNameNS('*', tag));
const textOf = (node: Element) => elements(node, 't').map(el => el.textContent).join('');

export async function documentText(name: string, blob: Blob): Promise<string> {
  if (!officeText.test(name)) return blob.text();
  const parts = await xmlParts(blob, /^(word\/document|ppt\/slides\/slide\d+|xl\/(sharedStrings|worksheets\/sheet\d+))\.xml$/);
  const strings = parts.get('xl/sharedStrings.xml');
  const lookup = strings ? elements(strings, 'si').map(textOf) : [];
  const pages: string[] = [];
  for (const [path, doc] of [...parts].sort(([a], [b]) => a.localeCompare(b, 'en', { numeric: true }))) {
    if (doc === strings) continue;
    if (path.startsWith('xl/')) {
      pages.push(elements(doc, 'row').map(row => elements(row, 'c').map(cell => {
        const value = elements(cell, 'v')[0]?.textContent ?? textOf(cell);
        return cell.getAttribute('t') === 's' ? lookup[Number(value)] : value;
      }).join('\t')).join('\n'));
    } else {
      pages.push(elements(doc, 'p').map(textOf).join('\n'));
    }
  }
  return pages.join('\n\n');
}
