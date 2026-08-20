import { fmtCur } from '../format'

export default function BarList({ items }) {
  if (!items.length) return <div className="empty-note">No categorized activity yet.</div>
  const max = Math.max(...items.map((i) => Math.abs(i.amount)), 1)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {items.map((i) => (
        <div key={i.account}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
            <span style={{ fontWeight: 600 }}>{i.account}</span>
            <span style={{ fontFamily: 'var(--mono)', color: 'var(--ink-soft)' }}>{fmtCur(i.amount)} · {i.count} txns</span>
          </div>
          <div style={{ height: 7, background: '#EEF1F5', borderRadius: 6, overflow: 'hidden' }}>
            <div style={{
              height: '100%', width: `${Math.max(3, (Math.abs(i.amount) / max) * 100)}%`,
              background: i.amount < 0 ? 'linear-gradient(90deg,var(--red),#F09090)' : 'linear-gradient(90deg,var(--blue),#7C5CFF)',
              borderRadius: 6,
            }} />
          </div>
        </div>
      ))}
    </div>
  )
}
