import { useState } from 'react'
import './ceoTheme.css'
import { ENTITIES, PROPERTIES, PERIODS } from './ceoData'
import CeoOverview from './sections/CeoOverview.jsx'
import ConstructionOverview from './sections/ConstructionOverview.jsx'
import RentalOverview from './sections/RentalOverview.jsx'
import Breakdowns from './sections/Breakdowns.jsx'
import CategoryKpis from './sections/CategoryKpis.jsx'
import CombinedOverview from './sections/CombinedOverview.jsx'
import ApDashboard from './sections/ApDashboard.jsx'
import ArDashboard from './sections/ArDashboard.jsx'
import BankCategorization from './sections/BankCategorization.jsx'
import PersonalExpenseFlag from './sections/PersonalExpenseFlag.jsx'

const SECTIONS = [
  ['ceo', 'CEO Overview', CeoOverview],
  ['construction', 'Construction Overview', ConstructionOverview],
  ['rental', 'Rental Overview', RentalOverview],
  ['breakdowns', 'Breakdowns', Breakdowns],
  ['category', 'Category KPIs', CategoryKpis],
  ['combined', 'Combined Overview', CombinedOverview],
  ['ap', 'AP Dashboard', ApDashboard],
  ['ar', 'AR Dashboard', ArDashboard],
  ['bank', 'Bank Categorization', BankCategorization],
  ['personal', 'Personal Expense Flag', PersonalExpenseFlag],
]

export default function CeoDashboard() {
  const [tab, setTab] = useState('ceo')
  const [entity, setEntity] = useState('All Entities')
  const [property, setProperty] = useState('All Properties')
  const [period, setPeriod] = useState(PERIODS[0])
  const [theme, setTheme] = useState('light')

  const Active = SECTIONS.find(([key]) => key === tab)?.[2] || CeoOverview
  const activeLabel = SECTIONS.find(([key]) => key === tab)?.[1] || ''

  return (
    <div className="ceo-dash" data-theme={theme}>
      <div className="cd-topbar">
        <div>
          <h2>{activeLabel}</h2>
          <div className="cd-subtle">Executive finance view — demo dataset, generic entity/property/vendor naming</div>
        </div>
        <div className="cd-toolbar">
          <select className="cd-select" value={entity} onChange={(e) => setEntity(e.target.value)}>
            <option>All Entities</option>
            {ENTITIES.map((e) => <option key={e}>{e}</option>)}
          </select>
          <select className="cd-select" value={property} onChange={(e) => setProperty(e.target.value)}>
            <option>All Properties</option>
            {PROPERTIES.map((p) => <option key={p}>{p}</option>)}
          </select>
          <select className="cd-select" value={period} onChange={(e) => setPeriod(e.target.value)}>
            {PERIODS.map((p) => <option key={p}>{p}</option>)}
          </select>
          <span className="cd-scope-badge">Viewing: {entity} × {property}</span>
          <button className="cd-theme-toggle" onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}>◐</button>
        </div>
      </div>

      <div className="cd-subnav">
        {SECTIONS.map(([key, label]) => (
          <button key={key} className={tab === key ? 'active' : ''} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>

      <Active entity={entity} property={property} period={period} />
    </div>
  )
}
