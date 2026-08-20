const COLORS = { matched: '#0FA968', recurring: '#3B5BFE', needs_review: '#DC3B3B' }
const LABELS = { matched: 'Matched', recurring: 'Recurring', needs_review: 'Needs Review' }

export default function StatusDonut({ counts }) {
  const total = (counts.matched || 0) + (counts.recurring || 0) + (counts.needs_review || 0)
  if (!total) return <div className="empty-note">No transactions yet.</div>

  let acc = 0
  const stops = ['matched', 'recurring', 'needs_review'].map((k) => {
    const pct = (counts[k] || 0) / total * 100
    const start = acc
    acc += pct
    return `${COLORS[k]} ${start}% ${acc}%`
  }).join(', ')

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap' }}>
      <div style={{
        width: 120, height: 120, borderRadius: '50%',
        background: `conic-gradient(${stops})`,
        display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 'none',
      }}>
        <div style={{ width: 76, height: 76, borderRadius: '50%', background: '#fff', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ fontFamily: 'var(--mono)', fontWeight: 800, fontSize: 18 }}>{total}</div>
          <div style={{ fontSize: 9.5, color: 'var(--ink-soft)', textTransform: 'uppercase' }}>total</div>
        </div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {['matched', 'recurring', 'needs_review'].map((k) => (
          <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
            <span style={{ width: 9, height: 9, borderRadius: '50%', background: COLORS[k], display: 'inline-block' }} />
            <span style={{ fontWeight: 600 }}>{LABELS[k]}</span>
            <span style={{ color: 'var(--ink-soft)', fontFamily: 'var(--mono)' }}>{counts[k] || 0}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
