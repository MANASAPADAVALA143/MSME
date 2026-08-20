/**
 * Self-contained demo dataset for the CEO Dashboard. Deliberately NOT wired to the
 * app's real Bank Categorization / Invoice Processing data — per the build spec, this
 * dashboard uses generic placeholder naming only (Entity A/B/C, Property A/B/C, Vendor
 * A-F, Related Party A-G), never real Victory data.
 *
 * Every figure here is generated at row level (one row per entity x property x line
 * item), deterministically, from a seeded PRNG keyed by a string hash. Filtering by
 * Entity/Property/Period works by filtering these row-level arrays and re-aggregating —
 * NOT by relabeling a fixed total. That's what makes gap #1 (filters that actually
 * recompute downstream KPIs/tables/charts) real rather than cosmetic.
 */

export const ENTITIES = ['Entity A', 'Entity B', 'Entity C']
export const PROPERTIES = ['Property A', 'Property B', 'Property C']
export const VENDORS = ['Vendor A', 'Vendor B', 'Vendor C', 'Vendor D', 'Vendor E', 'Vendor F']
export const RELATED_PARTIES = ['Related Party A', 'Related Party B', 'Related Party C', 'Related Party D', 'Related Party E', 'Related Party F', 'Related Party G']
export const CUSTOMERS = ['Customer A', 'Customer B', 'Customer C', 'Customer D', 'Customer E', 'Customer F']
export const PERIODS = ['Q3 2026', 'YTD 2026', 'FY 2025']

// Property A belongs to Entity A, Property B to Entity B, Property C to Entity C —
// keeps entity/property filtering internally consistent (selecting Entity B and
// Property A together yields no rows, same as it would against real data).
export const PROPERTY_ENTITY = { 'Property A': 'Entity A', 'Property B': 'Entity B', 'Property C': 'Entity C' }

export const CATEGORY_GROUPS = [
  { key: 'revenue', label: 'Revenue', tone: 'good', items: ['Contract Revenue', 'Rent Income', 'Change Order Revenue', 'Commission Income'] },
  { key: 'construction', label: 'Construction — Trades & Materials', tone: '', items: ['Subcontractor — Plumbing', 'Subcontractor — Electrical', 'Subcontractor — Masonry', 'Subcontractor — HVAC', 'Direct Materials', 'Materials — Flooring'] },
  { key: 'loans', label: 'Related Party Loans', tone: '', items: RELATED_PARTIES.map((p) => `Loan Payable — ${p}`) },
  { key: 'mortgage', label: 'Mortgage & Credit Cards', tone: '', items: ['Mortgage Interest Expense', 'Mortgage Principal', 'Credit Card Payment — Card A', 'Credit Card Payment — Card B'] },
  { key: 'payroll', label: 'Payroll & Overhead', tone: '', items: ['Payroll Expense', 'Legal & Professional Fees', 'Consulting Fees', 'Bank Fees'] },
  { key: 'insurance', label: 'Insurance & Taxes', tone: '', items: ['Insurance', 'Property Taxes', 'Taxes & Licenses'] },
  { key: 'propops', label: 'Property Operations', tone: '', items: ['Utilities', 'Security Monitoring', 'Cleaning & Maintenance', 'Rent Expense'] },
  { key: 'personal', label: '⚠ Flagged Personal', tone: 'risk', items: ['Food & Groceries (Personal)', 'Medical / Dental (Personal)', 'Travel & Entertainment (Personal)', 'Hotel / Accommodations (Personal)'] },
]

