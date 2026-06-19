/**
 * Signature element: a compact inline bar that shows stock health at a
 * glance, next to the raw number. Thresholds:
 *   <= 0        -> out of stock (red, empty)
 *   <= lowStock -> low stock (amber, partial fill)
 *   otherwise   -> healthy (emerald, full fill, capped visually at 100%)
 *
 * The fill is scaled against a "healthy" reference (3x the low-stock
 * threshold, minimum 10) so the bar communicates relative health rather
 * than an arbitrary absolute max.
 */
export default function StockBar({ quantity, lowStockThreshold = 10 }) {
  const reference = Math.max(lowStockThreshold * 3, 10);
  const pct = Math.max(0, Math.min(100, (quantity / reference) * 100));

  let tone = "healthy";
  if (quantity <= 0) tone = "out";
  else if (quantity <= lowStockThreshold) tone = "low";

  const label =
    tone === "out" ? "Out of stock" : tone === "low" ? "Low stock" : "In stock";

  return (
    <div className="stockbar" title={`${label} — ${quantity} units`}>
      <div className="stockbar-track">
        <div
          className={`stockbar-fill stockbar-${tone}`}
          style={{ width: `${tone === "out" ? 100 : pct}%` }}
        />
      </div>
      <span className={`stockbar-qty stockbar-qty-${tone}`}>{quantity}</span>
    </div>
  );
}
