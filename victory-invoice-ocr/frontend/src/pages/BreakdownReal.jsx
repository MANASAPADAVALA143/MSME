import { useCallback, useEffect, useMemo, useState } from 'react'
import ScopeBar from '../components/ScopeBar.jsx'
import { useBankFilters } from '../hooks/useBankFilters'
import { makeClient } from '../api'
import { fmtCur } from '../format'

function Matrix({ title, matrix }) {
  if (!matrix || !matrix.columns.length) return (
    <div className="card"><h2>{title}</h2><div className="empty-note">No data for this scope.</div></div>
  )
  return (
    <div className="card" style={{ overflowX: 'auto' }}>
      <h2>{title}</h2>
      <table className="pivot" style={{ marginTop: 10 }}>
        <thead>
          <tr>
            <th style={{ textAlign: 'left' }}>Category</th>
            {matrix.columns.map((c) => <th key={c}>{c}</th>)}
            <th>Row Total</th>
          </tr>
        </thead>
        <tbody>
          {matrix.rows.map((r) => (
            <tr key={r.section}>
              <td style={{ textAlign: 'left', fontFamily: 'var(--sans)' }}>{r.section}</td>
              {matrix.columns.map((c) => <td key={c}>{fmtCur(r.values[c])}</td>)}
              <td style={{ fontWeight: 700 }}>{fmtCur(r.row_total)}</td>
            </tr>
          ))}
          <tr className="total-row">
            <td style={{ textAlign: 'left' }}>Column Total</td>
            {matrix.columns.map((c) => <td key={c}>{fmtCur(matrix.col_totals[c])}</td>)}
            <td>{fmtCur(matrix.grand_total)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

export default function BreakdownReal({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const { entities, properties } = useBankFilters(client)
  const [entity, setEntity] = useState('All Entities')
  const [property, setProperty] = useState('All Properties')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/ceo/breakdown', {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setData(data)
      setError('')
    } catch (err) {
      setError('Could not load breakdown.')
    }
  }, [client, entity, property])

  useEffect(() => { refresh() }, [refresh])

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>Breakdown</h1>
          <div className="breadcrumb"><span className="live-dot" />Category × Entity and Category × Project matrices — real uploaded data, all periods</div>
        </div>
      </div>

      <ScopeBar entities={entities} properties={properties} entity={entity} property={property} onEntityChange={setEntity} onPropertyChange={setProperty} />

      {error && <div className="upload-errors"><div className="upload-error">{error}</div></div>}

      {data && !data.has_data && (
        <div className="empty-note" style={{ padding: 24 }}>{data.reason}</div>
      )}

      {data && data.has_data && (
        <>
          <Matrix title="Category × Entity" matrix={data.matrix_entity} />
          <Matrix title="Category × Project" matrix={data.matrix_property} />
        </>
      )}
    </div>
  )
}
