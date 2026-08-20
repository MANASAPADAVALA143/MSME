import { useCallback, useEffect, useMemo, useState } from 'react'
import BankUploadZone from '../components/BankUploadZone.jsx'
import BankTransactionsTable from '../components/BankTransactionsTable.jsx'
import { useBankFilters } from '../hooks/useBankFilters'
import { makeClient } from '../api'

const TODAY = new Date().toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })

export default function BankCategorization({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const { entities, properties, refresh: refreshFilters } = useBankFilters(client)
  const [accounts, setAccounts] = useState([])
  const [transactions, setTransactions] = useState([])
  const [uploading, setUploading] = useState(false)
  const [serverError, setServerError] = useState('')
  const [warnings, setWarnings] = useState([])
  const [entity, setEntity] = useState('All Entities')
  const [property, setProperty] = useState('All Properties')
  const [status, setStatus] = useState('All')
  const [q, setQ] = useState('')

  const refreshTransactions = useCallback(async () => {
    try {
      const { data } = await client.get('/bank/transactions', {
        params: {
          entity: entity === 'All Entities' ? undefined : entity,
          property: property === 'All Properties' ? undefined : property,
          status: status === 'All' ? undefined : status,
          q: q || undefined,
        },
      })
      setTransactions(data)
      setServerError('')
    } catch (err) {
      setServerError('Could not load transactions.')
    }
  }, [client, entity, property, status, q])

  useEffect(() => { refreshTransactions() }, [refreshTransactions])

  useEffect(() => {
    client.get('/bank/accounts').then(({ data }) => setAccounts(data)).catch(() => {})
  }, [client])

  async function handleFile(file) {
    setUploading(true)
    setServerError('')
    setWarnings([])
    const form = new FormData()
    form.append('file', file)
    try {
      const { data } = await client.post('/bank/upload', form, { headers: { 'Content-Type': 'multipart/form-data' } })
      setWarnings(data.warnings || [])
      await Promise.all([refreshTransactions(), refreshFilters()])
    } catch (err) {
      if (err?.response?.status === 429) {
        setServerError('Upload rate limit reached (20/hour). Try again later.')
      } else {
        setServerError(err?.response?.data?.detail || 'Upload failed.')
      }
    } finally {
      setUploading(false)
    }
  }

  async function handleAccountChange(id, qbAccount) {
    try {
      const { data } = await client.patch(`/bank/transactions/${id}`, { qb_account: qbAccount })
      setTransactions((prev) => prev.map((t) => (t.id === id ? data : t)))
    } catch (err) {
      setServerError('Could not update category.')
    }
  }

  const needsReviewCount = transactions.filter((t) => t.status === 'needs_review').length

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>Bank Categorization</h1>
          <div className="breadcrumb"><span className="live-dot" />Rule-based, local only · Victory Construction · {TODAY}</div>
        </div>
      </div>

      {serverError && <div className="upload-errors"><div className="upload-error">{serverError}</div></div>}

      <BankUploadZone onFile={handleFile} uploading={uploading} />

      {warnings.length > 0 && (
        <div className="warning-list">
          {warnings.map((w, i) => (
            <div className="warning-item" key={i}>
              ⚠ Row {w.row}: Bank Account No. "{w.bank_account_no}" — {w.reason}
            </div>
          ))}
        </div>
      )}

      <div className="card">
        <div className="card-head">
          <div>
            <h2>Transactions</h2>
            <p className="cardsub">{transactions.length} shown · {needsReviewCount} need review</p>
          </div>
          <div className="filters">
            <select value={entity} onChange={(e) => setEntity(e.target.value)}>
              <option>All Entities</option>
              {entities.map((e) => <option key={e}>{e}</option>)}
            </select>
            <select value={property} onChange={(e) => setProperty(e.target.value)}>
              <option>All Properties</option>
              {properties.map((p) => <option key={p}>{p}</option>)}
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="All">All Status</option>
              <option value="matched">Matched</option>
              <option value="recurring">Recurring</option>
              <option value="needs_review">Needs Review</option>
            </select>
            <input type="text" placeholder="Search party, description, account…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        <div className="scrollbox">
          <BankTransactionsTable transactions={transactions} accounts={accounts} onAccountChange={handleAccountChange} />
        </div>
      </div>
    </div>
  )
}
