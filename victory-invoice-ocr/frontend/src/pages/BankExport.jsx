import { useCallback, useEffect, useMemo, useState } from 'react'
import ScopeBar from '../components/ScopeBar.jsx'
import { useBankFilters } from '../hooks/useBankFilters'
import { makeClient } from '../api'
import { fmtCur } from '../format'

const STATUS_LABEL = { matched: 'Matched', recurring: 'Recurring', needs_review: 'Needs Review' }

export default function BankExport({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const { entities, properties } = useBankFilters(client)
  const [entity, setEntity] = useState('All Entities')
  const [property, setProperty] = useState('All Properties')
  const [transactions, setTransactions] = useState([])
  const [downloading, setDownloading] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/bank/transactions', {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setTransactions(data)
      setError('')
    } catch (err) {
      setError('Could not load transactions.')
    }
  }, [client, entity, property])

  useEffect(() => { refresh() }, [refresh])

  async function handleDownload() {
    setDownloading(true)
    setError('')
    try {
      const res = await client.get('/bank/export', {
        responseType: 'blob',
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = 'victory-bank-transactions-export.xlsx'
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setError('Export failed — no transactions match the current scope.')
    } finally {
      setDownloading(false)
    }
  }

  const totalAmount = transactions.reduce((a, t) => a + (t.amount || 0), 0)

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>Export — Bank Categorization</h1>
          <div className="breadcrumb">Bank Account No. is included exactly as uploaded — already pre-shortened, never combined with other identifying data</div>
        </div>
      </div>

      <ScopeBar entities={entities} properties={properties} entity={entity} property={property} onEntityChange={setEntity} onPropertyChange={setProperty} />

      {error && <div className="upload-errors"><div className="upload-error">{error}</div></div>}

      <div className="export-bar">
        <div className="el">Ready to export: <b>{transactions.length}</b> transactions in scope · <b>{fmtCur(totalAmount)}</b> net value</div>
        <button className="export-btn" onClick={handleDownload} disabled={!transactions.length || downloading}>
          {downloading ? '⬇ Preparing…' : '⬇ Download Excel'}
        </button>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Export Preview</h2>
        <p className="cardsub">Columns: Date, Bank Account No., Entity, Property, Function Name, Party Name, Description, Amount, Category, QB Account, Status</p>
        <div className="scrollbox">
          {transactions.length === 0 ? (
            <div className="empty-note">No transactions in this scope.</div>
          ) : (
            <table className="review txn-table">
              <thead>
                <tr>
                  <th>Date</th><th>Bank Acct</th><th>Entity</th><th>Property</th><th>Function Name</th>
                  <th>Party Name</th><th>Description</th><th>Amount</th><th>Category</th><th>QB Account</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((t) => (
                  <tr key={t.id}>
                    <td>{t.date || '—'}</td>
                    <td>{t.bank_account_no || '—'}</td>
                    <td>{t.entity_name || '—'}</td>
                    <td>{t.property_name || '—'}</td>
                    <td>{t.function_name || '—'}</td>
                    <td>{t.party_name || '—'}</td>
                    <td>{t.description || '—'}</td>
                    <td>{fmtCur(t.amount)}</td>
                    <td>{t.category ? <span className="category-tag">{t.category}</span> : <span className="zero">—</span>}</td>
                    <td>{t.qb_account || '—'}</td>
                    <td><span className={`status-chip ${t.status === 'needs_review' ? 'review' : 'confirmed'}`}>{STATUS_LABEL[t.status] || t.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
