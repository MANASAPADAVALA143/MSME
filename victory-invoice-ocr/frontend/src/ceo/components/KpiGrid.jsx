import { fmtCur, pct } from '../ceoFormat'

export default function KpiGrid({ items }) {
  return (
    <div className="cd-kpi-grid">
      {items.map((k, idx) => (
        <article className={`cd-card cd-kpi ${k.tone || ''}`} key={idx}>
          <div className="cd-label">{k.label}</div>
          <div className="cd-value">{k.isPct ? pct(k.value) : (k.raw !== undefined ? k.raw : fmtCur(k.value))}</div>
          <div className="cd-delta">{k.sub || ''}</div>
        </article>
      ))}
    </div>
  )
}
