import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { downloadSectionsAsPdf } from '../pdfExport'
import ScopeBar from '../components/ScopeBar.jsx'
import BarList from '../components/BarList.jsx'
import BankTransactionsTable from '../components/BankTransactionsTable.jsx'
import ConfirmedTable from '../components/ConfirmedTable.jsx'
import ReviewTable from '../components/ReviewTable.jsx'
import { useBankFilters } from '../hooks/useBankFilters'
import { makeClient } from '../api'
import { fmtCur } from '../format'

const FLAG_STYLE = {
  'High Concentration': { bg: 'var(--red-soft)', color: 'var(--red)' },
  'No Invoices on File': { bg: 'var(--amber-soft)', color: 'var(--amber)' },
  'Needs Review': { bg: 'var(--amber-soft)', color: 'var(--amber)' },
}

function normKey(s) {
  return (s || '').trim().toLowerCase().replace(/\s+/g, ' ')
}

function Kpi({ label, value, sub }) {
  return (
    <div className="kpi">
      <div className="top"><span className="label">{label}</span></div>
      <div className="value" style={{ fontSize: 20 }}>{value}</div>
      <div className="sub">{sub}</div>
    </div>
  )
}

function VendorDetail({ vendor, bankTransactions, invoices, accounts, onAccountChange }) {
  const key = normKey(vendor.vendor_name)
  const bankRows = bankTransactions.filter((t) => normKey(t.party_name) === key)
  const invoiceRows = invoices.filter((i) => normKey(i.vendor_name) === key)

  return (
    <div style={{ padding: '14px 4px' }}>
      {invoiceRows.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-soft)', marginBottom: 6 }}>INVOICES ({invoiceRows.length})</div>
          <ConfirmedTable invoices={invoiceRows} />
          <ReviewTable invoices={invoiceRows} filter="All Confidence" onSave={() => {}} onConfirm={() => {}} confirmingId={null} />
        </div>
      )}
      <div>
        <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-soft)', marginBottom: 6 }}>BANK TRANSACTIONS ({bankRows.length})</div>
        <BankTransactionsTable transactions={bankRows} accounts={accounts} onAccountChange={onAccountChange} />
      </div>
    </div>
  )
}

