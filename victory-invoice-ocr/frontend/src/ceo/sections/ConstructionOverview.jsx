import KpiGrid from '../components/KpiGrid.jsx'
import ValueTable from '../components/ValueTable.jsx'
import BarChart from '../components/BarChart.jsx'
import { fmtCur } from '../ceoFormat'
import { jobCostFiltered } from '../ceoAggregates'

export default function ConstructionOverview({ entity, property }) {
  const rows = jobCostFiltered(entity, property)

  const spend = rows.reduce((a, r) => a + r.actualCost, 0)
  const backlog = rows.reduce((a, r) => a + r.backlog, 0)
  const changeOrders = rows.reduce((a, r) => a + r.changeOrders, 0)
  const retainageHeld = rows.reduce((a, r) => a + r.retainageHeld, 0)
  const retainageWithheld = rows.reduce((a, r) => a + r.retainageWithheld, 0)
  const avgMargin = rows.length ? rows.reduce((a, r) => a + (r.projectedMargin / r.budget) * 100, 0) / rows.length : 0

  const kpis = [
    { label: 'Trade & Materials Spend', value: spend, sub: 'actual cost to date, this scope', tone: '' },
    { label: 'Contract Backlog', value: backlog, sub: 'remaining contracted work', tone: '' },
    { label: 'Pending Change Orders', value: changeOrders, sub: 'awaiting approval', tone: 'warn' },
    { label: 'Retainage Held / Withheld', value: retainageHeld + retainageWithheld, sub: `${fmtCur(retainageHeld)} held, ${fmtCur(retainageWithheld)} withheld`, tone: '' },
    { label: 'Avg Projected Margin', value: avgMargin, isPct: true, sub: 'across projects in scope', tone: avgMargin < 0 ? 'risk' : 'good' },
  ]

  const tableRows = rows.map((r) => [
    r.property, fmtCur(r.budget), fmtCur(r.actualCost), `${r.pctComplete}%`, fmtCur(r.estFinalCost),
    r.projectedMargin < 0 ? `-${fmtCur(-r.projectedMargin)}` : fmtCur(r.projectedMargin),
  ])
  const totalRow = rows.length
    ? [`Total (${rows.length})`, fmtCur(rows.reduce((a, r) => a + r.budget, 0)), fmtCur(spend), '', fmtCur(rows.reduce((a, r) => a + r.estFinalCost, 0)), fmtCur(rows.reduce((a, r) => a + r.projectedMargin, 0))]
    : null

  return (
    <div className="cd-content">
      <KpiGrid items={kpis} />
      <section className="cd-card">
        <div className="cd-panel-head"><h3>Job Cost vs. Budget</h3><span className="cd-subtle">{property === 'All Properties' ? 'All properties' : property}</span></div>
        <div className="cd-panel-body">
          <ValueTable headers={['Project', 'Budget', 'Actual Cost', '% Complete', 'Est. Final Cost', 'Projected Margin']} rows={tableRows} totalRow={totalRow} />
        </div>
      </section>
      <section className="cd-card">
        <div className="cd-panel-head"><h3>Spend by Property</h3></div>
        <div className="cd-panel-body">
          <BarChart labels={rows.map((r) => r.property)} values={rows.map((r) => r.actualCost)} color="rgba(150,66,25,0.76)" />
        </div>
      </section>
    </div>
  )
}
