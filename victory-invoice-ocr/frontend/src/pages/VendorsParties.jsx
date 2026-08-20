import { useCallback, useEffect, useMemo, useState } from 'react'
import ScopeBar from '../components/ScopeBar.jsx'
import { useBankFilters } from '../hooks/useBankFilters'
import { makeClient } from '../api'
import { fmtCur } from '../format'

export default function VendorsParties({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const { entities, properties } = useBankFilters(client)
  const [entity, setEntity] = useState('All Entities')
  const [property, setProperty] = useState('All Properties')
  const [vendors, setVendors] = useState([])
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/bank/vendors', {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setVendors(data)
      setError('')
    } catch (err) {
      setError('Could not load vendors & parties.')
    }
  }, [client, entity, property])

  useEffect(() => { refresh() }, [refresh])

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>Vendors &amp; Parties</h1>
          <div className="breadcrumb">Ranked by transaction volume and categorization completeness</div>
        </div>
      </div>

      <ScopeBar entities={entities} properties={properties} entity={entity} property={property} onEntityChange={setEntity} onPropertyChange={setProperty} />

      {error && <div className="upload-errors"><div className="upload-error">{error}</div></div>}

      <div className="card" style={{ padding: 0 }}>
        <div className="scrollbox">
          {vendors.length === 0 ? (
            <div className="empty-note" style={{ padding: 20 }}>No transactions matched in this scope.</div>
          ) : (
            <table className="review">
              <thead>
                <tr><th>Party</th><th># Transactions</th><th>Total $</th><th>Categorized</th></tr>
              </thead>
              <tbody>
                {vendors.map((v) => (
                  <tr key={v.party_name}>
                    <td>{v.party_name}</td>
                    <td>{v.count}</td>
                    <td>{fmtCur(v.total_amount)}</td>
                    <td>
                      <span className={`status-chip ${v.categorization_pct === 100 ? 'confirmed' : v.categorization_pct === 0 ? 'failed' : 'review'}`}>
                        {v.categorization_pct}%
                      </span>
                    </td>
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
