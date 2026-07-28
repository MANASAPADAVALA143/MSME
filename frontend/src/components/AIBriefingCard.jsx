import { formatCurrency } from "../lib/utils";

export default function AIBriefingCard({ summary, onSendReminder, onViewDetails }) {
  if (!summary) return null;

  const insights = [
    `${summary.total_contacts ? "" : ""}Outstanding dues: ${formatCurrency(summary.outstanding_dues)} across your contacts`,
    summary.low_stock_names?.length
      ? `Low stock alert: ${summary.low_stock_names.join(", ")}`
      : "No low-stock items right now",
    `${summary.missed_calls} missed call${summary.missed_calls === 1 ? "" : "s"} awaiting follow-up`,
    `${summary.inactive_contacts} contact${summary.inactive_contacts === 1 ? "" : "s"} inactive 60+ days — re-engagement opportunity`,
  ];

  return (
    <div
      className="rounded-card p-6 text-white"
      style={{ background: "linear-gradient(135deg, #0f172a 0%, #1e293b 100%)" }}
    >
      <p className="label text-white/60">AI Briefing</p>
      <ul className="mt-3 space-y-2 text-sm">
        {insights.map((line, i) => (
          <li key={i} className="flex gap-2">
            <span className="text-primary">•</span>
            <span>{line}</span>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex gap-3">
        <button
          onClick={onSendReminder}
          className="rounded-control bg-primary px-4 py-2 text-sm font-medium text-white hover:bg-primary/90"
        >
          Send Reminder Now
        </button>
        <button
          onClick={onViewDetails}
          className="rounded-control bg-white/10 px-4 py-2 text-sm font-medium text-white hover:bg-white/20"
        >
          View Details
        </button>
      </div>
    </div>
  );
}
