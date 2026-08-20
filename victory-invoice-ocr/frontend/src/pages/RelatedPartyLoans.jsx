import { useCallback, useEffect, useMemo, useState } from 'react'
import ScopeBar from '../components/ScopeBar.jsx'
import { useBankFilters } from '../hooks/useBankFilters'
import { makeClient } from '../api'
import { fmtCur } from '../format'

export default function RelatedPartyLoans({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const { entities, properties } = useBankFilters(client)
  const [entity, setEntity] = useState('All Entities')
  const [property, setProperty] = useState('All Properties')
  const [loans, setLoans] = useState([])
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/bank/related-party-loans', {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setLoans(data)
      setError('')
    } catch (err) {
      setError('Could not load related party loans.')
    }
  }, [client, entity, property])

  useEffect(() => { refresh() }, [refresh])

  const netOwedByVictory = loans.reduce((a, l) => a + l.net, 0)

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>Related Party Loans</h1>
          <div className="breadcrumb">Net position per counterparty — loans received minus loans given/repaid</div>
        </div>
      </div>

      <ScopeBar entities={entities} properties={properties} entity={entity} property={property} onEntityChange={setEntity} onPropertyChange={setProperty} />

      {error && <div className="upload-errors"><div className="upload-error">{error}</div></div>}

      <div className="card">
        <h2>Net exposure: {fmtCur(netOwedByVictory)} {netOwedByVictory >= 0 ? 'owed by Victory' : 'owed to Victory'}</h2>
        <p className="cardsub">Across {loans.length} counterpart{loans.length === 1 ? 'y' : 'ies'} — counterparty accounts are an example starter set, tune in categorization rules as real related parties are identified</p>
        <div className="scrollbox">
          {loans.length === 0 ? (
            <div className="empty-note">No related-party loan activity matched in this scope.</div>
          ) : (
            <table className="loans">
              <thead>
                <tr><th>Counterparty</th><th className="num">Loans Received</th><th className="num">Loans Given/Repaid</th><th className="num">Net Position</th></tr>
              </thead>
              <tbody>
                {loans.map((l) => (
                  <tr key={l.party}>
                    <td>{l.party}</td>
                    <td className="num">{fmtCur(l.received)}</td>
                    <td className="num">{fmtCur(l.given)}</td>
                    <td className={`num ${l.net >= 0 ? 'net-neg' : 'net-pos'}`}>
                      {l.net >= 0 ? 'Owed: ' : 'Owed to Victory: '}{fmtCur(Math.abs(l.net))}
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