export default function VendorDashboard({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const { entities, properties } = useBankFilters(client)
  const [entity, setEntity] = useState('All Entities')
  const [property, setProperty] = useState('All Properties')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [expanded, setExpanded] = useState(null)
  const [bankTransactions, setBankTransactions] = useState([])
  const [invoices, setInvoices] = useState([])
  const [accounts, setAccounts] = useState([])
  const [downloading, setDownloading] = useState(false)
  const contentRef = useRef(null)

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/vendor-dashboard', {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setData(data)
      setError('')
    } catch (err) {
      setError('Could not load the vendor dashboard.')
    }
  }, [client, entity, property])

  async function handleDownloadPdf() {
    if (!contentRef.current) return
    setDownloading(true)
    try {
      await downloadSectionsAsPdf([{ el: contentRef.current, label: 'Vendor Dashboard' }], 'victory-vendor-dashboard.pdf', { singlePage: true })
    } finally {
      setDownloading(false)
    }
  }

  useEffect(() => { refresh() }, [refresh])

  useEffect(() => {
    client.get('/bank/transactions').then(({ data }) => setBankTransactions(data)).catch(() => {})
    client.get('/invoices').then(({ data }) => setInvoices(data)).catch(() => {})
    client.get('/bank/accounts').then(({ data }) => setAccounts(data)).catch(() => {})
  }, [client])

  async function handleAccountChange(id, qbAccount) {
    try {
      const { data } = await client.patch(`/bank/transactions/${id}`, { qb_account: qbAccount })
      setBankTransactions((prev) => prev.map((t) => (t.id === id ? data : t)))
    } catch (err) {
      setError('Could not update category.')
    }
  }

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>Vendor Dashboard</h1>
          <div className="breadcrumb"><span className="live-dot" />Consolidated vendor register — invoice + bank data, real uploaded activity</div>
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
          <div className="kpis" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
            <Kpi label="Total Vendor Spend" value={fmtCur(data.kpis.total_vendor_spend)} sub="this scope" />
            <Kpi label="Active Vendor Count" value={data.kpis.active_vendor_count} sub="with spend or activity" />
            <Kpi label="Top Vendor Concentration" value={data.kpis.top_vendor_pct !== null ? `${data.kpis.top_vendor_pct}%` : '—'} sub="single largest vendor" />
            <Kpi label="Top 3 Vendor Concentration" value={data.kpis.top3_vendor_pct !== null ? `${data.kpis.top3_vendor_pct}%` : '—'} sub="combined" />
            <Kpi label="Vendors Needing Review" value={data.kpis.vendors_needing_review} sub="low categorization or open review" />
            <Kpi label="Avg Days to Pay" value="Insufficient data" sub={data.kpis.avg_days_to_pay_note} />
          </div>

          <div style={{ fontSize: 11, color: 'var(--ink-soft)', marginBottom: 14, lineHeight: 1.6 }}>
            ℹ️ {data.invoice_scope_note}<br />
            ℹ️ {data.open_balance_note}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 18 }}>
            <div className="card">
              <h2>Vendor Concentration — Top 10</h2>
              <p className="cardsub">By total spend, this scope</p>
              <BarList items={data.concentration_top10} />
            </div>
            <div className="card">
              <h2>Insights</h2>
              <p className="cardsub">Auto-generated from real vendor data</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {data.insights.map((i, idx) => (
                  <div className={`insight-card ${i.cls}`} key={idx} style={{ padding: '10px 14px' }}>
                    <div className="ihead" style={{ fontSize: 12.5 }}>{i.icon} {i.title}</div>
                    <div className="ibody" style={{ fontSize: 11.5 }}>{i.body}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: 0 }}>
            <div style={{ padding: '20px 22px 0' }}>
              <h2>Vendor Register</h2>
              <p className="cardsub">{data.register.length} vendors — click a row to see invoices &amp; bank transactions</p>
            </div>
            <div className="scrollbox">
              <table className="review txn-table">
                <thead>
                  <tr>
                    <th>Vendor</th><th>Total Spend</th><th># Txns</th><th>Avg Txn</th>
                    <th>Last Payment</th><th>Open Balance</th><th>Categorized %</th><th>Flags</th>
                  </tr>
                </thead>
                <tbody>
                  {data.register.map((v) => (
                    <Fragment key={v.vendor_name}>
                      <tr
                        onClick={() => setExpanded(expanded === v.vendor_name ? null : v.vendor_name)}
                        style={{ cursor: 'pointer' }}
                      >
                        <td style={{ fontWeight: 700 }}>{expanded === v.vendor_name ? '▾ ' : '▸ '}{v.vendor_name}</td>
                        <td>{fmtCur(v.total_spend)}</td>
                        <td>{v.txn_count}</td>
                        <td>{fmtCur(v.avg_txn_size)}</td>
                        <td>{v.last_payment_date || '—'}</td>
                        <td>{fmtCur(v.open_balance)}</td>
                        <td>{v.categorization_completeness_pct !== null ? `${v.categorization_completeness_pct}%` : '—'}</td>
                        <td>
                          {v.flags.map((f) => (
                            <span key={f} className="category-tag" style={{ background: FLAG_STYLE[f]?.bg, color: FLAG_STYLE[f]?.color, borderColor: 'transparent', marginRight: 4 }}>{f}</span>
                          ))}
                        </td>
                      </tr>
                      {expanded === v.vendor_name && (
                        <tr>
                          <td colSpan={8} style={{ background: 'var(--paper)' }}>
                            {v.dedup_note && <div className="warning-item" style={{ marginBottom: 10 }}>⚠ {v.dedup_note}</div>}
                            <VendorDetail vendor={v} bankTransactions={bankTransactions} invoices={invoices} accounts={accounts} onAccountChange={handleAccountChange} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
