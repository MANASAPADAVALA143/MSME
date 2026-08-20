import KpiGrid from '../components/KpiGrid.jsx'
import ValueTable from '../components/ValueTable.jsx'
import BarChart from '../components/BarChart.jsx'
import InsightCards from '../components/InsightCards.jsx'
import { fmtCur } from '../ceoFormat'
import { apSummary, arSummary, negativeCashReport, relatedPartyLoansFiltered, jobCostFiltered, rentRollFiltered } from '../ceoAggregates'
import { cashFlowTrend, legalMatters } from '../ceoData'

export default function CeoOverview({ entity, property }) {
  const ap = apSummary(entity, property)
  const ar = arSummary(entity, property)
  const netCash = ar.totalCollected - ap.totalPaid
  const negCash = negativeCashReport(entity, property)
  const loans = relatedPartyLoansFiltered(entity)
  const jobCost = jobCostFiltered(entity, property)
  const rental = rentRollFiltered(entity, property)
  const legal = legalMatters.filter((m) => entity === 'All Entities' || m.entity === entity)
  const legalTotal = legal.reduce((a, m) => a + m.amount, 0)

  const kpis = [
    { label: 'Total AP Outstanding', value: ap.openBalance, sub: `${ap.count} open bills`, tone: '' },
    { label: 'AP Overdue', value: ap.overdueAmount, sub: `${ap.rows.filter((r) => r.agingBucket !== 'Current').length} bills aging`, tone: 'risk' },
    { label: 'Total AR Outstanding', value: ar.openBalance, sub: `${ar.count} open invoices`, tone: '' },
    { label: 'Net Cash Position', value: netCash, sub: 'collected vs. paid, this scope', tone: netCash >= 0 ? 'good' : 'risk' },
    { label: 'Legal & Professional Spend', value: legalTotal, sub: `${legal.length} active matters`, tone: 'warn' },
  ]

  const negCashRows = negCash.map((r) => [
    r.name, fmtCur(r.projectedCash), fmtCur(r.dueNext7d), fmtCur(r.shortfall), r.daysToShortfall ? `${r.daysToShortfall} days` : 'Not at risk',
  ])
  const negCashTotal = negCash.length
    ? ['Total at Risk', fmtCur(negCash.reduce((a, r) => a + r.projectedCash, 0)), fmtCur(negCash.reduce((a, r) => a + r.dueNext7d, 0)), fmtCur(negCash.reduce((a, r) => a + r.shortfall, 0)), '']
    : null

  const loanRows = loans.map((l) => [l.party, fmtCur(l.received), fmtCur(l.given), l.net >= 0 ? `Owed: ${fmtCur(l.net)}` : `Owed to Victory: ${fmtCur(-l.net)}`])

  const jobCostRows = jobCost.map((j) => [j.property, fmtCur(j.budget), fmtCur(j.actualCost), `${j.pctComplete}%`, fmtCur(j.estFinalCost), fmtCur(j.projectedMargin)])
  const rentalRows = rental.map((r) => [r.property, fmtCur(r.income), fmtCur(r.expense), fmtCur(r.net)])

  const insights = []
  const worst = negCash.find((r) => r.shortfall < 0)
  if (worst) insights.push([`${worst.name} projected shortfall`, `Days to shortfall: ${worst.daysToShortfall}. Prioritize cash transfer or draw request before due obligations hit.`, 'risk'])
  insights.push([`Net cash position ${netCash >= 0 ? 'positive' : 'negative'} this scope`, `AR collected ${fmtCur(ar.totalCollected)} vs. AP paid ${fmtCur(ap.totalPaid)} — legal spend remains ${fmtCur(legalTotal)}.`, netCash >= 0 ? 'good' : 'warn'])
  const netLoanExposure = loans.reduce((a, l) => a + l.net, 0)
  insights.push([`Related party net exposure: ${fmtCur(Math.abs(netLoanExposure))} ${netLoanExposure >= 0 ? 'owed by Victory' : 'owed to Victory'}`, `Across ${loans.length} counterpart${loans.length === 1 ? 'y' : 'ies'} in this scope — see table above for per-counterparty detail.`, ''])

  return (
    <div className="cd-content">
      <KpiGrid items={kpis} />

      <section className="cd-card">
        <div className="cd-panel-head"><h3>Negative Cash Balance Report</h3><span className="cd-pill risk">Worst first</span></div>
        <div className="cd-panel-body">
          <p className="cd-subtle" style={{ margin: '0 0 .6rem' }}>Properties/entities projected negative this period, ranked worst first — demo data, recomputed for the current scope</p>
          <ValueTable headers={['Property / Entity', 'Projected Cash', 'Mortgage/AP Due (7d)', 'Shortfall', 'Days to Shortfall']} rows={negCashRows} totalRow={negCashTotal} />
        </div>
      </section>

      <section className="cd-card">
        <div className="cd-panel-head"><h3>Related Party Loans</h3><span className="cd-subtle">Who owes whom, per counterparty</span></div>
        <div className="cd-panel-body">
          <ValueTable headers={['Counterparty', 'Loans Received', 'Loans Given/Repaid', 'Net Position']} rows={loanRows} />
        </div>
      </section>

      <section className="cd-card">
        <div className="cd-panel-head"><h3>Construction — Project Performance</h3></div>
        <div className="cd-panel-body">
          <ValueTable headers={['Property', 'Budget', 'Actual Cost to Date', '% Complete', 'Est. Final Cost', 'Projected Margin']} rows={jobCostRows} />
        </div>
      </section>

      <section className="cd-card">
        <div className="cd-panel-head"><h3>Rental / Property Income</h3></div>
        <div className="cd-panel-body">
          <ValueTable headers={['Property', 'Rent Income', 'Rent Expense', 'Net Rental Position']} rows={rentalRows} />
        </div>
      </section>

      <div className="cd-grid-2">
        <section className="cd-card">
          <div className="cd-panel-head"><h3>Cash Flow Trend</h3><span className="cd-subtle">Last 6 periods</span></div>
          <div className="cd-panel-body">
            <BarChart labels={cashFlowTrend.map((c) => c.month)} values={cashFlowTrend.map((c) => c.net)} color={cashFlowTrend.map((c) => (c.net < 0 ? 'rgba(161,44,123,0.7)' : 'rgba(1,105,111,0.78)'))} />
          </div>
        </section>
        <section className="cd-card">
          <div className="cd-panel-head"><h3>AP Aging</h3></div>
          <div className="cd-panel-body">
            <BarChart labels={ap.aging.map((a) => a.label)} values={ap.aging.map((a) => a.value)} color="rgba(0,100,148,0.75)" />
          </div>
        </section>
      </div>

      <section className="cd-card">
        <div className="cd-panel-head"><h3>Legal &amp; Professional Expense — Active Matters</h3></div>
        <div className="cd-panel-body">
          <ValueTable headers={['Matter', 'Firm', 'Amount']} rows={legal.map((m) => [m.matter, m.firm, fmtCur(m.amount)])} />
        </div>
      </section>

      <InsightCards items={insights} />
    </div>
  )
}