// --- deterministic seeded PRNG (mulberry32) keyed by string hash ---
function hashStr(s) {
  let h = 1779033703 ^ s.length
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  return h >>> 0
}
function mulberry32(seed) {
  let a = seed
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function seededAmount(key, min, max) {
  const rnd = mulberry32(hashStr(key))()
  return Math.round(min + rnd * (max - min))
}

// --- category transactions: one row per group item x entity x property ---
export const categoryTransactions = (() => {
  const rows = []
  CATEGORY_GROUPS.forEach((group) => {
    group.items.forEach((item) => {
      PROPERTIES.forEach((property) => {
        const entity = PROPERTY_ENTITY[property]
        const base = group.key === 'revenue' ? [8000, 55000] : group.key === 'personal' ? [200, 3200] : [1500, 28000]
        const amount = seededAmount(`${group.key}|${item}|${property}`, base[0], base[1])
        rows.push({ group: group.key, groupLabel: group.label, item, entity, property, amount })
      })
    })
  })
  return rows
})()

export function filterRows(rows, entity, property) {
  return rows.filter(
    (r) => (entity === 'All Entities' || r.entity === entity) && (property === 'All Properties' || r.property === property)
  )
}

export function groupTotals(rows) {
  const totals = {}
  for (const g of CATEGORY_GROUPS) totals[g.key] = { key: g.key, label: g.label, tone: g.tone, amount: 0, items: {} }
  for (const r of rows) {
    totals[r.group].amount += r.amount
    totals[r.group].items[r.item] = (totals[r.group].items[r.item] || 0) + r.amount
  }
  return CATEGORY_GROUPS.map((g) => ({
    ...totals[g.key],
    lineItems: g.items.map((item) => ({ label: item, amount: totals[g.key].items[item] || 0 })),
  }))
}

// --- AP invoices: ~42 rows across vendors/entities/properties ---
const AP_STATUSES = ['approved', 'under_review', 'disputed', 'partially_paid']
const AGING_BUCKETS = ['Current', '1-30 Days', '31-60 Days', '61-90 Days', '90+ Days']

export const apInvoices = (() => {
  const rows = []
  let n = 0
  VENDORS.forEach((vendor, vi) => {
    PROPERTIES.forEach((property, pi) => {
      const count = 2 + (hashStr(`${vendor}${property}count`) % 2)
      for (let i = 0; i < count; i++) {
        n++
        const key = `ap|${vendor}|${property}|${i}`
        const amount = seededAmount(key + 'amt', 2200, 42000)
        const bucketIdx = hashStr(key + 'bucket') % AGING_BUCKETS.length
        const status = AP_STATUSES[hashStr(key + 'status') % AP_STATUSES.length]
        rows.push({
          id: `INV-${10000 + n}`,
          vendor, entity: PROPERTY_ENTITY[property], property,
          amount, agingBucket: AGING_BUCKETS[bucketIdx], status,
          daysOutstanding: bucketIdx === 0 ? seededAmount(key + 'd', 0, 10) : seededAmount(key + 'd', bucketIdx === 4 ? 91 : (bucketIdx - 1) * 30 + 1, bucketIdx === 4 ? 160 : bucketIdx * 30),
        })
      }
    })
  })
  return rows
})()

// --- AR invoices ---
const AR_STATUSES = ['open', 'overdue', 'partially_paid', 'disputed']
export const arInvoices = (() => {
  const rows = []
  let n = 0
  CUSTOMERS.forEach((customer) => {
    PROPERTIES.forEach((property) => {
      if (hashStr(`${customer}${property}has`) % 3 === 0) return // not every customer touches every property
      n++
      const key = `ar|${customer}|${property}`
      const amount = seededAmount(key + 'amt', 3200, 22000)
      const bucketIdx = hashStr(key + 'bucket') % AGING_BUCKETS.length
      const status = AR_STATUSES[hashStr(key + 'status') % AR_STATUSES.length]
      rows.push({
        id: `RCV-${20000 + n}`,
        customer, entity: PROPERTY_ENTITY[property], property,
        amount, agingBucket: AGING_BUCKETS[bucketIdx], status,
        daysOverdue: status === 'overdue' || status === 'disputed' ? seededAmount(key + 'd', 5, 60) : 0,
      })
    })
  })
  return rows
})()

// --- Construction job cost vs budget, one row per property ---
export const jobCostProjects = PROPERTIES.map((property) => {
  const entity = PROPERTY_ENTITY[property]
  const budget = seededAmount(`jc|${property}|budget`, 280000, 720000)
  const pctComplete = seededAmount(`jc|${property}|pct`, 18, 92)
  const actualCost = Math.round(budget * (pctComplete / 100) * (0.9 + mulberry32(hashStr(`jc|${property}|adj`))() * 0.3))
  const estFinalCost = Math.round(actualCost / (pctComplete / 100))
  return {
    property, entity, budget, actualCost, pctComplete, estFinalCost,
    projectedMargin: budget - estFinalCost,
    changeOrders: seededAmount(`jc|${property}|co`, 4000, 52000),
    retainageHeld: seededAmount(`jc|${property}|rh`, 8000, 42000),
    retainageWithheld: seededAmount(`jc|${property}|rw`, 4000, 28000),
    backlog: seededAmount(`jc|${property}|bl`, 120000, 620000),
  }
})

// --- Rental / rent roll, one row per property ---
export const rentRoll = PROPERTIES.map((property) => {
  const entity = PROPERTY_ENTITY[property]
  const units = seededAmount(`rr|${property}|units`, 2, 6)
  const occupied = Math.max(0, units - (hashStr(`rr|${property}|vac`) % 2))
  const income = seededAmount(`rr|${property}|inc`, 12000, 42000)
  const expense = seededAmount(`rr|${property}|exp`, 3000, 12000)
  return { property, entity, units, occupied, income, expense, net: income - expense }
})

// --- Related party loans, one row per counterparty (spans entities) ---
export const relatedPartyLoans = RELATED_PARTIES.map((party) => {
  const received = seededAmount(`rpl|${party}|recv`, 0, 65000)
  const given = seededAmount(`rpl|${party}|given`, 0, 40000)
  const entity = ENTITIES[hashStr(`rpl|${party}|entity`) % ENTITIES.length]
  return { party, entity, received, given, net: received - given }
})

// --- Legal & professional matters ---
export const legalMatters = [
  { matter: 'Matter A — Contract Review', firm: 'Legal Firm A', entity: 'Entity A', amount: 12400, status: 'confirmed' },
  { matter: 'Matter B — Lien Filing Support', firm: 'Legal Firm B', entity: 'Entity B', amount: 9200, status: 'confirmed' },
  { matter: 'Matter C — General Counsel Retainer', firm: 'Legal Firm C', entity: 'Entity A', amount: 7150, status: 'review' },
]

// --- Insurance & subscriptions ---
export const insurancePolicies = [
  { type: 'General Liability', provider: 'Insurance Provider A', amount: 4200, frequency: 'Monthly' },
  { type: 'Property Insurance', provider: 'Insurance Provider B', amount: 2850, frequency: 'Monthly' },
  { type: 'Workers Compensation', provider: 'Insurance Provider C', amount: 3600, frequency: 'Monthly' },
  { type: 'Vehicle Insurance', provider: 'Insurance Provider A', amount: 680, frequency: 'Monthly' },
]
export const subscriptions = [
  { service: 'Accounting Software', category: 'Business Tool', amount: 180, frequency: 'Monthly' },
  { service: 'Project Management Tool', category: 'Business Tool', amount: 95, frequency: 'Monthly' },
  { service: 'Cloud Storage', category: 'Business Tool', amount: 45, frequency: 'Monthly' },
  { service: 'Streaming Service (flagged personal)', category: 'Personal', amount: 22, frequency: 'Monthly' },
  { service: 'Design Software', category: 'Business Tool', amount: 60, frequency: 'Monthly' },
]

// --- cash flow trend (portfolio-level, 6 periods) ---
export const cashFlowTrend = ['Mar 2026', 'Apr 2026', 'May 2026', 'Jun 2026', 'Jul 2026', 'Aug 2026'].map((month) => ({
  month, net: seededAmount(`cft|${month}`, -8000, 34000),
}))
