// SPDX-License-Identifier: GPL-3.0-or-later
// Đọc chữ từ file Word (.docx) và đọc bảng từ Excel (.xlsx), chạy hoàn toàn trên máy.
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { badRequest } from '../core/errors.ts';

const XML_ENT: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};
const unxml = (s: string) =>
  s.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (XML_ENT[e] ?? m),
  );

/** Lấy chữ từ document.xml của file .docx: mỗi đoạn một dòng, ô bảng cách bằng tab. Đánh số tự động của Word không lấy được. */
export async function docxText(buf: Buffer): Promise<string> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buf);
  } catch {
    throw badRequest('File không phải định dạng Word .docx');
  }
  const f = zip.file('word/document.xml');
  if (!f) throw badRequest('File không phải định dạng Word .docx');
  const xml = await f.async('string');
  const paras: string[] = [];
  for (const p of xml.split(/<\/w:p>/)) {
    let line = '';
    for (const m of p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>|<\/w:tc>/g)) {
      if (m[1] !== undefined) line += unxml(m[1]);
      else if (m[0] === '<w:br/>') line += '\n';
      else line += '\t';
    }
    paras.push(line.replace(/\t+$/, ''));
  }
  return paras
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Chữ để tìm kiếm trong kho học liệu (BR-41): .docx, .txt, .md, .csv; file khác chỉ tìm theo tên, nhãn. */
export async function extractText(name: string, mime: string, buf: Buffer): Promise<string> {
  const ext = name.toLowerCase().split('.').pop() ?? '';
  try {
    if (ext === 'docx') return (await docxText(buf)).slice(0, 200_000);
    if (['txt', 'md', 'csv'].includes(ext) || mime.startsWith('text/')) return buf.toString('utf8').slice(0, 200_000);
  } catch {
    /* file hỏng: vẫn lưu, chỉ không tìm được theo nội dung */
  }
  return '';
}

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === 'object') {
    if ('richText' in v) return v.richText.map((r) => r.text).join('');
    if ('text' in v) return String(v.text);
    if ('result' in v) return cellText(v.result as ExcelJS.CellValue);
    return '';
  }
  return String(v);
}

/** Đọc trang tính đầu tiên thành mảng dòng chữ. */
export async function readSheet(buf: Buffer, maxRows = 5000): Promise<string[][]> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
  } catch {
    throw badRequest('File không phải định dạng Excel .xlsx');
  }
  const ws = wb.worksheets[0];
  if (!ws) throw badRequest('File Excel không có trang tính');
  const rows: string[][] = [];
  ws.eachRow({ includeEmpty: true }, (row, n) => {
    if (n > maxRows + 1) return;
    const vals: string[] = [];
    for (let c = 1; c <= Math.max(row.cellCount, ws.columnCount); c++) vals.push(cellText(row.getCell(c).value).trim());
    rows[n - 1] = vals;
  });
  return Array.from(rows, (r) => r ?? []);
}

/** File Excel mẫu: một dòng tiêu đề + vài dòng ví dụ. */
export async function sheetTemplate(name: string, columns: string[], examples: (string | number)[][], widths: number[] = []): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'HOLO Teacher';
  const ws = wb.addWorksheet(name);
  ws.addRow(columns).font = { bold: true };
  for (const e of examples) ws.addRow(e);
  columns.forEach((_, i) => (ws.getColumn(i + 1).width = widths[i] ?? 14));
  ws.views = [{ state: 'frozen', ySplit: 1 }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}
