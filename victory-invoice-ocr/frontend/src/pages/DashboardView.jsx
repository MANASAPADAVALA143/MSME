import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ScopeBar from '../components/ScopeBar.jsx'
import BarList from '../components/BarList.jsx'
import StatusDonut from '../components/StatusDonut.jsx'
import CashTrendChart from '../components/CashTrendChart.jsx'
import { useBankFilters } from '../hooks/useBankFilters'
import { makeClient } from '../api'
import { fmtCur } from '../format'
import { downloadSectionsAsPdf } from '../pdfExport'

const TODAY = new Date().toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })

function Kpi({ label, value, sub, ic, icon }) {
  return (
    <div className="kpi" style={{ '--kc': `var(--${ic})` }}>
      <div className="top"><span className="label">{label}</span><span className={`ic ${ic}`}>{icon}</span></div>
      <div className="value">{value}</div>
      <div className="sub">{sub}</div>
    </div>
  )
}

function AccuracyRow({ metric }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
      <div>
        <div style={{ fontWeight: 700, fontSize: 13 }}>
          {metric.label}
          {metric.illustrative && <span className="cat-flag" style={{ marginLeft: 8 }}>ILLUSTRATIVE</span>}
        </div>
        <div style={{ fontSize: 11.5, color: 'var(--ink-soft)', marginTop: 2, maxWidth: 480 }}>{metric.note}</div>
      </div>
      <div style={{ fontFamily: 'var(--mono)', fontWeight: 800, fontSize: 18 }}>{metric.value}{metric.label.includes('Cycle') ? '' : '%'}</div>
    </div>
  )
}

export default function DashboardView({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const { entities, properties } = useBankFilters(client)
  const [entity, setEntity] = useState('All Entities')
  const [property, setProperty] = useState('All Properties')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [showInvoiceProcessing, setShowInvoiceProcessing] = useState(false)
  const [downloading, setDownloading] = useState(false)
  const contentRef = useRef(null)

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/dashboard', {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setData(data)
      setError('')
    } catch (err) {
      setError('Could not load the dashboard.')
    }
  }, [client, entity, property])

  useEffect(() => { refresh() }, [refresh])

  async function handleDownloadPdf() {
    if (!contentRef.current) return
    setDownloading(true)
    try {
      await downloadSectionsAsPdf([{ el: contentRef.current, label: 'Dashboard' }], 'victory-dashboard.pdf')
    } finally {
      setDownloading(false)
    }
  }

  if (error) return <div className="upload-errors"><div className="upload-error">{error}</div></div>
  if (!data) return null

  const bank = data.bank_categorization
  const inv = data.invoice_processing
  const ap = data.ap_process_quality

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>Dashboard</h1>
          <div className="breadcrumb"><span className="live-dot" />Combined view · Victory Construction · {TODAY}</div>
        </div>
        <div className="topbar-actions">
          <button className="refresh-btn" onClick={handleDownloadPdf} disabled={downloading}>
            {downloading ? '⬇ Preparing…' : '⬇ Download PDF'}
          </button>
        </div>
      </div>

      <ScopeBar entities={entities} properties={properties} entity={entity} property={property} onEntityChange={setEntity} onPropertyChange={setProperty} />

      <div ref={contentRef}>
      <div className="card-head" style={{ marginBottom: 8 }}>
        <div><h2 style={{ fontSize: 13, margin: 0 }}>Company / Entity Overview</h2></div>
      </div>
      <div className="kpis">
        <Kpi label="Total Inflow" value={fmtCur(bank.total_inflow)} sub="categorized bank activity" ic="green" icon="↗" />
        <Kpi label="Total Outflow" value={fmtCur(bank.total_outflow)} sub="categorized bank activity" ic="red" icon="↘" />
        <Kpi label="Net Cash Position" value={fmtCur(bank.net_cash_position)} sub={`${bank.total_transactions} transactions`} ic="blue" icon="💰" />
        <Kpi label="Categorized %" value={`${bank.categorized_pct}%`} sub="rule-based, local only" ic="purple" icon="🎯" />
        <Kpi label="Needs Review" value={bank.needs_review_count} sub={`${bank.unrecognized_function_count} unrecognized function names`} ic="amber" icon="⚠️" />
      </div>

      <div
        className="card-head"
        style={{ marginBottom: 8, marginTop: 8, cursor: 'pointer', userSelect: 'none' }}
        onClick={() => setShowInvoiceProcessing((v) => !v)}
      >
        <div>
          <h2 style={{ fontSize: 13, margin: 0 }}>
            <span style={{ display: 'inline-block', transition: 'transform .15s', transform: showInvoiceProcessing ? 'rotate(90deg)' : 'rotate(0deg)', marginRight: 6, fontSize: 10, color: 'var(--ink-soft)' }}>▶</span>
            Invoice Processing
          </h2>
        </div>
      </div>
      {showInvoiceProcessing && (
        <div className="kpis">
          <Kpi label="Invoices Processed" value={inv.total_processed} sub="this session" ic="blue" icon="📄" />
          <Kpi label="Needs Review" value={inv.needs_review} sub="below confidence threshold" ic="amber" icon="⚠️" />
          <Kpi label="Confirmed" value={inv.confirmed} sub="ready for export" ic="green" icon="✅" />
          <Kpi label="Failed" value={inv.failed} sub="extraction errors" ic="red" icon="⛔" />
          <Kpi label="Confirmed Value" value={fmtCur(inv.total_confirmed_value)} sub={`across ${inv.confirmed} invoices`} ic="purple" icon="💵" />
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 18 }}>
        <div className="card">
          <h2>Categorized $ by QB Account</h2>
          <p className="cardsub">Top accounts by volume, current scope</p>
          <BarList items={[...bank.coa_breakdown].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount)).slice(0, 10)} />
        </div>
        <div className="card">
          <h2>Status</h2>
          <p className="cardsub">Matched / Recurring / Needs Review</p>
          <StatusDonut counts={bank.status_counts} />
        </div>
      </div>

      <div className="card">
        <h2>Net Cash Trend</h2>
        <p className="cardsub">Inflow vs. outflow by month, from actual categorized transactions</p>
        <CashTrendChart trend={bank.net_cash_trend} />
      </div>

      <div className="insights">
        {bank.insights.map((i, idx) => (
          <div className={`insight-card ${i.cls}`} key={idx}>
            <div className="ihead">{i.icon} {i.title}</div>
            <div className="ibody">{i.body}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="card-head">
          <div>
            <h2>AP Process Quality</h2>
            <p className="cardsub">Metrics marked ILLUSTRATIVE are placeholders awaiting PO/contract/receipt/payment-date data this app doesn't yet capture — never presented as real measurements.</p>
          </div>
        </div>
        <AccuracyRow metric={ap.invoice_accuracy_rate} />
        <AccuracyRow metric={ap.receipt_match_rate} />
        <AccuracyRow metric={ap.contract_verification_compliance} />
        <AccuracyRow metric={ap.on_time_payment_rate} />
        <AccuracyRow metric={ap.error_corrections_per_cycle} />
      </div>
      </div>
    </div>
  )
}
