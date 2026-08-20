import { useCallback, useEffect, useMemo, useState } from 'react'
import ScopeBar from '../components/ScopeBar.jsx'
import { useBankFilters } from '../hooks/useBankFilters'
import { makeClient } from '../api'
import { fmtCur } from '../format'

const TREND_ARROW = { up: '↑', down: '↓', flat: '→' }

function CategoryCard({ c }) {
  const goodUp = c.direction_good === true
  const badUp = c.direction_good === false
  const color = c.trend === 'flat' ? 'var(--ink-soft)' : goodUp ? 'var(--ok, #1a9c5e)' : badUp ? 'var(--danger, #d64545)' : 'var(--ink-soft)'
  return (
    <div className="card" style={{ padding: 12 }}>
      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-soft)', marginBottom: 4 }}>{c.section}</div>
      <div style={{ fontFamily: 'var(--mono)', fontWeight: 800, fontSize: 18 }}>{fmtCur(c.current_total)}</div>
      {c.delta_pct !== null ? (
        <div style={{ fontSize: 12, fontWeight: 700, color }}>
          {TREND_ARROW[c.trend]} {fmtCur(Math.abs(c.delta_abs))} ({c.delta_pct > 0 ? '+' : ''}{c.delta_pct}%)
        </div>
      ) : (
        <div style={{ fontSize: 12, color: 'var(--ink-soft)' }}>no prior-period activity</div>
      )}
      <div style={{ fontSize: 11, color: 'var(--ink-soft)', marginTop: 2 }}>{c.current_count} txns</div>
    </div>
  )
}

function SubPanel({ title, children }) {
  return (
    <div className="card">
      <h2 style={{ fontSize: 13 }}>{title}</h2>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 8 }}>{children}</div>
    </div>
  )
}

function Metric({ label, value, note }) {
  return (
    <div style={{ minWidth: 150 }}>
      <div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>{label}</div>
      <div style={{ fontFamily: 'var(--mono)', fontWeight: 800, fontSize: 15 }}>{value ?? '—'}</div>
      {note && <div style={{ fontSize: 10.5, color: 'var(--ink-soft)', maxWidth: 220 }}>{note}</div>}
    </div>
  )
}

function BreakdownList({ items, unit = '' }) {
  if (!items || !items.length) return <span style={{ fontSize: 11, color: 'var(--ink-soft)' }}>no data</span>
  return (
    <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12 }}>
      {items.slice(0, 6).map((i) => <li key={i.name}>{i.name}: {fmtCur(i.amount)}{unit}</li>)}
    </ul>
  )
}

