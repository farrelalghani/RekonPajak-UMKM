export function formatIdr(amount: number): string {
  const rounded = Math.round(amount);
  const absFormatted = Math.abs(rounded).toLocaleString("id-ID");
  return rounded < 0 ? `-Rp ${absFormatted}` : `Rp ${absFormatted}`;
}

export function parseIdrNumber(raw: unknown): number {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.round(raw);
  }
  if (typeof raw !== "string") return 0;
  const cleaned = raw.replace(/[^0-9,.\-]/g, "").trim();
  if (!cleaned) return 0;
  // Handle Indonesian formatting like "1.250.000,50" vs standard "1250000.50"
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  let normalized = cleaned;
  if (lastComma > lastDot && lastComma !== -1) {
    normalized = cleaned.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma && (cleaned.match(/\./g) || []).length > 1) {
    normalized = cleaned.replace(/\./g, "");
  } else if (lastComma !== -1 && lastDot === -1) {
    normalized = cleaned.replace(",", ".");
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? Math.round(num) : 0;
}
