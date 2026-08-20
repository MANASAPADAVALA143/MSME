import KpiGrid from '../components/KpiGrid.jsx'
import ValueTable from '../components/ValueTable.jsx'
import BarChart from '../components/BarChart.jsx'
import InsightCards from '../components/InsightCards.jsx'
import HonestyBanner from '../components/HonestyBanner.jsx'
import { fmtCur } from '../ceoFormat'
import { arSummary } from '../ceoAggregates'

export default function ArDashboard({ entity, property }) {
  const ar = arSummary(entity, property)
  const collectionRate = ar.totalInvoiced ? (ar.totalCollected / ar.totalInvoiced) * 100 : 0

  const kpis = [
    { label: 'Total Invoiced', value: ar.totalInvoiced, sub: `${ar.count} invoices`, tone: '' },
    { label: 'Total Collected', value: ar.totalCollected, sub: `collection rate ${collectionRate.toFixed(1)}%`, tone: 'good' },
    { label: 'Open Balance', value: ar.openBalance, sub: `${ar.rows.filter((r) => r.status !== 'open').length} open invoices`, tone: '' },
    { label: 'Overdue Amount', value: ar.overdueAmount, sub: `${ar.rows.filter((r) => r.status === 'overdue').length} invoices past due`, tone: 'risk' },
    { label: 'Avg Days Overdue (DSO)', value: ar.avgDaysOverdue, raw: ar.avgDaysOverdue.toFixed(1), sub: 'across overdue invoices', tone: 'warn' },
  ]

  return (
    <div className="cd-content">
      <KpiGrid items={kpis} />

      <HonestyBanner>
        Figures reflect <b>categorized bank cash movement and demo invoice records</b>, not true open-invoice aging. "DSO"
        and aging buckets are illustrative until real receivable due dates are integrated.
      </HonestyBanner>

      <div className="cd-grid-2">
        <section className="cd-card">
          <div className="cd-panel-head"><h3>Aging Breakdown</h3></div>
          <div className="cd-panel-body">
            <BarChart labels={ar.aging.map((a) => a.label)} values={ar.aging.map((a) => a.value)} color="rgba(67,122,34,0.75)" />
          </div>
        </section>
        <section className="cd-card">
          <div className="cd-panel-head"><h3>Status Mix</h3></div>
          <div className="cd-panel-body">
            <BarChart labels={ar.statusMix.map((s) => s.label)} values={ar.statusMix.map((s) => s.value)} color="rgba(0,100,148,0.75)" />
          </div>
        </section>
      </div>

      <section className="cd-card">
        <div className="cd-panel-head"><h3>Top Customers — By Open Balance</h3></div>
        <div className="cd-panel-body">
          <ValueTable headers={['Customer', 'Open Balance', '# Invoices', 'Avg Days Overdue']} rows={ar.topCustomers.map((c) => [c.customer, fmtCur(c.amount), String(c.count), String(c.avgDaysOverdue)])} />
        </div>
      </section>

      <InsightCards items={[
        [`${fmtCur(ar.overdueAmount)} overdue, avg ${ar.avgDaysOverdue.toFixed(1)} days`, 'Recommend collections follow-up starting with the smallest-balance overdue accounts to clear volume fastest.', 'warn'],
        [`Collection rate ${collectionRate.toFixed(1)}%`, 'No single customer should represent more than ~25% of open AR for healthy concentration.', ''],
      ]} />
    </div>
  )
}
