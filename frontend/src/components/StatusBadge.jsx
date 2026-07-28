import { statusColor } from "../lib/utils";

export default function StatusBadge({ status }) {
  const { bg, text } = statusColor(status);
  return (
    <span
      className="inline-block rounded-badge px-3 py-1 text-xs font-semibold"
      style={{ backgroundColor: bg, color: text }}
    >
      {status}
    </span>
  );
}
