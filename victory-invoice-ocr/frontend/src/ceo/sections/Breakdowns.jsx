import ValueTable from '../components/ValueTable.jsx'
import { fmtCur } from '../ceoFormat'
import { categoryTransactions, ENTITIES, PROPERTIES, insurancePolicies, subscriptions } from '../ceoData'
import { apInvoices } from '../ceoData'

export default function Breakdowns({ entity, property }) {
  const rows = categoryTransactions.filter(
    (r) => (entity === 'All Entities' || r.entity === entity) && (property === 'All Properties' || r.property === property)
  )
  const apRows = apInvoices.filter(
    (r) => (entity === 'All Entities' || r.entity === entity) && (property === 'All Properties' || r.property === property)
  )

  const entities = entity === 'All Entities' ? ENTITIES : [entity]
  const entityRows = entities.map((e) => {
    const eRows = rows.filter((r) => r.entity === e)
    const inflow = eRows.filter((r) => r.group === 'revenue').reduce((a, r) => a + r.amount, 0)
    const outflow = eRows.filter((r) => r.group !== 'revenue').reduce((a, r) => a + r.amount, 0)
    return [e, fmtCur(inflow), fmtCur(outflow), inflow - outflow >= 0 ? fmtCur(inflow - outflow) : `-${fmtCur(outflow - inflow)}`]
  })

  const properties = property === 'All Properties' ? (entity === 'All Entities' ? PROPERTIES : PROPERTIES.filter((p) => entity === 'All Entities' || rows.some((r) => r.property === p))) : [property]
  const propertyRows = properties.map((p) => {
    const pRows = rows.filter((r) => r.property === p && r.group !== 'revenue')
    const spend = pRows.reduce((a, r) => a + r.amount, 0)
    return [p, fmtCur(spend)]
  })

  const byVendor = {}
  apRows.forEach((r) => {
    const v = byVendor[r.vendor] || { vendor: r.vendor, amount: 0, count: 0 }
    v.amount += r.amount; v.count += 1
    byVendor[r.vendor] = v
  })
  const vendorRows = Object.values(byVendor).sort((a, b) => b.amount - a.amount).map((v) => [v.vendor, fmtCur(v.amount), String(v.count), fmtCur(Math.round(v.amount / v.count))])

  const insuranceRows = insurancePolicies.map((p) => [p.type, p.provider, fmtCur(p.amount), p.frequency])
  const insuranceTotal = insurancePolicies.reduce((a, p) => a + p.amount, 0)

  const subscriptionRows = subscriptions.map((s) => [s.service, s.category, fmtCur(s.amount), s.frequency])
  const subscriptionTotal = subscriptions.reduce((a, s) => a + s.amount, 0)

  return (
    <div className="cd-content">
      <div className="cd-grid-2">
        <section className="cd-card">
          <div className="cd-panel-head"><h3>By Entity</h3></div>
          <div className="cd-panel-body">
            <ValueTable headers={['Entity', 'Inflow', 'Outflow', 'Net Position']} rows={entityRows} />
          </div>
        </section>
        <section className="cd-card">
          <div className="cd-panel-head"><h3>By Property</h3></div>
          <div className="cd-panel-body">
            <ValueTable headers={['Property', 'Total Spend']} rows={propertyRows} />
          </div>
        </section>
      </div>

      <section className="cd-card">
        <div className="cd-panel-head"><h3>By Vendor</h3></div>
        <div className="cd-panel-body">
          <ValueTable headers={['Vendor', 'Total Spend', '# Invoices', 'Avg per Invoice']} rows={vendorRows} />
        </div>
      </section>

      <div className="cd-grid-2">
        <section className="cd-card">
          <div className="cd-panel-head">
            <h3>Insurance Payments</h3>
            <p className="cd-subtle">By policy type, current period</p>
          </div>
          <div className="cd-panel-body">
            <ValueTable
              headers={['Policy Type', 'Provider', 'Amount', 'Frequency']}
              rows={insuranceRows}
              totalRow={['Total', '', fmtCur(insuranceTotal), '']}
            />
          </div>
        </section>
        <section className="cd-card">
          <div className="cd-panel-head">
            <h3>Subscriptions</h3>
            <p className="cd-subtle">Recurring software/service charges, monthly equivalent — portfolio level, not entity/property scoped</p>
          </div>
          <div className="cd-panel-body">
            <ValueTable
              headers={['Service', 'Category', 'Amount', 'Frequency']}
              rows={subscriptionRows}
              totalRow={['Total', '', fmtCur(subscriptionTotal), '']}
            />
          </div>
        </section>
      </div>
    </div>
  )
}
