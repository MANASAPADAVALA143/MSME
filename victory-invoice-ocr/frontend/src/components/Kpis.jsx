import { fmtCur } from '../format'

export default function Kpis({ invoices }) {
  const total = invoices.length
  const confirmed = invoices.filter((i) => i.status === 'confirmed').length
  const review = invoices.filter((i) => i.status === 'review').length
  const failed = invoices.filter((i) => i.status === 'failed').length
  const scored = invoices.filter((i) => typeof i.confidence === 'number')
  const avgConf = scored.length ? scored.reduce((a, i) => a + i.confidence, 0) / scored.length : null
  const totalValue = invoices.reduce((a, i) => a + (Number(i.total_amount) || 0), 0)

  const kpis = [
    { label: 'Invoices Processed', value: total, sub: 'this session', ic: 'blue', icon: '📄' },
    { label: 'Needs Review', value: review, sub: 'below confidence threshold', ic: 'amber', icon: '⚠️' },
    { label: 'Confirmed', value: confirmed, sub: 'ready for export', ic: 'green', icon: '✅' },
    { label: 'Avg. OCR Confidence', value: avgConf === null ? '—' : (avgConf * 100).toFixed(0) + '%', sub: 'across all extractions', ic: 'purple', icon: '🎯' },
    { label: 'Total Extracted Value', value: fmtCur(totalValue), sub: `across ${total} invoice${total === 1 ? '' : 's'}` + (failed ? ` · ${failed} failed` : ''), ic: 'blue', icon: '💰' },
  ]

  return (
    <div className="kpis">
      {kpis.map((k, idx) => (
        <div className="kpi" key={idx} style={{ '--kc': `var(--${k.ic})` }}>
          <div className="top">
            <span className="label">{k.label}</span>
            <span className={`ic ${k.ic}`}>{k.icon}</span>
          </div>
          <div className="value">{k.value}</div>
          <div className={`sub ${k.ic === 'green' ? 'up' : k.ic === 'amber' ? 'warn' : ''}`}>{k.sub}</div>
        </div>
      ))}
    </div>
  )
}
