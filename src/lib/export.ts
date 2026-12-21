import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { formatDateID, formatRupiah } from './format';
import { Invoice } from './types';

export function exportTableToPDF(params: {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: (string | number)[][];
  filename: string;
}) {
  const doc = new jsPDF({ orientation: 'landscape' });
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('ProjekRoom — ' + params.title, 14, 16);

  if (params.subtitle) {
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(params.subtitle, 14, 22);
  }

  autoTable(doc, {
    startY: params.subtitle ? 28 : 24,
    head: [params.headers],
    body: params.rows,
    headStyles: { fillColor: [242, 107, 39], textColor: 255 },
    styles: { fontSize: 9 },
  });

  doc.save(params.filename.endsWith('.pdf') ? params.filename : `${params.filename}.pdf`);
}

export function exportTableToExcel(params: {
  sheetName: string;
  headers: string[];
  rows: (string | number)[][];
  filename: string;
}) {
  const wsData = [params.headers, ...params.rows];
  const ws = XLSX.utils.aoa_to_sheet(wsData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, params.sheetName.slice(0, 31));
  XLSX.writeFile(
    wb,
    params.filename.endsWith('.xlsx') ? params.filename : `${params.filename}.xlsx`
  );
}

export function exportInvoicePDF(invoice: Invoice & { projectName?: string }) {
  const doc = new jsPDF();
  doc.setFillColor(242, 107, 39);
  doc.rect(0, 0, 210, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text('INVOICE', 14, 17);
  doc.setFontSize(10);
  doc.text(invoice.invoiceNumber, 196, 17, { align: 'right' });

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(11);
  doc.text('ProjekRoom Financial Management', 14, 40);
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(`Project: ${invoice.projectName || invoice.projectId}`, 14, 46);
  doc.text(`Klien: ${invoice.clientName}`, 14, 52);
  doc.text(`Tanggal Terbit: ${formatDateID(invoice.issueDate)}`, 140, 40);
  doc.text(`Jatuh Tempo: ${formatDateID(invoice.dueDate)}`, 140, 46);
  doc.text(`Status: ${invoice.status.toUpperCase()}`, 140, 52);

  autoTable(doc, {
    startY: 62,
    head: [['Deskripsi', 'Qty', 'Harga Satuan', 'Total']],
    body: invoice.items.map((it) => [
      it.description,
      it.quantity,
      formatRupiah(it.unitPrice),
      formatRupiah(it.totalPrice),
    ]),
    headStyles: { fillColor: [242, 107, 39], textColor: 255 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 110;
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(`Total Tagihan: ${formatRupiah(invoice.totalAmount)}`, 196, finalY + 12, { align: 'right' });
  doc.text(`Sudah Dibayar: ${formatRupiah(invoice.paidAmount)}`, 196, finalY + 19, { align: 'right' });
  doc.setFontSize(12);
  doc.text(
    `Sisa Tagihan: ${formatRupiah(Math.max(0, invoice.totalAmount - invoice.paidAmount))}`,
    196,
    finalY + 27,
    { align: 'right' }
  );

  doc.save(`${invoice.invoiceNumber.replace(/\//g, '-')}.pdf`);
}