function Matrix({ title, matrix }) {
  if (!matrix || !matrix.columns.length) return (
    <div className="card"><h2 style={{ fontSize: 13 }}>{title}</h2><div className="empty-note">No data for this period.</div></div>
  )
  return (
    <div className="card" style={{ overflowX: 'auto' }}>
      <h2 style={{ fontSize: 13 }}>{title}</h2>
      <table className="pivot">
        <thead>
          <tr>
            <th>Category</th>
            {matrix.columns.map((c) => <th key={c}>{c}</th>)}
            <th>Row Total</th>
          </tr>
        </thead>
        <tbody>
          {matrix.rows.map((r) => (
            <tr key={r.section}>
              <td>{r.section}</td>
              {matrix.columns.map((c) => <td key={c}>{fmtCur(r.values[c])}</td>)}
              <td style={{ fontWeight: 700 }}>{fmtCur(r.row_total)}</td>
            </tr>
          ))}
          <tr className="total-row">
            <td>Column Total</td>
            {matrix.columns.map((c) => <td key={c}>{fmtCur(matrix.col_totals[c])}</td>)}
            <td>{fmtCur(matrix.grand_total)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

export default function TrendsView({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const { entities, properties } = useBankFilters(client)
  const [entity, setEntity] = useState('All Entities')
  const [property, setProperty] = useState('All Properties')
  const [period, setPeriod] = useState('')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/trends', {
        params: {
          entity: entity === 'All Entities' ? undefined : entity,
          property: property === 'All Properties' ? undefined : property,
          period: period || undefined,
        },
      })
      setData(data)
      setError('')
    } catch (err) {
      setError('Could not load trends.')
    }
  }, [client, entity, property, period])

  useEffect(() => { refresh() }, [refresh])

  if (error) return <div className="upload-errors"><div className="upload-error">{error}</div></div>
  if (!data) return null

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>Trends</h1>
          <div className="breadcrumb"><span className="live-dot" />Month-over-month · reporting layer over categorized data</div>
        </div>
      </div>

      <ScopeBar entities={entities} properties={properties} entity={entity} property={property} onEntityChange={setEntity} onPropertyChange={setProperty} />

      {data.periods_available && data.periods_available.length > 0 && (
        <div className="scope-bar">
          <span className="sl">Period</span>
          <select value={period || data.current_period || ''} onChange={(e) => setPeriod(e.target.value)}>
            {data.periods_available.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
      )}

      {data.insufficient_data ? (
        <div className="empty-note" style={{ padding: 24 }}>
          <b>Insufficient data for trend</b> — need at least 2 periods. {data.reason}
        </div>
      ) : (
        <>
          <div className="card-head" style={{ marginBottom: 8 }}>
            <div><h2 style={{ fontSize: 13, margin: 0 }}>Category Group KPIs — {data.prior_period} → {data.current_period}</h2></div>
          </div>
          <div className="kpis" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))' }}>
            {data.categories.map((c) => <CategoryCard key={c.section} c={c} />)}
          </div>

          <SubPanel title="Revenue / Income">
            <Metric label="Total Revenue" value={fmtCur(data.highlights.revenue.total_revenue)} />
            <Metric label="Top-3 Source Concentration" value={`${data.highlights.revenue.top3_concentration_pct}%`} />
            <div>
              <div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>Revenue Mix</div>
              <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12 }}>
                {Object.entries(data.highlights.revenue.mix_pct).map(([k, v]) => <li key={k}>{k}: {v}%</li>)}
              </ul>
            </div>
          </SubPanel>

          <SubPanel title="Loans">
            <Metric label="Total Loan Inflow" value={fmtCur(data.highlights.loans.total_loan_inflow)} />
            <Metric label="Loan Dependency Ratio" value={data.highlights.loans.loan_dependency_ratio ?? '—'} note="Loans Received ÷ Total Revenue" />
            <Metric label="Largest Lender Concentration" value={`${data.highlights.loans.largest_lender_concentration_pct}%`} />
            <Metric label="Net Related-Party Position" value={fmtCur(data.highlights.loans.net_related_party_position)} note={`trend: ${data.highlights.loans.net_related_party_trend}`} />
          </SubPanel>

          <SubPanel title="Mortgage">
            <Metric label="Total Payment" value={fmtCur(data.highlights.mortgage.total)} />
            <Metric label="% of Rent Income" value={data.highlights.mortgage.pct_of_rent_income !== null ? `${data.highlights.mortgage.pct_of_rent_income}%` : '—'} />
            <div><div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>By Property</div><BreakdownList items={data.highlights.mortgage.by_property} /></div>
          </SubPanel>

          <SubPanel title="Payroll">
            <Metric label="Total" value={fmtCur(data.highlights.payroll.total)} />
            <Metric label="% of Revenue" value={data.highlights.payroll.pct_of_revenue !== null ? `${data.highlights.payroll.pct_of_revenue}%` : '—'} />
          </SubPanel>

          <SubPanel title="Credit Card Payments">
            <Metric label="Total" value={fmtCur(data.highlights.credit_card.total)} />
            <Metric label="% of Total Outflow" value={data.highlights.credit_card.pct_of_total_outflow !== null ? `${data.highlights.credit_card.pct_of_total_outflow}%` : '—'} />
          </SubPanel>

          <SubPanel title="Bank Transfers / Fees">
            <Metric label="Total Bank Fees" value={fmtCur(data.highlights.bank_fees.total)}
              note={data.highlights.bank_fees.trending_up ? '⚠ trending up — ' + data.highlights.bank_fees.note : 'stable / down'} />
          </SubPanel>

          <SubPanel title="Insurance">
            <Metric label="Total" value={fmtCur(data.highlights.insurance.total)} />
            <Metric label="% of Revenue" value={data.highlights.insurance.pct_of_revenue !== null ? `${data.highlights.insurance.pct_of_revenue}%` : '—'} />
            <div><div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>By Type/Property</div><BreakdownList items={data.highlights.insurance.by_type} /></div>
          </SubPanel>

          <SubPanel title="Legal & Professional">
            <Metric label="Total" value={fmtCur(data.highlights.legal_professional.total)}
              note={data.highlights.legal_professional.spike_flag ? '⚠ spike >25% — possible early dispute/compliance signal' : null} />
            <div><div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>By Entity</div><BreakdownList items={data.highlights.legal_professional.by_entity} /></div>
            <div><div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>By Project</div><BreakdownList items={data.highlights.legal_professional.by_project} /></div>
          </SubPanel>

          <SubPanel title="Property Management">
            <Metric label="Total PM Fees" value={fmtCur(data.highlights.property_management.total)} />
            <Metric label="PM Fee % of Rent Income" value={data.highlights.property_management.pct_of_rent_income !== null ? `${data.highlights.property_management.pct_of_rent_income}%` : '—'} />
          </SubPanel>

          <SubPanel title="Rent Expense">
            <Metric label="Total" value={fmtCur(data.highlights.rent_expense.total)} />
            <div><div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>By Entity</div><BreakdownList items={data.highlights.rent_expense.by_entity} /></div>
          </SubPanel>

          <SubPanel title="Taxes">
            <Metric label="Total" value={fmtCur(data.highlights.taxes.total)} />
            <Metric label="% of Revenue" value={data.highlights.taxes.pct_of_revenue !== null ? `${data.highlights.taxes.pct_of_revenue}%` : '—'} />
            <div><div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>Property Tax by Property</div><BreakdownList items={data.highlights.taxes.by_property} /></div>
          </SubPanel>

          <SubPanel title="Licenses & Permits">
            <Metric label="Total" value={fmtCur(data.highlights.licenses_permits.total)} note={data.highlights.licenses_permits.note} />
          </SubPanel>

          <SubPanel title="Utilities">
            <Metric label="Total" value={fmtCur(data.highlights.utilities.total)} />
            <div><div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>By Property</div><BreakdownList items={data.highlights.utilities.by_property} /></div>
            <Metric label="Utilities vs. Occupancy" value="—" note={data.highlights.utilities.occupancy_note} />
          </SubPanel>

          <SubPanel title="Security">
            <Metric label="Total" value={fmtCur(data.highlights.security.total)} />
            <div><div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>By Property</div><BreakdownList items={data.highlights.security.by_property} /></div>
          </SubPanel>

          <SubPanel title="Construction — Trades & Materials">
            <Metric label="Total" value={fmtCur(data.highlights.construction.total)} />
            <div><div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>Spend by Project</div><BreakdownList items={data.highlights.construction.by_project} /></div>
            <Metric label="Spend vs. Budget" value="—" note={data.highlights.construction.budget_note} />
          </SubPanel>

          <SubPanel title="Cleaning & Maintenance">
            <Metric label="Total" value={fmtCur(data.highlights.cleaning_maintenance.total)} />
            <div><div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>By Property</div><BreakdownList items={data.highlights.cleaning_maintenance.by_property} /></div>
          </SubPanel>

          <SubPanel title="Other / Unclassified">
            <Metric label="Total" value={fmtCur(data.highlights.other_unclassified.total)} />
            <Metric label="Share of Spend" value={data.highlights.other_unclassified.share_of_spend_pct !== null ? `${data.highlights.other_unclassified.share_of_spend_pct}%` : '—'}
              note={data.highlights.other_unclassified.share_growing ? '⚠ growing share — categorization rules likely need updating' : null} />
          </SubPanel>

          <SubPanel title="Personal Expense Flag">
            <Metric label="Total" value={fmtCur(data.highlights.personal_expense_flag.total)} />
            <Metric label="% of Total Outflow" value={data.highlights.personal_expense_flag.pct_of_total_outflow !== null ? `${data.highlights.personal_expense_flag.pct_of_total_outflow}%` : '—'} />
            <div><div style={{ fontSize: 11, color: 'var(--ink-soft)' }}>By Entity</div><BreakdownList items={data.highlights.personal_expense_flag.by_entity} /></div>
          </SubPanel>

          <Matrix title="Category × Entity" matrix={data.matrix_entity} />
          <Matrix title="Category × Project" matrix={data.matrix_project} />

          <div className="card">
            <h2 style={{ fontSize: 13 }}>Anomaly Flags — {'>'}25% MoM move</h2>
            {data.anomalies.length === 0 ? (
              <div className="empty-note">No category moved more than 25% month-over-month.</div>
            ) : (
              <div className="insights">
                {data.anomalies.map((a) => (
                  <div className={`insight-card ${a.seasonal_expected ? 'warn' : 'risk'}`} key={a.section}>
                    <div className="ihead">{a.seasonal_expected ? '📅' : '🚩'} {a.section} {a.delta_pct > 0 ? '+' : ''}{a.delta_pct}%</div>
                    <div className="ibody">{a.prompt}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}
