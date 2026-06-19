const LABELS = {
  confirmed: "Confirmed",
  pending: "Pending",
  cancelled: "Cancelled",
};

export default function StatusBadge({ status }) {
  const tone = status === "cancelled" ? "cancelled" : status === "pending" ? "pending" : "confirmed";
  return <span className={`badge badge-${tone}`}>{LABELS[status] || status}</span>;
}
