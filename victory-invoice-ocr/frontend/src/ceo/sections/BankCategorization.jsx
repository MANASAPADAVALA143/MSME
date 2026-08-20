import KpiGrid from '../components/KpiGrid.jsx'
import CategoryAccordion from '../components/CategoryAccordion.jsx'
import ValueTable from '../components/ValueTable.jsx'
import { fmtCur, pct } from '../ceoFormat'
import { categoryTransactions, filterRows, groupTotals } from '../ceoData'
import { apInvoices } from '../ceoData'

export default function BankCategorization({ entity, property }) {
  const rows = filterRows(categoryTransactions, entity, property)
  const groups = groupTotals(rows)
  const totalTxns = rows.length
  const totalAmount = rows.reduce((a, r) => a + r.amount, 0)

  // demo "categorization completeness" — every seeded row is categorized by construction,
  // so completeness is modeled by vendor as a simple, transparent function of AP status mix.
  const apRows = filterRows(apInvoices, entity, property)
  const byVendor = {}
  apRows.forEach((r) => {
    const v = byVendor[r.vendor] || { vendor: r.vendor, amount: 0, count: 0, reviewCount: 0 }
    v.amount += r.amount; v.count += 1
    if (r.status === 'under_review') v.reviewCount += 1
    byVendor[r.vendor] = v
  })
  const vendorRows = Object.values(byVendor)
    .map((v) => ({ ...v, completeness: v.count ? ((v.count - v.reviewCount) / v.count) * 100 : 0 }))
    .sort((a, b) => b.amount - a.amount)

  const kpis = [
    { label: 'Total Transactions', value: totalTxns, raw: totalTxns, sub: 'categorized bank rows, this scope', tone: '' },
    { label: 'Total Categorized $', value: totalAmount, sub: 'across all QB accounts', tone: '' },
    { label: 'Category Groups', value: groups.filter((g) => g.amount > 0).length, raw: groups.filter((g) => g.amount > 0).length, sub: 'active in this scope', tone: '' },
    { label: 'Flagged Personal', value: groups.find((g) => g.key === 'personal')?.amount || 0, sub: 'excluded from business totals', tone: 'risk' },
    { label: 'Vendors Tracked', value: vendorRows.length, raw: vendorRows.length, sub: 'by AP volume', tone: '' },
  ]

  return (
    <div className="cd-content">
      <KpiGrid items={kpis} />

      <section className="cd-card">
        <div className="cd-panel-head"><h3>Chart of Accounts — Categorized $ and Transaction Count</h3><span className="cd-subtle">Every account, accordion by group</span></div>
        <div className="cd-panel-body">
          <CategoryAccordion groups={groups} />
        </div>
      </section>

      <section className="cd-card">
        <div className="cd-panel-head"><h3>Vendors &amp; Parties</h3><span className="cd-subtle">Ranked by volume and categorization completeness</span></div>
        <div className="cd-panel-body">
          <ValueTable
            headers={['Vendor', 'Total Spend', '# Transactions', 'Categorization Completeness']}
            rows={vendorRows.map((v) => [v.vendor, fmtCur(v.amount), String(v.count), pct(v.completeness)])}
          />
        </div>
      </section>
    </div>
  )
}
