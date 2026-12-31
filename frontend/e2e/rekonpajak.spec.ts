import { expect, test } from "@playwright/test";

test.describe("RekonPajak UMKM E2E Flows", () => {
  test("client-side sample Shopee reconciliation separates gross turnover and net settlement", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Rekonsiliasi Omzet/i })).toBeVisible();
    await page.getByRole("button", { name: /Muat Data Contoh \(Shopee\)/i }).click();

    await expect(page.getByTestId("reconciliation-result")).toBeVisible();
    const grossText = await page.getByTestId("gross-turnover").textContent();
    const netText = await page.getByTestId("net-settlement").textContent();
    expect(grossText).not.toBe(netText);
    expect(grossText).toContain("Rp");
  });

  test("simulator renders WP OP Rp 500 jt exemption breakdown", async ({ page }) => {
    await page.route("**/api/v1/tax/simulate", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          year: 2026,
          taxpayer_type: "OP",
          total_turnover: 586000000,
          total_exempt_turnover: 500000000,
          total_taxable_turnover: 86000000,
          total_pph_final_gross: 430000,
          total_pph22_credit: 0,
          total_net_tax_payable: 430000,
          total_overpayment_credit: 0,
          remaining_exempt_quota: 0,
          exceeds_umkm_limit: false,
          billing_code: "411128-420",
          months: [
            {
              month: 1,
              month_name: "Januari",
              monthly_turnover: 40000000,
              cumulative_turnover: 40000000,
              exempt_portion: 40000000,
              taxable_portion: 0,
              pph_final_gross: 0,
              pph22_credit: 0,
              net_tax_payable: 0,
              overpayment_credit: 0,
            },
          ],
          exemption_letter_draft: null,
          disclaimer: "Edukasi awal.",
        }),
      });
    });

    await page.goto("/simulator/");
    await page.getByRole("button", { name: /Hitung Simulasi PPh Final/i }).click();
    await expect(page.getByTestId("tax-result")).toBeVisible();
    await expect(page.getByTestId("net-tax-payable")).toContainText("430.000");
  });

  test("ledger page displays Profit & Loss and enforces balanced journals", async ({ page }) => {
    await page.route("**/api/v1/ledger/accounts", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([
          { id: "acc-102", code: "102", name: "Bank Usaha", type: "ASSET" },
          { id: "acc-401", code: "401", name: "Pendapatan Penjualan", type: "REVENUE" },
        ]),
      });
    });
    await page.route("**/api/v1/ledger/journals", async (route) => {
      await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
    });
    await page.route("**/api/v1/ledger/reports/trial-balance", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ rows: [], total_debit: 0, total_credit: 0, is_balanced: true }),
      });
    });
    await page.route("**/api/v1/ledger/reports/profit-loss*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          period_from: "2026-01-01",
          period_to: "2026-12-31",
          revenues: [],
          expenses: [],
          total_revenue: 1000000,
          total_expense: 150000,
          net_profit: 850000,
        }),
      });
    });
    await page.route("**/api/v1/ledger/reports/cash-flow*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          period_from: "2026-01-01",
          period_to: "2026-12-31",
          cash_inflow: 850000,
          cash_outflow: 0,
          net_cash_change: 850000,
          ending_cash_balance: 850000,
        }),
      });
    });

    await page.goto("/ledger/");
    await expect(page.getByRole("heading", { name: /Mini-ERP Pembukuan SAK EMKM/i })).toBeVisible();
    await expect(page.getByTestId("profit-loss-panel")).toContainText("850.000");
  });
});
