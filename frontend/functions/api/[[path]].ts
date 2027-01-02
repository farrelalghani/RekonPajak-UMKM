interface PagesContext {
  request: Request;
  env: Record<string, string | undefined>;
  params: { path?: string | string[] };
}

type AccountType = "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";

interface Account {
  id: string;
  code: string;
  name: string;
  type: AccountType;
}

interface JournalLine {
  id: string;
  account_id: string;
  account_code: string;
  account_name: string;
  debit: number;
  credit: number;
}

interface Journal {
  id: string;
  entry_date: string;
  description: string;
  idempotency_key: string | null;
  reversed_of_id: string | null;
  lines: JournalLine[];
}

const OP_EXEMPT_THRESHOLD = 500_000_000;
const UMKM_FINAL_LIMIT = 4_800_000_000;
const BILLING_CODE = "411128-420";
const MONTH_NAMES = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];
const TAX_DISCLAIMER =
  "Simulasi ini merupakan alat bantu edukasi awal berbasis PP 55/2022, PP 20/2026 & PMK 37/2025, dan bukan merupakan nasihat perpajakan resmi.";

const DEFAULT_COA: Array<[string, string, AccountType]> = [
  ["101", "Kas Usaha", "ASSET"],
  ["102", "Bank Usaha", "ASSET"],
  ["111", "Piutang Usaha / Dana Tertahan Marketplace", "ASSET"],
  ["201", "Utang Usaha", "LIABILITY"],
  ["301", "Modal Pemilik", "EQUITY"],
  ["302", "Prive Pemilik", "EQUITY"],
  ["401", "Pendapatan Penjualan", "REVENUE"],
  ["501", "Beban Potongan Marketplace", "EXPENSE"],
  ["502", "Beban Operasional & Iklan", "EXPENSE"],
  ["503", "Beban Pajak UMKM (PPh Final)", "EXPENSE"],
];

const workspaces = new Map<string, { accounts: Account[]; journals: Journal[]; idemp: Map<string, Journal> }>();

