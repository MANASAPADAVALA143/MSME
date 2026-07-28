export function formatCurrency(value) {
  const num = Number(value || 0);
  return `₹${num.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

export function formatDate(value) {
  if (!value) return "-";
  return new Date(value).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function initials(name = "") {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export const STATUS_COLORS = {
  Active: { bg: "#dcfce7", text: "#15803d" },
  Paid: { bg: "#dcfce7", text: "#15803d" },
  Delivered: { bg: "#dcfce7", text: "#15803d" },
  Completed: { bg: "#dcfce7", text: "#15803d" },
  Inactive: { bg: "#fef9c3", text: "#a16207" },
  Pending: { bg: "#fef9c3", text: "#a16207" },
  Scheduled: { bg: "#fef9c3", text: "#a16207" },
  Lost: { bg: "#fee2e2", text: "#b91c1c" },
  Overdue: { bg: "#fee2e2", text: "#b91c1c" },
  Failed: { bg: "#fee2e2", text: "#b91c1c" },
  "Out of Stock": { bg: "#fee2e2", text: "#b91c1c" },
  Blocked: { bg: "#fee2e2", text: "#b91c1c" },
  Unpaid: { bg: "#fee2e2", text: "#b91c1c" },
  Cancelled: { bg: "#fee2e2", text: "#b91c1c" },
  Running: { bg: "#dbeafe", text: "#1d4ed8" },
  Confirmed: { bg: "#dbeafe", text: "#1d4ed8" },
  "In Transit": { bg: "#dbeafe", text: "#1d4ed8" },
  Dispatched: { bg: "#dbeafe", text: "#1d4ed8" },
  Partial: { bg: "#dbeafe", text: "#1d4ed8" },
  Draft: { bg: "#f3e8ff", text: "#7c3aed" },
  "Low Stock": { bg: "#f3e8ff", text: "#7c3aed" },
  Sent: { bg: "#f3e8ff", text: "#7c3aed" },
};

export function statusColor(status) {
  return STATUS_COLORS[status] || { bg: "#f1f5f9", text: "#374151" };
}
