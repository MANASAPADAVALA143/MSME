import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ScopeBar from '../components/ScopeBar.jsx'
import { useBankFilters } from '../hooks/useBankFilters'
import { makeClient } from '../api'
import { fmtCur } from '../format'
import { downloadSectionsAsPdf } from '../pdfExport'

function Row({ label, amount, bold, note, indent }) {
  return (
    <div style={{ padding: '9px 0', borderBottom: '1px solid var(--line)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', paddingLeft: indent ? 16 : 0 }}>
        <span style={{ fontWeight: bold ? 800 : 500 }}>{label}</span>
        <span style={{ fontFamily: 'var(--mono)', fontWeight: bold ? 800 : 600, color: amount < 0 ? 'var(--red)' : 'var(--ink)' }}>{fmtCur(amount)}</span>
      </div>
      {note && <div style={{ fontSize: 10.5, color: 'var(--ink-soft)', marginTop: 3, paddingLeft: indent ? 16 : 0, maxWidth: 620 }}>{note}</div>}
    </div>
  )
}

export default function IncomeStatementReal({ slug }) {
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
      const { data } = await client.get('/ceo/income-statement', {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setData(data)
      setError('')
    } catch (err) {
      setError('Could not load the income statement.')
    }
  }, [client, entity, property])

  useEffect(() => { refresh() }, [refresh])

  async function handleDownloadPdf() {
    if (!contentRef.current) return
    setDownloading(true)
    try {
      await downloadSectionsAsPdf([{ el: contentRef.current, label: `Income Statement — ${entity}` }], 'victory-income-statement.pdf')
    } finally {
      setDownloading(false)
    }
  }

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>Income Statement</h1>
          <div className="breadcrumb"><span className="live-dot" />Real P&amp;L, computed from categorized transaction data — non-P&amp;L items excluded, shown as memo below</div>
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
          <div className="card">
            <div className="card-head">
              <div>
                <h2>Income Statement — {entity}{property !== 'All Properties' ? ` · ${property}` : ''}</h2>
                <p className="cardsub">{data.transaction_count} categorized transactions in scope, full uploaded date range</p>
              </div>
            </div>

            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-soft)', textTransform: 'uppercase', letterSpacing: '.05em', marginTop: 10, marginBottom: 4 }}>Revenue</div>
            <Row label={data.revenue.label} amount={data.revenue.amount} />
            <Row label="TOTAL REVENUE" amount={data.total_revenue} bold />

            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-soft)', textTransform: 'uppercase', letterSpacing: '.05em', marginTop: 22, marginBottom: 4 }}>Operating Expenses</div>
            {data.operating_expenses.map((l) => (
              <Row key={l.label} label={l.label} amount={l.amount} note={l.note} />
            ))}
            <Row label="TOTAL OPERATING EXPENSES" amount={data.total_operating_expenses} bold />

            <div style={{
              display: 'flex', justifyContent: 'space-between', marginTop: 18, padding: '14px 16px',
              background: data.net_operating_income >= 0 ? 'var(--green-soft)' : 'var(--red-soft)', borderRadius: 10,
            }}>
              <span style={{ fontWeight: 800, fontSize: 15 }}>NET OPERATING INCOME</span>
              <span style={{ fontFamily: 'var(--mono)', fontWeight: 800, fontSize: 17, color: data.net_operating_income >= 0 ? 'var(--green)' : 'var(--red)' }}>
                {fmtCur(data.net_operating_income)}
              </span>
            </div>
          </div>

          <div className="card" style={{ opacity: 0.85 }}>
            <div className="card-head">
              <div>
                <h2>Memo — Non-Operating / Financing Activity</h2>
                <p className="cardsub" style={{ fontWeight: 700, color: 'var(--amber)' }}>{data.not_included_in_net_income_note}</p>
              </div>
            </div>
            <Row label="Loans Received" amount={data.memo.loans_received} indent />
            <Row label="Loans Given / Repaid" amount={data.memo.loans_given_repaid} indent />
            <Row label="Net Financing Activity" amount={data.memo.net_financing_activity} indent bold />
            <Row label="Credit Card Payments" amount={data.memo.credit_card_payments} note="Transfer to a liability — the real expense already happened when the purchase was categorized elsewhere; including this again would double-count spend." indent />
            <Row label="Mortgage Payable (principal)" amount={data.memo.mortgage_payable_principal} note="Balance-sheet item, not P&L." indent />
            <Row label="Internal Transfers" amount={data.memo.internal_transfers} note="Cash moving between the company's own accounts, not a P&L expense." indent />
            <Row label="Personal Expense Flag" amount={data.memo.personal_expense_flag} note="Excluded from business Net Income — but real cash leaving the business, shown here rather than dropped." indent />
            {data.memo.car_loan_expense_note && (
              <Row label="Car Loan Expense (unclassified — needs your call)" amount={data.memo.car_loan_expense} note={data.memo.car_loan_expense_note} indent />
            )}
          </div>
        </div>
      )}
    </div>
  )
}