function getWorkspace(wsId: string) {
  let ws = workspaces.get(wsId);
  if (!ws) {
    ws = {
      accounts: DEFAULT_COA.map(([code, name, type]) => ({
        id: `${wsId}-${code}`,
        code,
        name,
        type,
      })),
      journals: [],
      idemp: new Map(),
    };
    workspaces.set(wsId, ws);
  }
  return ws;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

function computePphHalfUp(taxableIdr: number): number {
  if (taxableIdr <= 0) return 0;
  // Exact integer arithmetic: ROUND_HALF_UP(taxableIdr * 5 / 1000)
  return Number((BigInt(taxableIdr) * 5n + 500n) / 1000n);
}

function simulateTax(body: {
  year?: number;
  taxpayer_type?: string;
  monthly_turnovers?: number[];
  pph22_withheld_monthly?: number[];
}) {
  const year = Number(body.year) || 2026;
  const taxpayerType = body.taxpayer_type === "BADAN" ? "BADAN" : "OP";
  const turnovers = body.monthly_turnovers;
  if (!Array.isArray(turnovers) || turnovers.length !== 12) {
    throw new Error("Data omzet bulanan wajib berisi tepat 12 bulan (Januari–Desember).");
  }
  if (turnovers.some((n) => !Number.isFinite(Number(n)) || Number(n) < 0)) {
    throw new Error("Nilai omzet bulanan tidak boleh negatif.");
  }
  const credits = Array.isArray(body.pph22_withheld_monthly) && body.pph22_withheld_monthly.length === 12
    ? body.pph22_withheld_monthly.map((n) => Math.max(0, Math.round(Number(n) || 0)))
    : Array(12).fill(0);

  let cumulative = 0;
  let totalExempt = 0;
  let totalTaxable = 0;
  let totalGross = 0;
  let totalPph22 = 0;
  let totalNet = 0;
  let totalOver = 0;

  const months = turnovers.map((raw, idx) => {
    const turnover = Math.round(Number(raw));
    const pph22 = credits[idx];
    const prev = cumulative;
    cumulative += turnover;

    let exempt = 0;
    let taxable = turnover;
    if (taxpayerType === "OP") {
      if (prev >= OP_EXEMPT_THRESHOLD) {
        exempt = 0;
        taxable = turnover;
      } else if (cumulative <= OP_EXEMPT_THRESHOLD) {
        exempt = turnover;
        taxable = 0;
      } else {
        exempt = OP_EXEMPT_THRESHOLD - prev;
        taxable = turnover - exempt;
      }
    }

    const gross = computePphHalfUp(taxable);
    const diff = gross - pph22;
    const net = Math.max(diff, 0);
    const over = Math.max(-diff, 0);

    totalExempt += exempt;
    totalTaxable += taxable;
    totalGross += gross;
    totalPph22 += pph22;
    totalNet += net;
    totalOver += over;

    return {
      month: idx + 1,
      month_name: MONTH_NAMES[idx],
      monthly_turnover: turnover,
      cumulative_turnover: cumulative,
      exempt_portion: exempt,
      taxable_portion: taxable,
      pph_final_gross: gross,
      pph22_credit: pph22,
      net_tax_payable: net,
      overpayment_credit: over,
    };
  });

  const formattedOmzet = `Rp ${cumulative.toLocaleString("id-ID")}`;
  const draft =
    taxpayerType === "OP" && cumulative <= OP_EXEMPT_THRESHOLD
      ? `SURAT PERNYATAAN PEREDARAN BRUTO TIDAK MELEBIHI RP 500.000.000\nTahun Pajak: ${year}\nTotal Omzet: ${formattedOmzet}\nDigunakan sebagai dasar pengajuan bebas pemotongan PPh Pasal 22 (PMK 37/2025).\n\n( [Tanda Tangan & Nama Jelas] )`
      : null;

  return {
    year,
    taxpayer_type: taxpayerType,
    total_turnover: cumulative,
    total_exempt_turnover: totalExempt,
    total_taxable_turnover: totalTaxable,
    total_pph_final_gross: totalGross,
    total_pph22_credit: totalPph22,
    total_net_tax_payable: totalNet,
    total_overpayment_credit: totalOver,
    remaining_exempt_quota: taxpayerType === "OP" ? Math.max(OP_EXEMPT_THRESHOLD - cumulative, 0) : 0,
    exceeds_umkm_limit: cumulative > UMKM_FINAL_LIMIT,
    billing_code: BILLING_CODE,
    months,
    exemption_letter_draft: draft,
    disclaimer: TAX_DISCLAIMER,
  };
}

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, params } = context;
  const segments = Array.isArray(params.path) ? params.path : params.path ? [params.path] : [];
  const route = `/${segments.join("/")}`;
  const method = request.method.toUpperCase();
  const url = new URL(request.url);
  const wsId = request.headers.get("X-Workspace-Id")?.trim() || "demo-ws";
  const ws = getWorkspace(wsId);

  if (method === "GET" && route === "/v1/health") {
    return jsonResponse({ status: "ok", version: "1.0.0", runtime: "cloudflare-pages-functions" });
  }

  if (method === "POST" && route === "/v1/tax/simulate") {
    try {
      const body = (await request.json()) as Record<string, unknown>;
      return jsonResponse(simulateTax(body));
    } catch (err) {
      return jsonResponse({ detail: err instanceof Error ? err.message : "Payload tidak valid." }, 422);
    }
  }

  if (method === "GET" && route === "/v1/ledger/accounts") {
    return jsonResponse([...ws.accounts].sort((a, b) => a.code.localeCompare(b.code)));
  }

  if (method === "POST" && route === "/v1/ledger/accounts") {
    const body = (await request.json().catch(() => ({}))) as { code?: string; name?: string; type?: AccountType };
    const code = (body.code || "").trim();
    const name = (body.name || "").trim();
    const type = body.type;
    if (!code || !name || !type) return jsonResponse({ detail: "Data akun wajib lengkap." }, 422);
    if (ws.accounts.some((a) => a.code === code)) return jsonResponse({ detail: `Kode akun '${code}' sudah terdaftar.` }, 400);
    const created: Account = { id: crypto.randomUUID(), code, name, type };
    ws.accounts.push(created);
    return jsonResponse(created, 201);
  }

  if (method === "GET" && route === "/v1/ledger/journals") {
    return jsonResponse(ws.journals);
  }

  if (method === "POST" && route === "/v1/ledger/journals") {
    const body = (await request.json().catch(() => ({}))) as {
      entry_date?: string;
      description?: string;
      idempotency_key?: string | null;
      lines?: Array<{ account_id: string; debit: number; credit: number }>;
    };
    const rawLines = Array.isArray(body.lines) ? body.lines : [];
    if (rawLines.length < 2) {
      return jsonResponse({ detail: "Jurnal double-entry wajib memiliki minimal 2 baris akun." }, 422);
    }
    if (body.idempotency_key && ws.idemp.has(body.idempotency_key)) {
      return jsonResponse({ ...ws.idemp.get(body.idempotency_key)!, deduplicated: true }, 201);
    }

    const accMap = new Map(ws.accounts.map((a) => [a.id, a]));
    let totalDebit = 0;
    let totalCredit = 0;
    const lines: JournalLine[] = [];

    for (const ln of rawLines) {
      const acc = accMap.get(ln.account_id);
      if (!acc) return jsonResponse({ detail: "Akun pada baris jurnal tidak ditemukan." }, 422);
      const debit = Math.round(Number(ln.debit) || 0);
      const credit = Math.round(Number(ln.credit) || 0);
      if (debit < 0 || credit < 0) return jsonResponse({ detail: "Nilai debit/kredit tidak boleh negatif." }, 422);
      if ((debit > 0) === (credit > 0)) {
        return jsonResponse({ detail: "Setiap baris wajib mengisi tepat satu kolom: debit > 0 ATAU credit > 0." }, 422);
      }
      totalDebit += debit;
      totalCredit += credit;
      lines.push({
        id: crypto.randomUUID(),
        account_id: acc.id,
        account_code: acc.code,
        account_name: acc.name,
        debit,
        credit,
      });
    }

    if (totalDebit !== totalCredit) {
      return jsonResponse({ detail: `Jurnal tidak seimbang: debit (${totalDebit}) != kredit (${totalCredit}).` }, 422);
    }

    const record: Journal = {
      id: crypto.randomUUID(),
      entry_date: body.entry_date || new Date().toISOString().slice(0, 10),
      description: String(body.description || "Jurnal").trim(),
      idempotency_key: body.idempotency_key || null,
      reversed_of_id: null,
      lines,
    };
    ws.journals.unshift(record);
    if (record.idempotency_key) ws.idemp.set(record.idempotency_key, record);
    return jsonResponse({ ...record, deduplicated: false }, 201);
  }

  const reverseMatch = route.match(/^\/v1\/ledger\/journals\/([^/]+)\/reverse$/);
  if (method === "POST" && reverseMatch) {
    const targetId = reverseMatch[1];
    const original = ws.journals.find((j) => j.id === targetId);
    if (!original) return jsonResponse({ detail: "Jurnal tidak ditemukan." }, 400);
    if (original.reversed_of_id) return jsonResponse({ detail: "Jurnal pembalik tidak dapat dibalik ulang." }, 400);
    if (ws.journals.some((j) => j.reversed_of_id === targetId)) {
      return jsonResponse({ detail: "Jurnal ini sudah pernah dibalik sebelumnya." }, 400);
    }
    const rev: Journal = {
      id: crypto.randomUUID(),
      entry_date: new Date().toISOString().slice(0, 10),
      description: `[PEMBALIK] ${original.description}`,
      idempotency_key: `reverse:${targetId}`,
      reversed_of_id: targetId,
      lines: original.lines.map((ln) => ({
        ...ln,
        id: crypto.randomUUID(),
        debit: ln.credit,
        credit: ln.debit,
      })),
    };
    ws.journals.unshift(rev);
    return jsonResponse(rev, 201);
  }

  if (method === "GET" && route === "/v1/ledger/reports/trial-balance") {
    const drMap = new Map<string, number>();
    const crMap = new Map<string, number>();
    for (const j of ws.journals) {
      for (const ln of j.lines) {
        drMap.set(ln.account_id, (drMap.get(ln.account_id) || 0) + ln.debit);
        crMap.set(ln.account_id, (crMap.get(ln.account_id) || 0) + ln.credit);
      }
    }
    let totalDr = 0;
    let totalCr = 0;
    const rows = [...ws.accounts].sort((a, b) => a.code.localeCompare(b.code)).map((acc) => {
      const dr = drMap.get(acc.id) || 0;
      const cr = crMap.get(acc.id) || 0;
      totalDr += dr;
      totalCr += cr;
      return {
        account_code: acc.code,
        account_name: acc.name,
        account_type: acc.type,
        debit_total: dr,
        credit_total: cr,
        balance: acc.type === "ASSET" || acc.type === "EXPENSE" ? dr - cr : cr - dr,
      };
    });
    return jsonResponse({ rows, total_debit: totalDr, total_credit: totalCr, is_balanced: totalDr === totalCr });
  }

  if (method === "GET" && route === "/v1/ledger/reports/profit-loss") {
    const from = url.searchParams.get("from") || "2000-01-01";
    const to = url.searchParams.get("to") || "2099-12-31";
    const accMap = new Map(ws.accounts.map((a) => [a.id, a]));
    const totals = new Map<string, number>();
    for (const j of ws.journals) {
      if (j.entry_date < from || j.entry_date > to) continue;
      for (const ln of j.lines) {
        const acc = accMap.get(ln.account_id);
        if (!acc) continue;
        if (acc.type === "REVENUE") totals.set(acc.id, (totals.get(acc.id) || 0) + (ln.credit - ln.debit));
        if (acc.type === "EXPENSE") totals.set(acc.id, (totals.get(acc.id) || 0) + (ln.debit - ln.credit));
      }
    }
    const revenues = ws.accounts.filter((a) => a.type === "REVENUE" && (totals.get(a.id) || 0) !== 0)
      .map((a) => ({ account_code: a.code, account_name: a.name, amount: totals.get(a.id) || 0 }));
    const expenses = ws.accounts.filter((a) => a.type === "EXPENSE" && (totals.get(a.id) || 0) !== 0)
      .map((a) => ({ account_code: a.code, account_name: a.name, amount: totals.get(a.id) || 0 }));
    const totalRevenue = revenues.reduce((s, r) => s + r.amount, 0);
    const totalExpense = expenses.reduce((s, e) => s + e.amount, 0);
    return jsonResponse({
      period_from: from,
      period_to: to,
      revenues,
      expenses,
      total_revenue: totalRevenue,
      total_expense: totalExpense,
      net_profit: totalRevenue - totalExpense,
    });
  }

  if (method === "GET" && route === "/v1/ledger/reports/cash-flow") {
    const from = url.searchParams.get("from") || "2000-01-01";
    const to = url.searchParams.get("to") || "2099-12-31";
    const cashIds = new Set(ws.accounts.filter((a) => a.code === "101" || a.code === "102").map((a) => a.id));
    let inflow = 0;
    let outflow = 0;
    let ending = 0;
    for (const j of ws.journals) {
      for (const ln of j.lines) {
        if (!cashIds.has(ln.account_id)) continue;
        if (j.entry_date <= to) ending += ln.debit - ln.credit;
        if (j.entry_date >= from && j.entry_date <= to) {
          inflow += ln.debit;
          outflow += ln.credit;
        }
      }
    }
    return jsonResponse({
      period_from: from,
      period_to: to,
      cash_inflow: inflow,
      cash_outflow: outflow,
      net_cash_change: inflow - outflow,
      ending_cash_balance: ending,
    });
  }

  return jsonResponse({ detail: "Endpoint tidak ditemukan." }, 404);
}
