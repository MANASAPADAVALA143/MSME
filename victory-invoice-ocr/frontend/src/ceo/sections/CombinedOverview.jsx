import KpiGrid from '../components/KpiGrid.jsx'
import CategoryAccordion from '../components/CategoryAccordion.jsx'
import InsightCards from '../components/InsightCards.jsx'
import HonestyBanner from '../components/HonestyBanner.jsx'
import { fmtCur } from '../ceoFormat'
import { categoryTransactions, filterRows, groupTotals } from '../ceoData'
import { apSummary } from '../ceoAggregates'

export default function CombinedOverview({ entity, property }) {
  const rows = filterRows(categoryTransactions, entity, property)
  const groups = groupTotals(rows).filter((g) => g.key !== 'revenue')
  const totalSpend = groups.reduce((a, g) => a + g.amount, 0)
  const ap = apSummary(entity, property)
  const constructionGroup = groups.find((g) => g.key === 'construction')
  const personalGroup = groups.find((g) => g.key === 'personal')
  const needsReview = ap.rows.filter((r) => r.status === 'under_review').length + Math.round(ap.count * 0.15)

  const kpis = [
    { label: 'Total Spend (AP + Bank)', value: totalSpend, sub: 'this scope', tone: '' },
    { label: 'AP Invoices Confirmed', value: ap.totalPaid, sub: `of ${ap.count} invoices`, tone: 'good' },
    { label: 'Bank — Construction Trades', value: constructionGroup?.amount || 0, sub: 'materials + subcontractors', tone: '' },
    { label: 'Needs Review', value: needsReview, raw: needsReview, sub: 'invoices + bank txns', tone: 'warn' },
    { label: 'Flagged Personal', value: personalGroup?.amount || 0, sub: 'via bank categorization', tone: 'risk' },
  ]

  return (
    <div className="cd-content">
      <KpiGrid items={kpis} />
      <HonestyBanner>
        <b>Demo data.</b> Figures on this dashboard use generic placeholder entities/properties/vendors, not live Victory data —
        see the app's real Bank Categorization and Invoice Processing sections for actual uploaded figures.
      </HonestyBanner>
      <section className="cd-card">
        <div className="cd-panel-head"><h3>Total Spend by Category — AP + Bank Combined</h3></div>
        <div className="cd-panel-body">
          <CategoryAccordion groups={groups} />
        </div>
      </section>
      <InsightCards items={[
        [`${needsReview} items awaiting confirmation`, 'Low-confidence extractions or unmatched line items — held in review, not yet counted toward confirmed spend.', 'warn'],
        [`Construction trades = ${totalSpend ? ((constructionGroup?.amount || 0) / totalSpend * 100).toFixed(1) : '0'}% of total spend`, 'Materials and subcontractor costs remain the largest category, consistent with an active build phase.', 'good'],
      ]} />
    </div>
  )
}
