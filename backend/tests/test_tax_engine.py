"""100% coverage unit tests for PPh Final 0.5% and PPh 22 tax rule engine."""

import pytest

from app.services.tax_engine import (
    CORETAX_BILLING_CODE,
    OP_EXEMPT_THRESHOLD,
    simulate_pph_final,
)


def test_wp_op_below_500m_is_fully_exempt_and_generates_letter():
    turnovers = [30_000_000] * 12  # Total 360 jt
    result = simulate_pph_final(turnovers, "OP", year=2026)

    assert result.total_turnover == 360_000_000
    assert result.total_exempt_turnover == 360_000_000
    assert result.total_taxable_turnover == 0
    assert result.total_pph_final_gross == 0
    assert result.total_net_tax_payable == 0
    assert result.remaining_exempt_quota == 140_000_000
    assert result.exceeds_umkm_limit is False
    assert result.billing_code == CORETAX_BILLING_CODE
    assert result.exemption_letter_draft is not None
    assert "360.000.000" in result.exemption_letter_draft


def test_wp_op_exact_500m_is_fully_exempt():
    turnovers = [50_000_000] * 10 + [0, 0]
    result = simulate_pph_final(turnovers, "OP", year=2026)

    assert result.total_turnover == OP_EXEMPT_THRESHOLD
    assert result.total_taxable_turnover == 0
    assert result.total_pph_final_gross == 0
    assert result.remaining_exempt_quota == 0
    assert result.exemption_letter_draft is not None


def test_wp_op_crossing_500m_mid_month():
    # Jan-May: 5 x 90jt = 450jt; Jun: 100jt (50jt exempt, 50jt taxable); Jul: 100jt fully taxable
    turnovers = [90_000_000] * 5 + [100_000_000, 100_000_000] + [0] * 5
    result = simulate_pph_final(turnovers, "OP", year=2026)

    assert result.total_turnover == 650_000_000
    assert result.total_exempt_turnover == 500_000_000
    assert result.total_taxable_turnover == 150_000_000
    # 50jt * 0.5% = 250.000; 100jt * 0.5% = 500.000; total = 750.000
    jun = result.months[5]
    jul = result.months[6]
    assert jun.exempt_portion == 50_000_000
    assert jun.taxable_portion == 50_000_000
    assert jun.pph_final_gross == 250_000
    assert jul.exempt_portion == 0
    assert jul.taxable_portion == 100_000_000
    assert jul.pph_final_gross == 500_000
    assert result.total_pph_final_gross == 750_000
    assert result.exemption_letter_draft is None


def test_wp_badan_taxed_from_first_rupiah_and_umkm_limit_flag():
    turnovers = [500_000_000] * 12  # 6 miliar > 4.8 miliar
    result = simulate_pph_final(turnovers, "BADAN", year=2026)

    assert result.total_exempt_turnover == 0
    assert result.total_taxable_turnover == 6_000_000_000
    assert result.total_pph_final_gross == 30_000_000
    assert result.exceeds_umkm_limit is True
    assert result.remaining_exempt_quota == 0
    assert result.exemption_letter_draft is None


def test_pph22_credit_and_overpayment_handling():
    turnovers = [100_000_000] * 12
    # Badan gross PPh = 500.000/month. Give Jan 700.000 (overpay 200k), Feb 300.000 (pay 200k)
    pph22 = [700_000, 300_000] + [500_000] * 10
    result = simulate_pph_final(turnovers, "BADAN", pph22_withheld_monthly=pph22, year=2026)

    assert result.months[0].net_tax_payable == 0
    assert result.months[0].overpayment_credit == 200_000
    assert result.months[1].net_tax_payable == 200_000
    assert result.months[1].overpayment_credit == 0
    assert result.total_pph22_credit == 6_000_000
    assert result.total_net_tax_payable == 200_000
    assert result.total_overpayment_credit == 200_000


def test_decimal_rounding_half_up_on_odd_rupiah():
    # 101 * 0.005 = 0.505 -> rounds HALF_UP to 1 (avoiding banker's rounding ambiguity)
    result = simulate_pph_final([101] + [0] * 11, "BADAN")
    assert result.months[0].pph_final_gross == 1


@pytest.mark.parametrize(
    "turnovers,credits,match",
    [
        ([100] * 11, None, "12 bulan"),
        ([-1] + [0] * 11, None, "negatif"),
        ([0] * 12, [0] * 5, "12 bulan"),
        ([0] * 12, [-10] + [0] * 11, "negatif"),
    ],
)
def test_invalid_inputs_raise_value_error(turnovers, credits, match):
    with pytest.raises(ValueError, match=match):
        simulate_pph_final(turnovers, "OP", pph22_withheld_monthly=credits)
