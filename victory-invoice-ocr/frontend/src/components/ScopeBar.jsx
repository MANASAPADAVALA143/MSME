export default function ScopeBar({ entities, properties, entity, property, onEntityChange, onPropertyChange }) {
  const badge = `Viewing: ${entity || 'All Entities'} × ${property || 'All Properties'}`
  return (
    <div className="scope-bar">
      <span className="sl">Entity</span>
      <select value={entity} onChange={(e) => onEntityChange(e.target.value)}>
        <option>All Entities</option>
        {entities.map((e) => <option key={e}>{e}</option>)}
      </select>
      <span className="sl">Property</span>
      <select value={property} onChange={(e) => onPropertyChange(e.target.value)}>
        <option>All Properties</option>
        {properties.map((p) => <option key={p}>{p}</option>)}
      </select>
      <span className="scope-badge">{badge}</span>
    </div>
  )
}
