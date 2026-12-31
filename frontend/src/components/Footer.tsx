import { AlertCircle, Lock } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-16 border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
          <p>
            <strong>Catatan Edukasi:</strong> RekonPajak UMKM adalah alat bantu rekonsiliasi dan
            simulasi awal mengacu pada <strong>PP 55/2022</strong>, <strong>PP 20/2026</strong>, dan{" "}
            <strong>PMK 37/2025</strong> (bukan nasihat pajak resmi).
          </p>
        </div>
        <div className="flex flex-col justify-between gap-3 text-sm text-slate-600 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <span>
              <strong>0 Byte Upload:</strong> File Excel/CSV marketplace diproses lokal di browser.
            </span>
          </div>
          <a
            href="https://github.com/farrelalghani/RekonPajak-UMKM"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-blue-700 hover:underline"
          >
            Open Source (GitHub)
          </a>
        </div>
      </div>
    </footer>
  );
}
