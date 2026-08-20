import { fmtCur } from '../format'

export default function CashTrendChart({ trend }) {
  if (!trend.length) return <div className="empty-note">Not enough dated activity to chart a trend yet.</div>
  const max = Math.max(...trend.map((t) => Math.max(t.inflow, t.outflow)), 1)

  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: 18, height: 160, overflowX: 'auto', paddingBottom: 4 }}>
      {trend.map((t) => (
        <div key={t.month} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 'none', minWidth: 56 }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 110 }}>
            <div title={`Inflow ${fmtCur(t.inflow)}`} style={{ width: 16, height: `${Math.max(2, (t.inflow / max) * 100)}%`, background: 'linear-gradient(180deg,#7C5CFF,var(--blue))', borderRadius: '4px 4px 0 0' }} />
            <div title={`Outflow ${fmtCur(t.outflow)}`} style={{ width: 16, height: `${Math.max(2, (t.outflow / max) * 100)}%`, background: 'linear-gradient(180deg,#F09090,var(--red))', borderRadius: '4px 4px 0 0' }} />
          </div>
          <div style={{ fontSize: 10.5, color: 'var(--ink-soft)', marginTop: 6, fontWeight: 700 }}>{t.month}</div>
          <div style={{ fontSize: 10, fontFamily: 'var(--mono)', color: t.net >= 0 ? 'var(--green)' : 'var(--red)' }}>{fmtCur(t.net)}</div>
        </div>
      ))}
    </div>
  )
}
