import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ScopeBar from '../components/ScopeBar.jsx'
import { useBankFilters } from '../hooks/useBankFilters'
import { makeClient } from '../api'
import { fmtCur } from '../format'
import { downloadSectionsAsPdf } from '../pdfExport'

function Kpi({ label, value, sub, tone, unavailable }) {
  return (
    <div className="kpi" style={{ '--kc': `var(--${tone || 'blue'})`, opacity: unavailable ? 0.55 : 1 }}>
      <div className="top"><span className="label">{label}</span></div>
      <div className="value" style={{ fontSize: unavailable ? 15 : 22 }}>{value}</div>
      <div className="sub">{sub}</div>
    </div>
  )
}

export default function CeoOverviewReal({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const { entities, properties } = useBankFilters(client)
  const [entity, setEntity] = useState('All Entities')
  const [property, setProperty] = useState('All Properties')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const contentRef = useRef(null)

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/ceo/overview', {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setData(data)
      setError('')
    } catch (err) {
      setError('Could not load CEO overview.')
    }
  }, [client, entity, property])

  useEffect(() => { refresh() }, [refresh])

  async function handleDownloadPdf() {
    if (!contentRef.current) return
    setDownloading(true)
    try {
      await downloadSectionsAsPdf([{ el: contentRef.current, label: 'CEO Overview' }], 'victory-ceo-overview.pdf')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>CEO Overview</h1>
          <div className="breadcrumb"><span className="live-dot" />Executive briefing — real uploaded data, no fabricated figures</div>
        </div>
        <div className="topbar-actions">
          <button className="refresh-btn" onClick={handleDownloadPdf} disabled={!data?.has_data || downloading}>
            {downloading ? '⬇ Preparing…' : '⬇ Download PDF'}
          </button>
        </div>
      </div>

      <ScopeBar entities={entities} properties={properties} entity={entity} property={property} onEntityChange={setEntity} onPropertyChange={setProperty} />

      {error && <div className="upload-errors"><div className="upload-error">{error}</div></div>}

      {data && !data.has_data && (
        <div className="empty-note" style={{ padding: 24 }}>{data.reason}</div>
      )}

      {data && data.has_data && (
        <div ref={contentRef}>
          <div className="kpis">
            <Kpi
              label="Related Party Loan Net Position"
              value={fmtCur(Math.abs(data.related_party_net_position))}
              sub={data.related_party_net_position >= 0 ? 'Owed by Victory' : 'Owed to Victory'}
              tone={data.related_party_net_position >= 0 ? 'red' : 'green'}
            />
            <Kpi
              label="Debt Service Load"
              value={data.debt_service_load_pct_of_cash_in !== null ? `${data.debt_service_load_pct_of_cash_in}%` : '—'}
              sub="mortgage + credit card payments, of Cash In"
              tone="purple"
            />
            <Kpi label="Net Cash Position" value={fmtCur(data.net_position)} sub="cash in minus cash out, this scope" tone={data.net_position >= 0 ? 'green' : 'red'} />
            <Kpi label="Legal & Professional Spend" value={fmtCur(data.legal_professional_spend)} sub="this scope, all periods uploaded" tone="amber" />
          </div>

          <div className="kpis" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
            <Kpi label="Cash In" value={fmtCur(data.cash_in)} sub={`${data.transaction_count} transactions, all statuses`} tone="green" />
            <Kpi label="Cash Out" value={fmtCur(data.cash_out)} sub="all category groups" tone="red" />
            <Kpi label="Credit Card Expenses" value={fmtCur(data.credit_card_expenses)} sub="personal-card refs, excluded from Cash In/Out" tone="amber" />
            <Kpi label="Personal Expense Flag" value={fmtCur(data.personal_expense_flag_total)} sub="flagged, excluded from business ops" tone="amber" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
            <div className="card">
              <h2>Net Cash Position by Entity</h2>
              <p className="cardsub">Worst first — top {data.net_position_by_entity.length} entities in scope</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                {data.net_position_by_entity.map((e) => (
                  <div key={e.entity} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
                    <span>{e.entity}</span>
                    <span style={{ fontFamily: 'var(--mono)', fontWeight: 700, color: e.net < 0 ? 'var(--red)' : 'var(--green)' }}>{fmtCur(e.net)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h2>Construction Spend by Property</h2>
              <p className="cardsub">Construction — Trades &amp; Materials, top properties this scope</p>
              {data.construction_by_property.length === 0 ? (
                <div className="empty-note">No construction spend in this scope.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
                  {data.construction_by_property.map((c) => (
                    <div key={c.property} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, padding: '6px 0', borderBottom: '1px solid var(--line)' }}>
                      <span style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.property}</span>
                      <span style={{ fontFamily: 'var(--mono)', fontWeight: 700 }}>{fmtCur(c.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18 }}>
            <div className="card">
              <h2>Other / Unclassified</h2>
              <p className="cardsub">Categorization quality signal — high share here means mapping rules need attention</p>
              <div style={{ fontFamily: 'var(--mono)', fontWeight: 800, fontSize: 22, marginTop: 8 }}>{fmtCur(data.other_unclassified.amount)}</div>
              <div style={{ fontSize: 13, marginTop: 4, color: data.other_unclassified_flag ? 'var(--red)' : 'var(--ink-soft)', fontWeight: data.other_unclassified_flag ? 700 : 400 }}>
                {data.other_unclassified.pct_of_total_outflow ?? 0}% of Cash Out
                {data.other_unclassified_flag && ' — ⚠ exceeds 5%, review categorization rules'}
              </div>
            </div>

            <div className="card">
              <h2>Bank Fees</h2>
              <p className="cardsub">This scope{data.bank_fees_trend ? ', with month-over-month trend' : ''}</p>
              <div style={{ fontFamily: 'var(--mono)', fontWeight: 800, fontSize: 22, marginTop: 8 }}>{fmtCur(data.bank_fees.amount)}</div>
              {data.bank_fees_trend ? (
                <div style={{ fontSize: 13, marginTop: 4, color: data.bank_fees_trend.trend === 'up' ? 'var(--red)' : 'var(--ink-soft)', fontWeight: data.bank_fees_trend.trend === 'up' ? 700 : 400 }}>
                  {data.bank_fees_trend.trend === 'up' ? '⚠ trending up' : data.bank_fees_trend.trend === 'down' ? 'trending down' : 'flat'} {data.bank_fees_trend.delta_pct > 0 ? '+' : ''}{data.bank_fees_trend.delta_pct}% MoM
                </div>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--ink-soft)', marginTop: 4 }}>Insufficient data for a month-over-month trend yet.</div>
              )}
            </div>
          </div>

          <div className="card">
            <h2>Anomaly Flags</h2>
            <p className="cardsub">Month-over-month category moves &gt;25%, from the Trends anomaly-detection logic</p>
            {data.trend_status === 'insufficient_data' ? (
              <div className="empty-note">Insufficient data for trend — {data.trend_reason}</div>
            ) : data.anomalies.length === 0 ? (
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

          <div className="card">
            <h2>Construction — Project Performance</h2>
            <p className="cardsub">Not available in this form — {data.construction_performance_note}</p>
          </div>
        </div>
      )}
    </div>
  )
}
