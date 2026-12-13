/** Indian digit grouping: the last three digits, then pairs – "1234567" → "12,34,567". No Intl (Hermes support varies). */
function groupIndian(digits: string): string {
  if (digits.length <= 3) return digits;
  const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${head},${digits.slice(-3)}`;
}

/** Integer paise → "₹1,234.00", with Indian grouping (₹12,34,567.89) (money is stored as paise everywhere). */
export function formatRupees(paise: number): string {
  const negative = paise < 0;
  const abs = Math.abs(Math.round(paise));
  const rupees = groupIndian(String(Math.floor(abs / 100)));
  const rest = String(abs % 100).padStart(2, "0");
  return `${negative ? "-" : ""}₹${rupees}.${rest}`;
}
