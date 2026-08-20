import KpiGrid from '../components/KpiGrid.jsx'
import ValueTable from '../components/ValueTable.jsx'
import BarChart from '../components/BarChart.jsx'
import InsightCards from '../components/InsightCards.jsx'
import HonestyBanner from '../components/HonestyBanner.jsx'
import { fmtCur } from '../ceoFormat'
import { apSummary } from '../ceoAggregates'

const STATUS_LABEL = { approved: 'Confirmed', under_review: 'Needs Review', disputed: 'Disputed', partially_paid: 'Partially Paid' }

export default function ApDashboard({ entity, property }) {
  const ap = apSummary(entity, property)
  const paymentRate = ap.totalBilled ? (ap.totalPaid / ap.totalBilled) * 100 : 0

  const kpis = [
    { label: 'Total Billed', value: ap.totalBilled, sub: `${ap.count} bills`, tone: '' },
    { label: 'Total Paid', value: ap.totalPaid, sub: `payment rate ${paymentRate.toFixed(1)}%`, tone: 'good' },
    { label: 'Open Balance', value: ap.openBalance, sub: `${ap.rows.filter((r) => r.status !== 'approved').length} open bills`, tone: '' },
    { label: 'Overdue Amount', value: ap.overdueAmount, sub: `${ap.rows.filter((r) => r.agingBucket !== 'Current').length} bills past due`, tone: 'risk' },
    { label: 'Avg DPO', value: ap.avgDpo, raw: ap.avgDpo.toFixed(1), sub: 'days payable outstanding', tone: 'warn' },
  ]

  const overduePct = ap.openBalance ? (ap.overdueAmount / ap.openBalance) * 100 : 0

  return (
    <div className="cd-content">
      <KpiGrid items={kpis} />

      <HonestyBanner>
        Figures reflect <b>categorized bank cash movement and demo invoice records</b>, not true open-invoice aging from a
        live AP system. "Avg DPO" and aging buckets are illustrative until real invoice due dates and payment confirmations
        are integrated from Invoice Processing.
      </HonestyBanner>

      <div className="cd-grid-2">
        <section className="cd-card">
          <div className="cd-panel-head"><h3>Aging Breakdown</h3></div>
          <div className="cd-panel-body">
            <BarChart labels={ap.aging.map((a) => a.label)} values={ap.aging.map((a) => a.value)} color="rgba(0,100,148,0.75)" />
          </div>
        </section>
        <section className="cd-card">
          <div className="cd-panel-head"><h3>Status Mix</h3></div>
          <div className="cd-panel-body">
            <BarChart labels={ap.statusMix.map((s) => s.label)} values={ap.statusMix.map((s) => s.value)} color="rgba(1,105,111,0.78)" />
          </div>
        </section>
      </div>

      <section className="cd-card">
        <div className="cd-panel-head"><h3>Vendor Concentration</h3><span className="cd-subtle">Top 5 by open AP</span></div>
        <div className="cd-panel-body">
          <ValueTable headers={['Vendor', 'Amount']} rows={ap.vendorConcentration.map((v) => [v.vendor, fmtCur(v.amount)])} />
        </div>
      </section>

      <InsightCards items={[
        [`${ap.count} bills tracked, ${overduePct.toFixed(1)}% of open AP overdue`, `Avg ${ap.avgDpo.toFixed(1)} days outstanding. Recommend a dunning batch for the smallest-balance overdue bills first.`, 'warn'],
        [`Vendor concentration: top ${Math.min(3, ap.vendorConcentration.length)} vendors`, 'Consider negotiated terms or secondary suppliers to diversify exposure.', ''],
      ]} />

      <section className="cd-card">
        <div className="cd-panel-head"><h3>Recent Bills</h3></div>
        <div className="cd-panel-body">
          <ValueTable
            headers={['Bill #', 'Vendor', 'Property', 'Amount', 'Aging', 'Status']}
            rows={ap.rows.slice(0, 20).map((r) => [r.id, r.vendor, r.property, fmtCur(r.amount), r.agingBucket, STATUS_LABEL[r.status]])}
          />
        </div>
      </section>
    </div>
  )
}
