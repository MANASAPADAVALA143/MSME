const COLOR_MAP = {
  blue: { icon: "#3b82f6", bg: "#dbeafe" },
  green: { icon: "#22c55e", bg: "#dcfce7" },
  amber: { icon: "#f59e0b", bg: "#fef3c7" },
  purple: { icon: "#8b5cf6", bg: "#ede9fe" },
  red: { icon: "#ef4444", bg: "#fee2e2" },
  indigo: { icon: "#6366f1", bg: "#e0e7ff" },
  teal: { icon: "#14b8a6", bg: "#ccfbf1" },
};

export default function KPICard({ label, value, icon: Icon, color = "blue" }) {
  const { icon, bg } = COLOR_MAP[color] || COLOR_MAP.blue;
  return (
    <div className="rounded-card border border-border bg-white p-4">
      <div className="flex items-center justify-between">
        <span className="label text-text-muted">{label}</span>
        {Icon && (
          <span className="flex h-8 w-8 items-center justify-center rounded-full" style={{ backgroundColor: bg }}>
            <Icon size={16} color={icon} />
          </span>
        )}
      </div>
      <p className="card-value mt-2">{value}</p>
    </div>
  );
}
