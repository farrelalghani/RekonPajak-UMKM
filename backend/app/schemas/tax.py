"""Tax simulation request and response schemas."""

from typing import Literal

from pydantic import BaseModel, Field


class TaxSimulateRequest(BaseModel):
    year: int = Field(default=2026, ge=2022, le=2035)
    taxpayer_type: Literal["OP", "BADAN"]
    monthly_turnovers: list[int] = Field(..., min_length=12, max_length=12)
    pph22_withheld_monthly: list[int] | None = Field(default=None, min_length=12, max_length=12)


class MonthlyTaxItem(BaseModel):
    month: int
    month_name: str
    monthly_turnover: int
    cumulative_turnover: int
    exempt_portion: int
    taxable_portion: int
    pph_final_gross: int
    pph22_credit: int
    net_tax_payable: int
    overpayment_credit: int


class TaxSimulateResponse(BaseModel):
    year: int
    taxpayer_type: Literal["OP", "BADAN"]
    total_turnover: int
    total_exempt_turnover: int
    total_taxable_turnover: int
    total_pph_final_gross: int
    total_pph22_credit: int
    total_net_tax_payable: int
    total_overpayment_credit: int
    remaining_exempt_quota: int
    exceeds_umkm_limit: bool
    billing_code: str
    months: list[MonthlyTaxItem]
    exemption_letter_draft: str | None = None
    disclaimer: str
