"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calculator } from "lucide-react";

const NAV_LINKS = [
  { href: "/", label: "Rekonsiliasi" },
  { href: "/simulator/", label: "Simulator PPh 0,5%" },
  { href: "/ledger/", label: "Mini-ERP Ledger" },
  { href: "/kebijakan-privasi/", label: "Privasi" },
];

export function Navbar() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
        <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm">
            <Calculator className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="leading-tight">
            <span className="block text-base tracking-tight">RekonPajak UMKM</span>
            <span className="block text-[11px] font-medium text-blue-700">
              100% Client-Side • Siap SPT Coretax
            </span>
          </div>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto sm:gap-2" aria-label="Navigasi utama">
          {NAV_LINKS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href.replace(/\/$/, ""));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? "bg-blue-50 text-blue-800"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
