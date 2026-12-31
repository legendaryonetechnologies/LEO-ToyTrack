import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AppStateData } from '../types/domain';
import { safeCsvCell } from './utils';

export function downloadBlob(content: BlobPart, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportRowsToCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | undefined>>
) {
  const headerLine = headers.map(safeCsvCell).join(',');
  const bodyLines = rows.map((row) => row.map(safeCsvCell).join(','));
  const csv = [headerLine, ...bodyLines].join('\r\n');
  downloadBlob(csv, filename.endsWith('.csv') ? filename : `${filename}.csv`, 'text/csv;charset=utf-8;');
}

export function exportRowsToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | undefined>>
) {
  const data = [headers, ...rows.map((r) => r.map((v) => v ?? ''))];
  const worksheet = XLSX.utils.aoa_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.slice(0, 31));
  XLSX.writeFile(workbook, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportTableToPdf(params: {
  filename: string;
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<string | number | undefined>>;
  companyName: string;
  footerNote?: string;
}) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFontSize(16);
  doc.setTextColor(2, 132, 199);
  doc.text(`LEO ToyTrack — ${params.title}`, 40, 42);

  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(params.subtitle, 40, 58);
  doc.text(`${params.companyName} • Demo Document (Synthetic Local Data)`, 40, 72);

  autoTable(doc, {
    startY: 88,
    head: [params.headers],
    body: params.rows.map((row) => row.map((v) => String(v ?? ''))),
    styles: { fontSize: 8, cellPadding: 4 },
    headStyles: { fillColor: [2, 132, 199], textColor: 255 },
    alternateRowStyles: { fillColor: [240, 249, 255] },
    margin: { left: 40, right: 40 },
  });

  if (params.footerNote) {
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(params.footerNote, 40, pageHeight - 20);
  }

  doc.save(params.filename.endsWith('.pdf') ? params.filename : `${params.filename}.pdf`);
}

export function exportBackupJson(data: AppStateData) {
  const json = JSON.stringify(data, null, 2);
  const dateTag = new Date().toISOString().slice(0, 10);
  downloadBlob(json, `leo-toytrack-backup-${dateTag}.json`, 'application/json');
}

export function validateBackupPayload(rawText: string): {
  ok: boolean;
  data?: AppStateData;
  errors: string[];
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, errors: ['Invalid JSON file format.'] };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, errors: ['Backup root must be a JSON object.'] };
  }

  const obj = parsed as Partial<AppStateData>;
  const requiredArrays: Array<keyof AppStateData> = [
    'branches',
    'skus',
    'assets',
    'plans',
    'members',
    'rentals',
    'returns',
    'suppliers',
    'purchases',
    'sales',
    'stockMovements',
    'billing',
    'templates',
    'messageLogs',
    'auditLogs',
  ];

  const errors: string[] = [];
  if (typeof obj.schemaVersion !== 'number') errors.push('Missing numeric schemaVersion.');
  if (!obj.settings || typeof obj.settings !== 'object') errors.push('Missing settings object.');

  for (const key of requiredArrays) {
    if (!Array.isArray(obj[key])) {
      errors.push(`Missing or invalid collection array: "${key}".`);
    }
  }

  if (errors.length > 0) return { ok: false, errors };

  // Basic relationship integrity checks
  const branchIds = new Set(obj.branches!.map((b) => b.id));
  const skuIds = new Set(obj.skus!.map((s) => s.id));
  const memberIds = new Set(obj.members!.map((m) => m.id));
  const assetIds = new Set(obj.assets!.map((a) => a.id));

  for (const asset of obj.assets!) {
    if (!skuIds.has(asset.skuId)) errors.push(`Asset ${asset.assetCode} references missing SKU ${asset.skuId}.`);
    if (!branchIds.has(asset.branchId)) errors.push(`Asset ${asset.assetCode} references missing branch ${asset.branchId}.`);
  }
  for (const rental of obj.rentals!) {
    if (!memberIds.has(rental.memberId)) errors.push(`Rental ${rental.reservationCode} references missing member.`);
    if (!assetIds.has(rental.assetId)) errors.push(`Rental ${rental.reservationCode} references missing asset.`);
  }

  if (errors.length > 0) {
    return { ok: false, errors: errors.slice(0, 10) };
  }

  return { ok: true, data: obj as AppStateData, errors: [] };
}

export async function parseSpreadsheetFile(file: File): Promise<{
  headers: string[];
  rows: Array<Record<string, string>>;
}> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array' });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return { headers: [], rows: [] };
  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<Array<string | number>>(sheet, { header: 1, defval: '' });
  if (matrix.length === 0) return { headers: [], rows: [] };
  const headers = matrix[0].map((h) => String(h).trim()).filter(Boolean);
  const rows = matrix
    .slice(1)
    .filter((r) => r.some((cell) => String(cell).trim() !== ''))
    .map((r) => {
      const record: Record<string, string> = {};
      headers.forEach((h, idx) => {
        record[h] = String(r[idx] ?? '').trim();
      });
      return record;
    });
  return { headers, rows };
}
