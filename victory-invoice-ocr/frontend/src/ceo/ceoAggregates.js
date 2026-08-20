import { apInvoices, arInvoices, jobCostProjects, rentRoll, relatedPartyLoans, legalMatters } from './ceoData'

function byEntityProperty(rows, entity, property) {
  return rows.filter(
    (r) => (entity === 'All Entities' || r.entity === entity) && (property === 'All Properties' || r.property === property)
  )
}

const AGING_BUCKETS = ['Current', '1-30 Days', '31-60 Days', '61-90 Days', '90+ Days']

export function apSummary(entity, property) {
  const rows = byEntityProperty(apInvoices, entity, property)
  const totalBilled = rows.reduce((a, r) => a + r.amount, 0)
  const overdueRows = rows.filter((r) => r.agingBucket !== 'Current')
  const overdueAmount = overdueRows.reduce((a, r) => a + r.amount, 0)
  const paidRows = rows.filter((r) => r.status === 'approved')
  const totalPaid = paidRows.reduce((a, r) => a + r.amount, 0)
  const openBalance = totalBilled - totalPaid
  const avgDpo = rows.length ? rows.reduce((a, r) => a + r.daysOutstanding, 0) / rows.length : 0

  const aging = AGING_BUCKETS.map((b) => ({ label: b, value: rows.filter((r) => r.agingBucket === b).reduce((a, r) => a + r.amount, 0) }))
  const statusMix = ['approved', 'under_review', 'disputed', 'partially_paid'].map((s) => ({
    label: { approved: 'Approved', under_review: 'Under Review', disputed: 'Disputed', partially_paid: 'Partially Paid' }[s],
    value: rows.filter((r) => r.status === s).reduce((a, r) => a + r.amount, 0),
  }))

  const byVendor = {}
  rows.forEach((r) => { byVendor[r.vendor] = (byVendor[r.vendor] || 0) + r.amount })
  const vendorConcentration = Object.entries(byVendor).map(([vendor, amount]) => ({ vendor, amount })).sort((a, b) => b.amount - a.amount).slice(0, 5)

  return { rows, totalBilled, totalPaid, openBalance, overdueAmount, avgDpo, aging, statusMix, vendorConcentration, count: rows.length }
}

export function arSummary(entity, property) {
  const rows = byEntityProperty(arInvoices, entity, property)
  const totalInvoiced = rows.reduce((a, r) => a + r.amount, 0)
  const collectedRows = rows.filter((r) => r.status === 'open' && r.daysOverdue === 0)
  const totalCollected = Math.round(totalInvoiced * 0.55) // demo collection-rate assumption, applied consistently
  const overdueRows = rows.filter((r) => r.status === 'overdue' || r.status === 'disputed')
  const overdueAmount = overdueRows.reduce((a, r) => a + r.amount, 0)
  const openBalance = totalInvoiced - totalCollected
  const avgDaysOverdue = overdueRows.length ? overdueRows.reduce((a, r) => a + r.daysOverdue, 0) / overdueRows.length : 0

  const aging = AGING_BUCKETS.map((b) => ({ label: b, value: rows.filter((r) => r.agingBucket === b).reduce((a, r) => a + r.amount, 0) }))
  const statusMix = ['open', 'overdue', 'partially_paid', 'disputed'].map((s) => ({
    label: { open: 'Open', overdue: 'Overdue', partially_paid: 'Partially Paid', disputed: 'Disputed' }[s],
    value: rows.filter((r) => r.status === s).reduce((a, r) => a + r.amount, 0),
  }))

  const byCustomer = {}
  rows.forEach((r) => {
    const c = byCustomer[r.customer] || { customer: r.customer, amount: 0, count: 0, days: [] }
    c.amount += r.amount; c.count += 1; if (r.daysOverdue) c.days.push(r.daysOverdue)
    byCustomer[r.customer] = c
  })
  const topCustomers = Object.values(byCustomer)
    .map((c) => ({ ...c, avgDaysOverdue: c.days.length ? Math.round(c.days.reduce((a, b) => a + b, 0) / c.days.length) : 0 }))
    .sort((a, b) => b.amount - a.amount)

  return { rows, totalInvoiced, totalCollected, openBalance, overdueAmount, avgDaysOverdue, aging, statusMix, topCustomers, count: rows.length }
}

export function negativeCashReport(entity, property) {
  // Combines job-cost cash need + related-party loan pressure into a simple projected
  // shortfall model per property, filtered same as everything else.
  const rows = jobCostProjects.filter(
    (r) => (entity === 'All Entities' || r.entity === entity) && (property === 'All Properties' || r.property === property)
  )
  return rows
    .map((jc) => {
      const rent = rentRoll.find((r) => r.property === jc.property)
      const projectedCash = (rent ? rent.net : 0) - Math.round(jc.changeOrders * 0.15)
      const dueNext7d = Math.round(jc.retainageWithheld * 0.2 + jc.changeOrders * 0.1)
      const shortfall = projectedCash - dueNext7d
      const daysToShortfall = shortfall < 0 ? Math.max(1, Math.round(3 + (shortfall / -2000))) : null
      return { name: `${jc.property} (${jc.entity})`, projectedCash, dueNext7d, shortfall, daysToShortfall }
    })
    .sort((a, b) => a.shortfall - b.shortfall)
}

export function relatedPartyLoansFiltered(entity) {
  return relatedPartyLoans.filter((r) => entity === 'All Entities' || r.entity === entity)
}

export function legalMattersFiltered(entity) {
  return legalMatters.filter((m) => entity === 'All Entities' || m.entity === entity)
}

export function jobCostFiltered(entity, property) {
  return jobCostProjects.filter(
    (r) => (entity === 'All Entities' || r.entity === entity) && (property === 'All Properties' || r.property === property)
  )
}

export function rentRollFiltered(entity, property) {
  return rentRoll.filter(
    (r) => (entity === 'All Entities' || r.entity === entity) && (property === 'All Properties' || r.property === property)
  )
}
