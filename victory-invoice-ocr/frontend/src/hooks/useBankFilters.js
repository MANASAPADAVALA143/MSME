import { useCallback, useEffect, useState } from 'react'

export function useBankFilters(client) {
  const [entities, setEntities] = useState([])
  const [properties, setProperties] = useState([])

  const refresh = useCallback(async () => {
    try {
      const [e, p] = await Promise.all([client.get('/bank/entities'), client.get('/bank/properties')])
      setEntities(e.data)
      setProperties(p.data)
    } catch (err) {
      // filters are non-critical — leave lists empty on failure
    }
  }, [client])

  useEffect(() => { refresh() }, [refresh])

  return { entities, properties, refresh }
}
