import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

export interface ExportColumn {
  header: string;
  key: string;
}

export function exportRowsToExcel(
  title: string,
  filename: string,
  columns: ExportColumn[],
  rows: Array<Record<string, string | number>>
): void {
  const sheetData = rows.map((row) => {
    const mapped: Record<string, string | number> = {};
    for (const col of columns) {
      mapped[col.header] = row[col.key] ?? '';
    }
    return mapped;
  });

  const ws = XLSX.utils.json_to_sheet(sheetData);
  const colWidths = columns.map((c) => ({
    wch: Math.max(
      c.header.length + 3,
      ...rows.slice(0, 50).map((r) => String(r[c.key] ?? '').length + 2),
      14
    ),
  }));
  ws['!cols'] = colWidths;

  const wb = XLSX.utils.book_new();
  const safeSheetName = title.replace(/[\\/?*[\]:]/g, '').slice(0, 31) || 'BEML Report';
  XLSX.utils.book_append_sheet(wb, ws, safeSheetName);
  XLSX.writeFile(wb, filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`);
}

export function exportRowsToPdf(
  title: string,
  subtitle: string,
  filename: string,
  columns: ExportColumn[],
  rows: Array<Record<string, string | number>>
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

  // Industrial Navy Header Band
  doc.setFillColor(10, 22, 46);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 68, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('BEML PRODUCTION LINE MONITORING SYSTEM', 36, 28);

  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(title, 36, 46);

  doc.setFontSize(8.5);
  doc.setTextColor(190, 210, 240);
  doc.text(
    `${subtitle}  |  Generated: ${new Date().toLocaleString()}  |  Mysore Complex — SBU Mining-MC`,
    36,
    60
  );

  const head = [columns.map((c) => c.header)];
  const body = rows.map((r) => columns.map((c) => String(r[c.key] ?? '')));

  autoTable(doc, {
    startY: 82,
    head,
    body,
    styles: {
      fontSize: 7.5,
      cellPadding: 4,
      textColor: [20, 30, 48],
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [16, 36, 74],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: [243, 246, 251],
    },
    margin: { left: 28, right: 28, bottom: 32 },
  });

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `BEML Limited — Mysore Complex (REF: PPP /GC-110) | Offline Production Report | Page ${i} of ${pageCount}`,
      28,
      doc.internal.pageSize.getHeight() - 14
    );
  }

  doc.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
}
