import KpiGrid from '../components/KpiGrid.jsx'
import ValueTable from '../components/ValueTable.jsx'
import BarChart from '../components/BarChart.jsx'
import { fmtCur, pct } from '../ceoFormat'
import { categoryTransactions, filterRows, groupTotals } from '../ceoData'

export default function CategoryKpis({ entity, property }) {
  const rows = filterRows(categoryTransactions, entity, property)
  const groups = groupTotals(rows)

  const g = (key) => groups.find((x) => x.key === key)?.amount || 0
  const revenue = g('revenue')
  const construction = g('construction')
  const loans = g('loans')
  const mortgage = g('mortgage')
  const payroll = g('payroll')
  const insurance = g('insurance')
  const propops = g('propops')
  const personal = g('personal')
  const totalOutflow = construction + loans + mortgage + payroll + insurance + propops + personal
  const totalOutflowNoFlag = totalOutflow - personal

  const kpis = [
    { label: 'Total Revenue (Categorized)', value: revenue, sub: 'Contract + Rent + Change Order + Commission', tone: 'good' },
    { label: 'Total Outflow (Categorized)', value: totalOutflow, sub: 'all category groups combined', tone: '' },
    { label: 'Construction Spend Ratio', value: totalOutflowNoFlag ? (construction / totalOutflowNoFlag) * 100 : 0, isPct: true, sub: 'of total business outflow', tone: '' },
    { label: 'Payroll & Overhead Ratio', value: totalOutflowNoFlag ? (payroll / totalOutflowNoFlag) * 100 : 0, isPct: true, sub: 'of total business outflow', tone: '' },
    { label: 'Debt Service Load', value: totalOutflowNoFlag ? (mortgage / totalOutflowNoFlag) * 100 : 0, isPct: true, sub: 'mortgage + credit card payments', tone: 'warn' },
    { label: 'Related Party Loan Exposure', value: loans, sub: 'payable this period', tone: '' },
    { label: 'Insurance & Tax Load', value: totalOutflowNoFlag ? (insurance / totalOutflowNoFlag) * 100 : 0, isPct: true, sub: 'of total business outflow', tone: '' },
    { label: 'Personal Spend Leakage', value: totalOutflow ? (personal / totalOutflow) * 100 : 0, isPct: true, sub: 'of ALL outflow incl. flagged', tone: 'risk' },
  ]

  const spendMixGroups = groups.filter((gr) => gr.key !== 'revenue')
  const spendMixLabels = spendMixGroups.map((gr) => gr.label)
  const spendMixValues = spendMixGroups.map((gr) => gr.amount)

  const ratioRows = [
    ['Revenue / Total Outflow', totalOutflow ? (revenue / totalOutflow).toFixed(2) + 'x' : '—', revenue > totalOutflow ? 'Revenue covers outflow' : 'Outflow exceeds revenue'],
    ['Construction / Payroll', payroll ? (construction / payroll).toFixed(2) + 'x' : '—', 'Trade spend relative to labor & overhead'],
    ['Debt Service / Revenue', revenue ? pct((mortgage / revenue) * 100) : '—', 'Share of revenue going to debt payments'],
    ['Personal / Business Outflow', totalOutflowNoFlag ? pct((personal / totalOutflowNoFlag) * 100) : '—', 'Personal spend as % of clean business spend'],
  ]

  const groupDetailRows = groups.map((gr) => [
    gr.label, fmtCur(gr.amount),
    totalOutflow ? pct((gr.amount / totalOutflow) * 100) : '—',
    revenue ? pct((gr.amount / revenue) * 100) : '—',
  ])
  const groupDetailTotal = ['Total', fmtCur(totalOutflow), '100.0%', revenue ? pct((totalOutflow / revenue) * 100) : '—']

  return (
    <div className="cd-content">
      <KpiGrid items={kpis} />
      <div className="cd-grid-2">
        <section className="cd-card">
          <div className="cd-panel-head"><h3>Spend Mix — % of Total Outflow by Group</h3></div>
          <div className="cd-panel-body">
            <BarChart labels={spendMixLabels} values={spendMixValues} color="rgba(0,100,148,0.75)" />
          </div>
        </section>
        <section className="cd-card">
          <div className="cd-panel-head"><h3>Key Ratios</h3></div>
          <div className="cd-panel-body">
            <ValueTable headers={['Ratio', 'Value', 'What it means']} rows={ratioRows} />
          </div>
        </section>
      </div>
      <section className="cd-card">
        <div className="cd-panel-head"><h3>Group Totals — Full Detail</h3></div>
        <div className="cd-panel-body">
          <ValueTable headers={['Category Group', 'Amount', '% of Total Outflow', '% of Revenue']} rows={groupDetailRows} totalRow={groupDetailTotal} />
        </div>
      </section>
    </div>
  )
}
