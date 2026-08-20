import KpiGrid from '../components/KpiGrid.jsx'
import ValueTable from '../components/ValueTable.jsx'
import BarChart from '../components/BarChart.jsx'
import { fmtCur } from '../ceoFormat'
import { rentRollFiltered } from '../ceoAggregates'

export default function RentalOverview({ entity, property }) {
  const rows = rentRollFiltered(entity, property)

  const income = rows.reduce((a, r) => a + r.income, 0)
  const expense = rows.reduce((a, r) => a + r.expense, 0)
  const net = income - expense
  const units = rows.reduce((a, r) => a + r.units, 0)
  const occupied = rows.reduce((a, r) => a + r.occupied, 0)
  const occupancy = units ? (occupied / units) * 100 : 0

  const kpis = [
    { label: 'Total Rent Income', value: income, sub: 'this scope', tone: '' },
    { label: 'Total Rent Expense', value: expense, sub: 'ops costs', tone: '' },
    { label: 'Net Rental Position', value: net, sub: 'portfolio', tone: net >= 0 ? 'good' : 'risk' },
    { label: 'Occupancy Rate', value: occupancy, isPct: true, sub: `${occupied} of ${units} units occupied`, tone: occupancy < 90 ? 'warn' : 'good' },
    { label: 'Properties in Scope', value: rows.length, raw: rows.length, sub: property === 'All Properties' ? 'all properties' : property, tone: '' },
  ]

  const tableRows = rows.map((r) => [r.property, `${r.occupied}/${r.units}`, fmtCur(r.income), fmtCur(r.expense), fmtCur(r.net)])
  const totalRow = rows.length ? ['Total', `${occupied}/${units}`, fmtCur(income), fmtCur(expense), fmtCur(net)] : null

  return (
    <div className="cd-content">
      <KpiGrid items={kpis} />
      <section className="cd-card">
        <div className="cd-panel-head"><h3>Rent Roll</h3><span className="cd-subtle">{property === 'All Properties' ? 'All properties' : property}</span></div>
        <div className="cd-panel-body">
          <ValueTable headers={['Property', 'Occupied/Units', 'Income', 'Expense', 'Net Position']} rows={tableRows} totalRow={totalRow} />
        </div>
      </section>
      <section className="cd-card">
        <div className="cd-panel-head"><h3>Net Position by Property</h3></div>
        <div className="cd-panel-body">
          <BarChart labels={rows.map((r) => r.property)} values={rows.map((r) => r.net)} color="rgba(209,153,0,0.8)" />
        </div>
      </section>
    </div>
  )
}
