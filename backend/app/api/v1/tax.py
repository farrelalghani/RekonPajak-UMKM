"""Tax simulation API endpoint."""

from fastapi import APIRouter, HTTPException, status

from app.schemas.tax import MonthlyTaxItem, TaxSimulateRequest, TaxSimulateResponse
from app.services.tax_engine import simulate_pph_final

router = APIRouter(prefix="/tax", tags=["tax"])

TAX_DISCLAIMER = (
    "Simulasi ini merupakan alat bantu edukasi awal berbasis PP 55/2022, PP 20/2026 & PMK 37/2025, "
    "dan bukan merupakan nasihat perpajakan resmi."
)


@router.post("/simulate", response_model=TaxSimulateResponse)
async def simulate_tax(payload: TaxSimulateRequest) -> TaxSimulateResponse:
    try:
        result = simulate_pph_final(
            monthly_turnovers=payload.monthly_turnovers,
            taxpayer_type=payload.taxpayer_type,
            pph22_withheld_monthly=payload.pph22_withheld_monthly,
            year=payload.year,
        )
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc

    return TaxSimulateResponse(
        year=result.year,
        taxpayer_type=result.taxpayer_type,
        total_turnover=result.total_turnover,
        total_exempt_turnover=result.total_exempt_turnover,
        total_taxable_turnover=result.total_taxable_turnover,
        total_pph_final_gross=result.total_pph_final_gross,
        total_pph22_credit=result.total_pph22_credit,
        total_net_tax_payable=result.total_net_tax_payable,
        total_overpayment_credit=result.total_overpayment_credit,
        remaining_exempt_quota=result.remaining_exempt_quota,
        exceeds_umkm_limit=result.exceeds_umkm_limit,
        billing_code=result.billing_code,
        months=[MonthlyTaxItem(**m.__dict__) for m in result.months],
        exemption_letter_draft=result.exemption_letter_draft,
        disclaimer=TAX_DISCLAIMER,
    )
