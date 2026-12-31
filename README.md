# RekonPajak UMKM

[![RekonPajak UMKM CI](https://github.com/farrelalghani/RekonPajak-UMKM/actions/workflows/ci.yml/badge.svg)](https://github.com/farrelalghani/RekonPajak-UMKM/actions/workflows/ci.yml)

Aplikasi web gratis **privacy-first (0 byte upload)** untuk *seller* Shopee, TikTok Shop, dan Tokopedia di Indonesia:
1. **Rekonsiliasi Omzet Multi-Marketplace Client-Side** (SheetJS — file CSV/XLSX diproses 100% di browser).
2. **Simulator PPh Final 0,5% (PP 55/2022 & PP 20/2026) & Kredit PPh 22 (PMK 37/2025)** — aritmatika `Decimal`/integer Rupiah bebas *floating-point error*, lengkap dengan kuota bebas pajak **Rp 500 juta** WP Orang Pribadi, kode billing **411128-420**, dan draf **Surat Pernyataan Omzet ≤ Rp 500 Juta**.
3. **Mini-ERP Double-Entry Ledger SAK EMKM** — jurnal wajib seimbang (`SUM(debit) == SUM(credit)`), idempotency key, **jurnal pembalik immutable** (tanpa *hard-delete*), serta laporan **Laba Rugi**, **Arus Kas**, dan **Neraca Saldo**.

---

## Arsitektur Sistem (Rp 0/bulan)

```mermaid
flowchart TD
    U[Seller Browser] -->|0 Byte Sales CSV/XLSX| S[SheetJS Local Parser]
    U --> CF[Cloudflare Pages<br/>Next.js 15 Static Export]
    CF -->|REST JSON| API[FastAPI Tax & Ledger Service<br/>Multi-Stage Docker]
    API -->|BIGINT Rupiah ACID| DB[(Neon PostgreSQL)]
    K6[Grafana k6 Load Test] -->|50-100 VU| API
```

---

## Menjalankan & Menguji Secara Lokal

```bash
# Backend
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
ruff check app tests
pytest -v --cov=app --cov-report=term-missing
uvicorn app.main:app --reload --port 8000

# Frontend
cd frontend
npm install
npm run lint
npm run typecheck
npm run build
npx playwright test

# Load Test (k6)
k6 run loadtest/k6_rekonpajak.js
```

---

## Deployment Gratis (Rp 0/bulan)
- **Database:** Neon PostgreSQL Free — jalankan `backend/migrations/001_initial_schema.sql`.
- **Backend:** Render Free (Docker) via `render.yaml` (`rootDir: backend`, isi `CORS_ORIGINS` & `DATABASE_URL`).
- **Frontend:** Cloudflare Pages (`rootDir: frontend`, build `npm run build`, output `out`, env `NEXT_PUBLIC_API_BASE_URL`).

---

## Disclaimer
Simulasi pajak dan laporan pada aplikasi ini adalah alat bantu edukasi awal mengacu pada PP 55/2022, PP 20/2026, dan PMK 37/2025, bukan merupakan nasihat perpajakan resmi.
