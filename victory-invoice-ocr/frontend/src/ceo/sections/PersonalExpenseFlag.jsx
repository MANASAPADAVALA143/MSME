import CategoryAccordion from '../components/CategoryAccordion.jsx'
import { fmtCur } from '../ceoFormat'
import { categoryTransactions, filterRows, groupTotals } from '../ceoData'

export default function PersonalExpenseFlag({ entity, property }) {
  const rows = filterRows(categoryTransactions, entity, property)
  const groups = groupTotals(rows).filter((g) => g.key === 'personal')
  const total = groups.reduce((a, g) => a + g.amount, 0)
  const count = rows.filter((r) => r.group === 'personal').length

  return (
    <div className="cd-content">
      <div className="cd-card cd-panel-body" style={{ display: 'flex', gap: '.8rem', alignItems: 'center', background: 'color-mix(in srgb, var(--color-error) 10%, transparent)', borderColor: 'color-mix(in srgb, var(--color-error) 30%, transparent)' }}>
        <span style={{ fontSize: '1.5rem' }}>🚩</span>
        <div>
          <div style={{ fontWeight: 800 }}>{count} transaction{count === 1 ? '' : 's'}, {fmtCur(total)} total</div>
          <div className="cd-subtle">Excluded from business expense totals and categorized as personal draws — reclassify individually if any were miscategorized.</div>
        </div>
      </div>
      <section className="cd-card">
        <div className="cd-panel-head"><h3>Flagged Personal — by Category</h3></div>
        <div className="cd-panel-body">
          <CategoryAccordion groups={groups} showTotal={false} />
        </div>
      </section>
    </div>
  )
}
