import { useCallback, useEffect, useMemo, useState } from 'react'
import ScopeBar from '../components/ScopeBar.jsx'
import { useBankFilters } from '../hooks/useBankFilters'
import { makeClient } from '../api'
import { fmtCur } from '../format'

export default function PersonalExpenseFlag({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const { entities, properties } = useBankFilters(client)
  const [entity, setEntity] = useState('All Entities')
  const [property, setProperty] = useState('All Properties')
  const [summary, setSummary] = useState(null)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/bank/personal-expenses', {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setSummary(data)
      setError('')
    } catch (err) {
      setError('Could not load personal expense flag data.')
    }
  }, [client, entity, property])

  useEffect(() => { refresh() }, [refresh])

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>Personal Expense Flag</h1>
          <div className="breadcrumb">Transactions mapped to Owner Draw / Distribution — Personal</div>
        </div>
      </div>

      <ScopeBar entities={entities} properties={properties} entity={entity} property={property} onEntityChange={setEntity} onPropertyChange={setProperty} />

      {error && <div className="upload-errors"><div className="upload-error">{error}</div></div>}

      {summary && (
        <div className="flag-banner">
          <div className="fi">🚩</div>
          <div>
            <div className="ft">{summary.total_count} transaction{summary.total_count === 1 ? '' : 's'}, {fmtCur(Math.abs(summary.total_amount))} total</div>
            <div className="fd">These are excluded from business expense totals and categorized as personal draws instead — reclassify individually in Bank Categorization if any were miscategorized.</div>
          </div>
        </div>
      )}

      <div className="card">
        <h2>By Category</h2>
        <div className="scrollbox">
          {!summary || summary.by_account.length === 0 ? (
            <div className="empty-note">No personal expenses flagged in this scope.</div>
          ) : (
            <table className="pivot">
              <thead>
                <tr><th>Category</th><th>QB Account</th><th># Transactions</th><th>Amount</th></tr>
              </thead>
              <tbody>
                {summary.by_account.map((a) => (
                  <tr className="flagged" key={a.account}>
                    <td>{a.category ? <span className="category-tag">{a.category}</span> : <span className="zero">—</span>}</td>
                    <td>{a.account}<span className="cat-flag">PERSONAL</span></td>
                    <td>{a.count} txns</td>
                    <td>{fmtCur(a.amount)}</td>
                  </tr>
                ))}
                <tr className="total-row">
                  <td></td>
                  <td>Total Flagged</td>
                  <td>{summary.total_count} txns</td>
                  <td>{fmtCur(summary.total_amount)}</td>
                </tr>
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
