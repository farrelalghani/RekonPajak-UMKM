import type {
  AccountItem,
  CashFlowResponse,
  JournalItem,
  JournalLineItem,
  ProfitLossResponse,
  TaxSimulateResponse,
  TaxpayerType,
  TrialBalanceResponse,
} from "./types";

const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL || "http://127.0.0.1:8000").replace(
  /\/+$/,
  "",
);

async function requestJson<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      ...(options.headers || {}),
    },
  });
  if (!response.ok) {
    let detail = "Terjadi kesalahan saat menghubungi server API.";
    try {
      const body = (await response.json()) as { detail?: string };
      if (typeof body.detail === "string" && body.detail.trim()) {
        detail = body.detail;
      }
    } catch {
      // Ignore parse error
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

export function simulateTax(payload: {
  year: number;
  taxpayer_type: TaxpayerType;
  monthly_turnovers: number[];
  pph22_withheld_monthly?: number[];
}): Promise<TaxSimulateResponse> {
  return requestJson<TaxSimulateResponse>("/api/v1/tax/simulate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function listAccounts(): Promise<AccountItem[]> {
  return requestJson<AccountItem[]>("/api/v1/ledger/accounts");
}

export function listJournals(): Promise<JournalItem[]> {
  return requestJson<JournalItem[]>("/api/v1/ledger/journals");
}

export function createJournal(payload: {
  entry_date: string;
  description: string;
  idempotency_key?: string;
  lines: Array<Pick<JournalLineItem, "account_id" | "debit" | "credit">>;
}): Promise<JournalItem> {
  return requestJson<JournalItem>("/api/v1/ledger/journals", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function reverseJournal(journalId: string): Promise<JournalItem> {
  return requestJson<JournalItem>(`/api/v1/ledger/journals/${journalId}/reverse`, {
    method: "POST",
    body: JSON.stringify({}),
  });
}

export function getTrialBalance(): Promise<TrialBalanceResponse> {
  return requestJson<TrialBalanceResponse>("/api/v1/ledger/reports/trial-balance");
}

export function getProfitLoss(from: string, to: string): Promise<ProfitLossResponse> {
  return requestJson<ProfitLossResponse>(
    `/api/v1/ledger/reports/profit-loss?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
  );
}

export function getCashFlow(from: string, to: string): Promise<CashFlowResponse> {
  return requestJson<CashFlowResponse>(
    `/api/v1/ledger/reports/cash-flow?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
  );
}
