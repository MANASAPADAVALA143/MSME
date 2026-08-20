import ValueTable from '../components/ValueTable.jsx'
import { fmtCur } from '../ceoFormat'
import { categoryTransactions, ENTITIES, PROPERTIES } from '../ceoData'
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

  const insurance = rows.filter((r) => r.item === 'Insurance').reduce((a, r) => a + r.amount, 0)
  const taxes = rows.filter((r) => r.item === 'Property Taxes' || r.item === 'Taxes & Licenses').reduce((a, r) => a + r.amount, 0)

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
          <div className="cd-panel-head"><h3>Insurance &amp; Taxes</h3></div>
          <div className="cd-panel-body">
            <ValueTable headers={['Category', 'Amount']} rows={[['Insurance', fmtCur(insurance)], ['Property Taxes / Licenses', fmtCur(taxes)]]} />
          </div>
        </section>
        <section className="cd-card">
          <div className="cd-panel-head"><h3>Subscriptions</h3></div>
          <div className="cd-panel-body">
            <p className="cd-subtle">Recurring software/service charges — portfolio level, not entity/property scoped</p>
          </div>
        </section>
      </div>
    </div>
  )
}
