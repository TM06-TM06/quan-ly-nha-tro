// Đọc file Excel .xlsx ngay trên trình duyệt, không gửi file đi đâu (dữ liệu khách — NFR-07).
// Tự viết gọn: giải nén zip bằng DecompressionStream, đọc sharedStrings + sheet XML. Không cần thư viện ngoài.

async function inflateRaw(bytes) {
  const ds = new DecompressionStream('deflate-raw');
  const out = new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** Đọc các file trong zip → Map(tên → Uint8Array) (chỉ những file cần). */
async function unzip(buf, want) {
  const dv = new DataView(buf), u8 = new Uint8Array(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('File không phải Excel .xlsx.');
  const n = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = new Map(), dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + el + cl;
    if (!want(name)) continue;
    const lnl = dv.getUint16(off + 26, true), lel = dv.getUint16(off + 28, true);
    const data = u8.subarray(off + 30 + lnl + lel, off + 30 + lnl + lel + csize);
    files.set(name, method === 0 ? data : await inflateRaw(data));
  }
  return files;
}

const xml = bytes => new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'application/xml');
const colIndex = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };

/**
 * Đọc file .xlsx → { sheetName: [[ô,...], ...] }. Ô số giữ dạng số (ngày Excel là số serial),
 * ô chữ là chuỗi. Dùng excelDate() để đổi số serial sang 'YYYY-MM-DD'.
 */
export async function readXlsx(file) {
  if (!('DecompressionStream' in window)) throw new Error('Trình duyệt này quá cũ để đọc file Excel. Hãy dùng Chrome hoặc Edge mới.');
  const buf = await file.arrayBuffer();
  const files = await unzip(buf, n => n === 'xl/workbook.xml' || n === 'xl/sharedStrings.xml' || n === 'xl/_rels/workbook.xml.rels' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
  if (!files.has('xl/workbook.xml')) throw new Error('File không phải Excel .xlsx.');
  const shared = files.has('xl/sharedStrings.xml')
    ? [...xml(files.get('xl/sharedStrings.xml')).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join(''))
    : [];
  const rels = new Map([...xml(files.get('xl/_rels/workbook.xml.rels')).getElementsByTagName('Relationship')]
    .map(r => [r.getAttribute('Id'), r.getAttribute('Target').replace(/^\/?xl\//, '').replace(/^\//, '')]));
  const out = {};
  for (const s of xml(files.get('xl/workbook.xml')).getElementsByTagName('sheet')) {
    const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const path = 'xl/' + rels.get(rid);
    if (!files.has(path)) continue;
    const rows = [];
    for (const row of xml(files.get(path)).getElementsByTagName('row')) {
      const r = Number(row.getAttribute('r')) - 1, cells = [];
      for (const c of row.getElementsByTagName('c')) {
        const t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0]?.textContent;
        let val = null;
        if (t === 's') val = shared[Number(v)] ?? null;
        else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
        else if (t === 'str' || t === 'e') val = v ?? null;
        else if (t === 'b') val = v === '1';
        else if (v != null) val = Number(v);
        cells[colIndex(c.getAttribute('r'))] = val;
      }
      rows[r] = cells;
    }
    out[s.getAttribute('name')] = Array.from(rows, r => r || []);
  }
  return out;
}

/** Số serial ngày Excel → 'YYYY-MM-DD'; chuỗi 'dd/mm/yyyy' cũng nhận. */
export function excelDate(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000).toISOString().slice(0, 10);
  const s = String(v).trim();
  let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  return m ? m[0] : null;
}

/** Bỏ dấu tiếng Việt, chữ thường — để so tiêu đề cột. */
export const plain = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().replace(/\s+/g, ' ').trim();
