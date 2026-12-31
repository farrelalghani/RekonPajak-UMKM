import { Lock } from "lucide-react";

export default function KebijakanPrivasiPage() {
  return (
    <article className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">
          <Lock className="h-4 w-4" aria-hidden="true" />
          Client-Side Privacy First • 0 Byte Upload
        </div>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">
          Kebijakan Privasi RekonPajak UMKM
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-slate-700">
          Seluruh file ekspor Excel/CSV penjualan Shopee, TikTok Shop, dan Tokopedia dibaca dan
          direkonsiliasi 100% di memori browser Anda menggunakan pustaka SheetJS. Tidak ada baris
          transaksi pelanggan, alamat pembeli, atau nomor telepon yang dikirimkan ke server
          RekonPajak UMKM.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-slate-700">
          Fitur opsional Simulator PPh Final 0,5% hanya menerima angka agregat omzet bulanan
          (tanpa nama toko atau NPWP). Fitur opsional Mini-ERP SAK EMKM hanya menyimpan akun dan
          jurnal akuntansi yang secara eksplisit Anda kirimkan.
        </p>
      </div>
    </article>
  );
}
