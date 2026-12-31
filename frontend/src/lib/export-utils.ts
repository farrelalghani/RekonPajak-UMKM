import * as XLSX from "xlsx";
import type { ReconciliationSummary } from "./types";

export function exportReconciliationXlsx(summary: ReconciliationSummary): void {
  const rows = summary.months.map((m) => ({
    Bulan: m.monthLabel,
    "Jumlah Baris": m.orderCount,
    "Omzet Bruto (Rp)": m.grossTurnover,
    "Potongan Platform (Rp)": m.platformFees,
    "Biaya Iklan/Promo (Rp)": m.adSpend,
    "Retur/Refund (Rp)": m.returnsTotal,
    "Dana Cair Bersih (Rp)": m.netSettlement,
    "Est. PPh 22 0.5% (Rp)": m.pph22Estimated,
  }));

  const worksheet = XLSX.utils.json_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Rekonsiliasi");
  XLSX.writeFile(workbook, `rekonpajak-${summary.marketplace}.xlsx`);
}

export function downloadTextFile(filename: string, content: string): void {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
