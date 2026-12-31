export type MarketplaceSource = "shopee" | "tiktok" | "tokopedia";
export type TaxpayerType = "OP" | "BADAN";
export type AccountType = "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";

export interface MonthlyReconciliation {
  month: number; // 1-12
  monthLabel: string;
  orderCount: number;
  grossTurnover: number;
  platformFees: number;
  adSpend: number;
  returnsTotal: number;
  netSettlement: number;
  pph22Estimated: number;
}

export interface ReconciliationSummary {
  marketplace: MarketplaceSource;
  fileName: string;
  rowCount: number;
  grossTurnover: number;
  platformFees: number;
  adSpend: number;
  returnsTotal: number;
  netSettlement: number;
  pph22Estimated: number;
  estimatedPphFinalGross: number;
  months: MonthlyReconciliation[];
}

export interface MonthlyTaxItem {
  month: number;
  month_name: string;
  monthly_turnover: number;
  cumulative_turnover: number;
  exempt_portion: number;
  taxable_portion: number;
  pph_final_gross: number;
  pph22_credit: number;
  net_tax_payable: number;
  overpayment_credit: number;
}

export interface TaxSimulateResponse {
  year: number;
  taxpayer_type: TaxpayerType;
  total_turnover: number;
  total_exempt_turnover: number;
  total_taxable_turnover: number;
  total_pph_final_gross: number;
  total_pph22_credit: number;
  total_net_tax_payable: number;
  total_overpayment_credit: number;
  remaining_exempt_quota: number;
  exceeds_umkm_limit: boolean;
  billing_code: string;
  months: MonthlyTaxItem[];
  exemption_letter_draft: string | null;
  disclaimer: string;
}

export interface AccountItem {
  id: string;
  code: string;
  name: string;
  type: AccountType;
}

export interface JournalLineItem {
  id?: string;
  account_id: string;
  account_code?: string;
  account_name?: string;
  debit: number;
  credit: number;
}

export interface JournalItem {
  id: string;
  entry_date: string;
  description: string;
  idempotency_key: string | null;
  reversed_of_id: string | null;
  deduplicated?: boolean;
  lines: JournalLineItem[];
}

export interface TrialBalanceResponse {
  rows: Array<{
    account_code: string;
    account_name: string;
    account_type: AccountType;
    debit_total: number;
    credit_total: number;
    balance: number;
  }>;
  total_debit: number;
  total_credit: number;
  is_balanced: boolean;
}

export interface ProfitLossResponse {
  period_from: string;
  period_to: string;
  revenues: Array<{ account_code: string; account_name: string; amount: number }>;
  expenses: Array<{ account_code: string; account_name: string; amount: number }>;
  total_revenue: number;
  total_expense: number;
  net_profit: number;
}

export interface CashFlowResponse {
  period_from: string;
  period_to: string;
  cash_inflow: number;
  cash_outflow: number;
  net_cash_change: number;
  ending_cash_balance: number;
}
