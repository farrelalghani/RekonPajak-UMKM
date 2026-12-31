import * as XLSX from "xlsx";
import { parseIdrNumber } from "./format";
import type {
  MarketplaceSource,
  MonthlyReconciliation,
  ReconciliationSummary,
} from "./types";

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

interface NormalizedRow {
  month: number;
  gross: number;
  fees: number;
  ads: number;
  returns: number;
  net: number;
}

const COLUMN_ALIASES: Record<
  MarketplaceSource,
  { date: string[]; gross: string[]; fees: string[]; ads: string[]; returns: string[]; net: string[] }
> = {
  shopee: {
    date: ["waktu pesanan dibuat", "tanggal", "date", "order creation date", "bulan"],
    gross: ["total harga produk", "harga asli produk", "omzet bruto", "gross sales", "total pembayaran"],
    fees: ["biaya administrasi", "biaya layanan", "biaya admin", "potongan platform", "commission fee"],
    ads: ["biaya iklan", "iklan shopee", "promo", "voucher toko", "ad spend"],
    returns: ["jumlah pengembalian dana", "retur", "refund", "return"],
    net: ["total penghasilan", "dana cair", "net settlement", "estimasi penghasilan"],
  },
  tiktok: {
    date: ["created time", "settled time", "tanggal", "date", "bulan"],
    gross: ["order amount", "sku subtotal before discount", "omzet bruto", "gross amount"],
    fees: ["platform commission fee", "transaction fee", "biaya admin", "referral fee", "fees"],
    ads: ["affiliate commission", "seller discount", "biaya iklan", "ad spend"],
    returns: ["refund amount", "retur", "return amount"],
    net: ["settlement amount", "dana cair", "net settlement"],
  },
  tokopedia: {
    date: ["tanggal pembayaran", "tanggal pesanan", "tanggal", "date", "bulan"],
    gross: ["total penjualan (idr)", "harga jual", "omzet bruto", "gross sales"],
    fees: ["biaya layanan", "biaya admin", "commission", "potongan platform"],
    ads: ["biaya promosi", "topads", "iklan", "ad spend"],
    returns: ["pengembalian", "retur", "refund"],
    net: ["dana masuk", "penghasilan bersih", "net settlement"],
  },
};

function findFieldValue(row: Record<string, unknown>, aliases: string[]): unknown {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const found = entries.find(([key]) => key.toLowerCase().trim().includes(alias));
    if (found && found[1] !== undefined && found[1] !== null && String(found[1]).trim() !== "") {
      return found[1];
    }
  }
  return undefined;
}

function parseMonth(rawDate: unknown): number {
  if (typeof rawDate === "number" && rawDate >= 1 && rawDate <= 12) {
    return Math.floor(rawDate);
  }
  if (typeof rawDate === "number" && rawDate > 30000) {
    // Excel serial date
    const parsed = XLSX.SSF.parse_date_code(rawDate);
    if (parsed && parsed.m >= 1 && parsed.m <= 12) return parsed.m;
  }
  const str = String(rawDate || "").trim();
  const isoMatch = str.match(/(\d{4})[-/](\d{1,2})/);
  if (isoMatch) {
    const m = Number(isoMatch[2]);
    if (m >= 1 && m <= 12) return m;
  }
  const dmyMatch = str.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    const m = Number(dmyMatch[2]);
    if (m >= 1 && m <= 12) return m;
  }
  const numeric = Number(str);
  if (numeric >= 1 && numeric <= 12) return Math.floor(numeric);
  const idx = MONTH_NAMES.findIndex((name) => str.toLowerCase().startsWith(name.slice(0, 3).toLowerCase()));
  return idx >= 0 ? idx + 1 : 1;
}

function aggregateRows(
  rows: NormalizedRow[],
  marketplace: MarketplaceSource,
  fileName: string,
): ReconciliationSummary {
  const monthly: MonthlyReconciliation[] = MONTH_NAMES.map((label, i) => ({
    month: i + 1,
    monthLabel: label,
    orderCount: 0,
    grossTurnover: 0,
    platformFees: 0,
    adSpend: 0,
    returnsTotal: 0,
    netSettlement: 0,
    pph22Estimated: 0,
  }));

  for (const r of rows) {
    const bucket = monthly[Math.max(0, Math.min(11, r.month - 1))];
    bucket.orderCount += 1;
    bucket.grossTurnover += Math.max(0, r.gross);
    bucket.platformFees += Math.abs(r.fees);
    bucket.adSpend += Math.abs(r.ads);
    bucket.returnsTotal += Math.abs(r.returns);
    const derivedNet = r.net > 0 ? r.net : Math.max(0, r.gross - Math.abs(r.fees) - Math.abs(r.ads) - Math.abs(r.returns));
    bucket.netSettlement += derivedNet;
  }

  for (const m of monthly) {
    m.pph22Estimated = Math.round(m.grossTurnover * 0.005);
  }

  const grossTurnover = monthly.reduce((sum, m) => sum + m.grossTurnover, 0);
  const platformFees = monthly.reduce((sum, m) => sum + m.platformFees, 0);
  const adSpend = monthly.reduce((sum, m) => sum + m.adSpend, 0);
  const returnsTotal = monthly.reduce((sum, m) => sum + m.returnsTotal, 0);
  const netSettlement = monthly.reduce((sum, m) => sum + m.netSettlement, 0);
  const pph22Estimated = monthly.reduce((sum, m) => sum + m.pph22Estimated, 0);

  return {
    marketplace,
    fileName,
    rowCount: rows.length,
    grossTurnover,
    platformFees,
    adSpend,
    returnsTotal,
    netSettlement,
    pph22Estimated,
    estimatedPphFinalGross: Math.round(grossTurnover * 0.005),
    months: monthly,
  };
}

export async function parseMarketplaceFile(
  file: File,
  marketplace: MarketplaceSource,
): Promise<ReconciliationSummary> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: "array" });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new Error("File tidak memiliki sheet transaksi yang dapat dibaca.");
  }
  const sheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  if (rawRows.length === 0) {
    throw new Error("Tidak ditemukan baris transaksi pada file yang diunggah.");
  }

  const aliases = COLUMN_ALIASES[marketplace];
  const normalized: NormalizedRow[] = rawRows.map((row) => ({
    month: parseMonth(findFieldValue(row, aliases.date)),
    gross: parseIdrNumber(findFieldValue(row, aliases.gross)),
    fees: parseIdrNumber(findFieldValue(row, aliases.fees)),
    ads: parseIdrNumber(findFieldValue(row, aliases.ads)),
    returns: parseIdrNumber(findFieldValue(row, aliases.returns)),
    net: parseIdrNumber(findFieldValue(row, aliases.net)),
  }));

  return aggregateRows(normalized, marketplace, file.name);
}

export function buildSampleReconciliation(marketplace: MarketplaceSource): ReconciliationSummary {
  const multiplier = marketplace === "shopee" ? 1 : marketplace === "tiktok" ? 0.85 : 0.65;
  const rows: NormalizedRow[] = [];
  for (let m = 1; m <= 12; m += 1) {
    const baseGross = Math.round((42_000_000 + m * 3_200_000) * multiplier);
    const fees = Math.round(baseGross * 0.095);
    const ads = Math.round(baseGross * 0.04);
    const returns = m % 3 === 0 ? Math.round(baseGross * 0.018) : 0;
    const net = baseGross - fees - ads - returns;
    rows.push({ month: m, gross: baseGross, fees, ads, returns, net });
  }
  return aggregateRows(rows, marketplace, `contoh-${marketplace}-2026.csv`);
}
