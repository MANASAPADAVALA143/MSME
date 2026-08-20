import { useCallback, useEffect, useMemo, useState } from 'react'
import ScopeBar from '../components/ScopeBar.jsx'
import CoaPivotTable from '../components/CoaPivotTable.jsx'
import { useBankFilters } from '../hooks/useBankFilters'
import { makeClient } from '../api'

export default function ChartOfAccounts({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const { entities, properties } = useBankFilters(client)
  const [entity, setEntity] = useState('All Entities')
  const [property, setProperty] = useState('All Properties')
  const [pivot, setPivot] = useState(null)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/bank/coa/pivot', {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setPivot(data)
      setError('')
    } catch (err) {
      setError('Could not load Chart of Accounts.')
    }
  }, [client, entity, property])

  useEffect(() => { refresh() }, [refresh])

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>Chart of Accounts</h1>
          <div className="breadcrumb">Live categorized $ and transaction count per account</div>
        </div>
      </div>

      <ScopeBar entities={entities} properties={properties} entity={entity} property={property} onEntityChange={setEntity} onPropertyChange={setProperty} />

      {error && <div className="upload-errors"><div className="upload-error">{error}</div></div>}

      <div className="card">
        <h2>Categorized $ by QB Account</h2>
        <p className="cardsub">Every account in the template, including zero-activity ones, scoped to the selection above</p>
        <div className="scrollbox">
          <CoaPivotTable pivot={pivot} />
        </div>
      </div>
    </div>
  )
}
