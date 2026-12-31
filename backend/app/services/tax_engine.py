"""Integer-safe PPh Final UMKM 0.5% & PPh 22 marketplace tax calculation engine."""

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal
from typing import Literal

TaxpayerType = Literal["OP", "BADAN"]

OP_EXEMPT_THRESHOLD = 500_000_000  # Rp 500 juta/tahun (WP Orang Pribadi)
UMKM_FINAL_LIMIT = 4_800_000_000  # Rp 4,8 miliar/tahun batas skema PPh Final
PPH_FINAL_RATE = Decimal("0.005")  # 0,5%
CORETAX_BILLING_CODE = "411128-420"

_MONTH_NAMES_ID = (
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
)


@dataclass(frozen=True)
class MonthlyTaxBreakdown:
    """Exact Rupiah tax calculation for a single calendar month."""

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


@dataclass(frozen=True)
class TaxSimulationResult:
    """Full annual PPh Final 0.5% + PPh 22 credit simulation output."""

    year: int
    taxpayer_type: TaxpayerType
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
    months: list[MonthlyTaxBreakdown]
    exemption_letter_draft: str | None


def _compute_pph_amount(taxable_idr: int) -> int:
    """Compute 0.5% of taxable Rupiah using Decimal ROUND_HALF_UP (zero float error)."""
    if taxable_idr <= 0:
        return 0
    raw = Decimal(taxable_idr) * PPH_FINAL_RATE
    return int(raw.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def _build_exemption_letter(year: int, total_turnover: int) -> str:
    """Generate draft Surat Pernyataan Omzet <= Rp 500 Juta (PMK 37/2025 & PP 20/2026)."""
    formatted_omzet = f"Rp {total_turnover:,.0f}".replace(",", ".")
    return f"""SURAT PERNYATAAN PEREDARAN BRUTO TIDAK MELEBIHI RP 500.000.000
(Referensi: PP 55/2022, PP 20/2026 & PMK 37/2025)

Yang bertanda tangan di bawah ini:
Nama Wajib Pajak   : [ISI NAMA SESUAI KTP]
NIK / NPWP (16 dig): [ISI NIK / NPWP]
Nama Toko / Usaha  : [ISI NAMA TOKO]
Tahun Pajak        : {year}

Menyatakan dengan sebenarnya bahwa:
1. Saya merupakan Wajib Pajak Orang Pribadi pelaku UMKM yang dikenai PPh Final 0,5%.
2. Total peredaran bruto (omzet) usaha saya sepanjang Tahun Pajak {year} berdasarkan simulasi adalah {formatted_omzet} (tidak melebihi batas Rp 500.000.000).
3. Surat ini digunakan sebagai dasar pengajuan fasilitas bebas pemotongan PPh Pasal 22 (0,5%) di marketplace sesuai ketentuan PMK 37/2025.

Demikian surat pernyataan ini dibuat dengan penuh tanggung jawab untuk digunakan sebagaimana mestinya.

[Kota], [Tanggal]
Hormat saya,

( [Tanda Tangan & Nama Jelas] )

Catatan: Draf otomatis dari RekonPajak UMKM sebagai alat bantu edukasi awal, bukan nasihat pajak resmi.
"""


def simulate_pph_final(
    monthly_turnovers: list[int],
    taxpayer_type: TaxpayerType,
    pph22_withheld_monthly: list[int] | None = None,
    year: int = 2026,
) -> TaxSimulationResult:
    """Simulate monthly and annual PPh Final 0.5% with exact Rp 500 jt OP threshold logic."""
    if len(monthly_turnovers) != 12:
        raise ValueError("Data omzet bulanan wajib berisi tepat 12 bulan (Januari–Desember).")
    if any(amount < 0 for amount in monthly_turnovers):
        raise ValueError("Nilai omzet bulanan tidak boleh negatif.")

    if pph22_withheld_monthly is None:
        credits = [0] * 12
    else:
        if len(pph22_withheld_monthly) != 12:
            raise ValueError("Data kredit PPh 22 bulanan wajib berisi tepat 12 bulan.")
        if any(amount < 0 for amount in pph22_withheld_monthly):
            raise ValueError("Nilai kredit PPh 22 tidak boleh negatif.")
        credits = pph22_withheld_monthly

    cumulative = 0
    total_exempt = 0
    total_taxable = 0
    total_gross_tax = 0
    total_pph22 = 0
    total_net_payable = 0
    total_overpayment = 0
    months: list[MonthlyTaxBreakdown] = []

    for idx in range(12):
        turnover = int(monthly_turnovers[idx])
        pph22_credit = int(credits[idx])
        prev_cumulative = cumulative
        cumulative += turnover

        if taxpayer_type == "OP":
            if prev_cumulative >= OP_EXEMPT_THRESHOLD:
                exempt_portion = 0
                taxable_portion = turnover
            elif cumulative <= OP_EXEMPT_THRESHOLD:
                exempt_portion = turnover
                taxable_portion = 0
            else:
                exempt_portion = OP_EXEMPT_THRESHOLD - prev_cumulative
                taxable_portion = turnover - exempt_portion
        else:
            exempt_portion = 0
            taxable_portion = turnover

        gross_tax = _compute_pph_amount(taxable_portion)
        diff = gross_tax - pph22_credit
        net_payable = max(diff, 0)
        overpayment = max(-diff, 0)

        total_exempt += exempt_portion
        total_taxable += taxable_portion
        total_gross_tax += gross_tax
        total_pph22 += pph22_credit
        total_net_payable += net_payable
        total_overpayment += overpayment

        months.append(
            MonthlyTaxBreakdown(
                month=idx + 1,
                month_name=_MONTH_NAMES_ID[idx],
                monthly_turnover=turnover,
                cumulative_turnover=cumulative,
                exempt_portion=exempt_portion,
                taxable_portion=taxable_portion,
                pph_final_gross=gross_tax,
                pph22_credit=pph22_credit,
                net_tax_payable=net_payable,
                overpayment_credit=overpayment,
            )
        )

    remaining_quota = (
        max(OP_EXEMPT_THRESHOLD - cumulative, 0) if taxpayer_type == "OP" else 0
    )
    exemption_draft = (
        _build_exemption_letter(year, cumulative)
        if taxpayer_type == "OP" and cumulative <= OP_EXEMPT_THRESHOLD
        else None
    )

    return TaxSimulationResult(
        year=year,
        taxpayer_type=taxpayer_type,
        total_turnover=cumulative,
        total_exempt_turnover=total_exempt,
        total_taxable_turnover=total_taxable,
        total_pph_final_gross=total_gross_tax,
        total_pph22_credit=total_pph22,
        total_net_tax_payable=total_net_payable,
        total_overpayment_credit=total_overpayment,
        remaining_exempt_quota=remaining_quota,
        exceeds_umkm_limit=cumulative > UMKM_FINAL_LIMIT,
        billing_code=CORETAX_BILLING_CODE,
        months=months,
        exemption_letter_draft=exemption_draft,
    )
