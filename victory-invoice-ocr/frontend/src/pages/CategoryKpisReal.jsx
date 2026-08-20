import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import ScopeBar from '../components/ScopeBar.jsx'
import { useBankFilters } from '../hooks/useBankFilters'
import { makeClient } from '../api'
import { fmtCur } from '../format'
import { downloadSectionsAsPdf, sleep } from '../pdfExport'

const CATEGORY_KPI_TABS = [
  { key: 'spendMix', label: 'Spend Mix' },
  { key: 'breakup', label: 'Expense Breakup' },
  { key: 'functionMatrix', label: 'Spend Detail by Entity' },
  { key: 'functionMatrixExclCc', label: 'Spend Detail by Entity (Excl. CC & Bank Fees)' },
]

function Kpi({ label, value, sub, tone }) {
  return (
    <div className="kpi" style={{ '--kc': `var(--${tone || 'blue'})` }}>
      <div className="top"><span className="label">{label}</span></div>
      <div className="value" style={{ fontSize: 22 }}>{value}</div>
      <div className="sub">{sub}</div>
    </div>
  )
}

function MiniKpi({ label, value }) {
  return (
    <div style={{ minWidth: 150 }}>
      <div style={{ fontSize: 10.5, color: 'var(--ink-soft)', textTransform: 'uppercase', letterSpacing: '.04em', fontWeight: 700 }}>{label}</div>
      <div style={{ fontFamily: 'var(--mono)', fontWeight: 800, fontSize: 15, marginTop: 2 }}>{value}</div>
    </div>
  )
}

function RankedList({ rows }) {
  if (!rows.length) return <div className="empty-note">No activity in this scope.</div>
  const max = Math.max(...rows.map((r) => Math.abs(r.amount)), 1)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 10 }}>
      {rows.map((r) => (
        <div key={r.name}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 3 }}>
            <span style={{ opacity: r.is_other ? 0.7 : 1, fontStyle: r.is_other ? 'italic' : 'normal' }}>{r.name}</span>
            <span style={{ fontFamily: 'var(--mono)', fontWeight: 700 }}>{fmtCur(r.amount)}{r.pct !== null && r.pct !== undefined ? ` (${r.pct}%)` : ''}</span>
          </div>
          <div style={{ height: 7, background: 'var(--paper)', borderRadius: 6, overflow: 'hidden' }}>
            <div style={{ width: `${Math.max(2, Math.min(100, (Math.abs(r.amount) / max) * 100))}%`, height: '100%', background: r.is_other ? 'var(--ink-soft)' : 'var(--blue)' }} />
          </div>
        </div>
      ))}
    </div>
  )
}

function BreakdownSection({ title, subtitle, kpis, section }) {
  if (!section) return null
  return (
    <div className="card">
      <h2>{title}</h2>
      <p className="cardsub">{subtitle}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, padding: '10px 0 4px', borderBottom: '1px solid var(--line)', marginBottom: 4 }}>
        {kpis}
      </div>
      <div style={{ fontSize: 11, color: 'var(--ink-soft)', marginTop: 8 }}>
        Showing top {section.shown_count} of {section.distinct_count} distinct values
      </div>
      <RankedList rows={section.rows} />
    </div>
  )
}

function CategoryFunctionBreakdown({ client, entity, property }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [openCategories, setOpenCategories] = useState(new Set())

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/ceo/category-function-breakdown', {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setData(data)
      setError('')
      setOpenCategories(data.has_data && data.default_expanded_category ? new Set([data.default_expanded_category]) : new Set())
    } catch (err) {
      setError('Could not load the Category / Function Name breakdown.')
    }
  }, [client, entity, property])

  function toggleCategory(name) {
    setOpenCategories((prev) => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  useEffect(() => { refresh() }, [refresh])

  if (error) return <div className="upload-errors"><div className="upload-error">{error}</div></div>
  if (!data) return null
  if (!data.has_data) return <div className="empty-note" style={{ padding: 24 }}>{data.reason}</div>

  const k = data.kpis
  const largestAmt = data.categories.length ? Math.max(...data.categories.map((c) => c.amount)) : 1

  return (
    <div className="section-card">
      <div className="sec-title">Expense Breakup — By Category</div>
      <div className="sec-sub">Click a category to expand its underlying Function Names</div>

      <div className="kpi-row">
        <div className="kpi-cell"><div className="kl">Categories</div><div className="kv">{k.categories_with_activity}</div></div>
        <div className="kpi-cell"><div className="kl">Largest Category</div><div className="kv" style={{ fontSize: 12.5 }}>{k.largest_category ? `${k.largest_category.name} — ${fmtCur(k.largest_category.amount)}` : '—'}</div></div>
        <div className="kpi-cell"><div className="kl">Top-3 Concentration</div><div className="kv">{k.top3_concentration_pct !== null ? `${k.top3_concentration_pct}%` : '—'}</div></div>
        <div className="kpi-cell warn"><div className="kl">Needs Review (all categories)</div><div className="kv">{k.needs_review_count} ({fmtCur(k.needs_review_amount)})</div></div>
      </div>

      {data.categories.map((cat) => {
        const isOpen = openCategories.has(cat.category)
        const barWidth = Math.max(2, Math.round((Math.abs(cat.amount) / largestAmt) * 100))
        return (
          <div className="cat-group" key={cat.category}>
            <div
              className={`cat-header ${isOpen ? 'open' : ''}`}
              onClick={() => toggleCategory(cat.category)}
            >
              <div className="ch-left">
                <span className="chev">▶</span>
                <span className="cname">{cat.category}</span>
                <span className="ccount">({cat.function_name_count} function name{cat.function_name_count === 1 ? '' : 's'})</span>
              </div>
              <div>
                <span className="ctotal">{fmtCur(cat.amount)}</span>
                <span className="cpct">{cat.pct_of_total_outflow !== null ? `${cat.pct_of_total_outflow}%` : ''}</span>
              </div>
            </div>
            <div className="cat-bar-track"><div className="cat-bar-fill" style={{ width: `${barWidth}%` }} /></div>
            <div className={`func-body ${isOpen ? 'show' : ''}`}>
              {cat.function_names.map((fn) => (
                <div className={`func-row ${fn.flagged ? 'needs-review-row' : ''}`} key={fn.function_name}>
                  <div className="fl">{fn.flagged ? `⚠ ${fn.function_name}` : fn.function_name}</div>
                  <div className="func-track">
                    <div className="func-fill" style={{ width: `${Math.max(2, fn.pct_within_category || 0)}%`, background: fn.flagged ? 'var(--amber)' : undefined }} />
                  </div>
                  <div className="func-val">{fmtCur(fn.amount)}<span className="pct">({fn.pct_within_category !== null ? `${fn.pct_within_category}%` : '—'})</span></div>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ExpenseBreakup({ client, entity, property }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/ceo/expense-breakdown', {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setData(data)
      setError('')
    } catch (err) {
      setError('Could not load expense breakup.')
    }
  }, [client, entity, property])

  useEffect(() => { refresh() }, [refresh])

  if (error) return <div className="upload-errors"><div className="upload-error">{error}</div></div>
  if (!data) return null
  if (!data.has_data) return <div className="empty-note" style={{ padding: 24 }}>{data.reason}</div>

  const s = data.sections
  const nameAmt = (obj, fallback = '—') => (obj ? `${obj.name} — ${fmtCur(obj.amount)}` : fallback)
  const pctVal = (v) => (v !== null && v !== undefined ? `${v}%` : '—')

  return (
    <div>
      <CategoryFunctionBreakdown client={client} entity={entity} property={property} />

      <BreakdownSection
        title="By Entity"
        subtitle="Total outflow per entity, real entity names"
        section={s.by_entity}
        kpis={<>
          <MiniKpi label="Entity Count" value={s.by_entity.kpis.entity_count} />
          <MiniKpi label="Largest Entity" value={nameAmt(s.by_entity.kpis.largest_entity)} />
          <MiniKpi label="Entity Concentration" value={pctVal(s.by_entity.kpis.entity_concentration_pct)} />
          <MiniKpi label="Lowest Categorization Completeness" value={s.by_entity.kpis.lowest_categorization_completeness ? `${s.by_entity.kpis.lowest_categorization_completeness.name} (${s.by_entity.kpis.lowest_categorization_completeness.pct}%)` : '—'} />
        </>}
      />

      <BreakdownSection
        title="By Property / Project"
        subtitle="Total outflow per property"
        section={s.by_property}
        kpis={<>
          <MiniKpi label="Property Count" value={s.by_property.kpis.property_count} />
          <MiniKpi label="Largest Property" value={nameAmt(s.by_property.kpis.largest_property)} />
          <MiniKpi label="Property Concentration" value={pctVal(s.by_property.kpis.property_concentration_pct)} />
        </>}
      />

      <BreakdownSection
        title="By Party Name (Vendor/Counterparty)"
        subtitle={s.by_party_name.note}
        section={s.by_party_name}
        kpis={<>
          <MiniKpi label="Distinct Parties" value={s.by_party_name.kpis.distinct_party_count} />
          <MiniKpi label="Top Party Concentration" value={pctVal(s.by_party_name.kpis.top_party_concentration_pct)} />
          <MiniKpi label="Top-3 Party Concentration" value={pctVal(s.by_party_name.kpis.top3_party_concentration_pct)} />
        </>}
      />

      <BreakdownSection
        title="By QB Account"
        subtitle="One level more granular than Category — the specific account"
        section={s.by_qb_account}
        kpis={<>
          <MiniKpi label="Accounts with Activity" value={s.by_qb_account.kpis.distinct_qb_accounts_with_activity} />
          <MiniKpi label="Largest Account" value={nameAmt(s.by_qb_account.kpis.largest_qb_account)} />
          <MiniKpi label="Zero-Activity Accounts" value={`${s.by_qb_account.kpis.qb_accounts_with_zero_activity} of ${s.by_qb_account.kpis.total_qb_accounts_in_chart}`} />
        </>}
      />

      <BreakdownSection
        title="By Period (Month)"
        subtitle="Total outflow per month, chronological"
        section={s.by_period}
        kpis={<>
          <MiniKpi label="Periods with Data" value={s.by_period.kpis.total_periods_with_data} />
          <MiniKpi label="Highest-Spend Month" value={nameAmt(s.by_period.kpis.highest_spend_month)} />
          <MiniKpi label="Lowest-Spend Month" value={nameAmt(s.by_period.kpis.lowest_spend_month)} />
          <MiniKpi label="MoM Volatility" value={s.by_period.kpis.mom_volatility_pct !== null ? `${s.by_period.kpis.mom_volatility_pct}%` : (s.by_period.kpis.mom_volatility_note || '—')} />
        </>}
      />
    </div>
  )
}

function CategoryTag({ name }) {
  if (!name) return <span className="zero">—</span>
  return <span style={{ color: 'var(--ink)', fontWeight: 700 }}>{name}</span>
}

function FunctionEntityMatrix({ client, entity, property, endpoint = '/ceo/function-entity-matrix', note }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get(endpoint, {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setData(data)
      setError('')
    } catch (err) {
      setError('Could not load the Function × Entity matrix.')
    }
  }, [client, entity, property, endpoint])

  useEffect(() => { refresh() }, [refresh])

  if (error) return <div className="upload-errors"><div className="upload-error">{error}</div></div>
  if (!data) return null
  if (!data.has_data) return <div className="empty-note" style={{ padding: 24 }}>{data.reason}</div>

  return (
    <div className="card" style={{ overflowX: 'auto' }}>
      <p className="cardsub">
        Real outflow $ per Function Name, per entity — showing top {data.shown_function_names} of {data.distinct_function_names} distinct Function Names
        {note && <><br />{note}</>}
      </p>
      <table className="pivot matrix-table" style={{ marginTop: 10 }}>
        <thead>
          <tr>
            <th style={{ textAlign: 'left' }}>Category</th>
            <th style={{ textAlign: 'left' }}>Function Name</th>
            {data.columns.map((c) => <th key={c}>{c}</th>)}
            <th>Row Total</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r, idx) => (
            <tr key={r.function_name} className={idx % 2 === 1 ? 'zebra' : ''} style={r.is_other ? { fontStyle: 'italic', opacity: 0.7 } : undefined}>
              <td style={{ textAlign: 'left' }}><CategoryTag name={r.category} /></td>
              <td style={{ textAlign: 'left', fontFamily: 'var(--sans)', fontWeight: 600 }}>{r.function_name}</td>
              {data.columns.map((c) => (
                <td key={c}>{r.values[c] ? fmtCur(r.values[c]) : <span className="zero">·</span>}</td>
              ))}
              <td style={{ fontWeight: 800, color: 'var(--navy)' }}>{fmtCur(r.row_total)}</td>
            </tr>
          ))}
          <tr className="total-row">
            <td></td>
            <td style={{ textAlign: 'left' }}>Column Total</td>
            {data.columns.map((c) => <td key={c}>{fmtCur(data.col_totals[c])}</td>)}
            <td>{fmtCur(data.grand_total)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

export default function CategoryKpisReal({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const { entities, properties } = useBankFilters(client)
  const [entity, setEntity] = useState('All Entities')
  const [property, setProperty] = useState('All Properties')
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('spendMix')
  const [downloading, setDownloading] = useState(false)
  const contentRef = useRef(null)

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/ceo/category-kpis', {
        params: { entity: entity === 'All Entities' ? undefined : entity, property: property === 'All Properties' ? undefined : property },
      })
      setData(data)
      setError('')
    } catch (err) {
      setError('Could not load category KPIs.')
    }
  }, [client, entity, property])

  useEffect(() => { refresh() }, [refresh])

  async function handleDownloadAllTabsPdf() {
    setDownloading(true)
    const originalTab = tab
    try {
      const sections = []
      for (const t of CATEGORY_KPI_TABS) {
        setTab(t.key)
        await sleep(1100)
        if (contentRef.current) sections.push({ el: contentRef.current, label: t.label })
      }
      await downloadSectionsAsPdf(sections, 'victory-category-kpis.pdf')
    } finally {
      setTab(originalTab)
      setDownloading(false)
    }
  }

  return (
    <div>
      <div className="topbar">
        <div>
          <h1>Category KPIs</h1>
          <div className="breadcrumb"><span className="live-dot" />Derived metrics across every category group — real uploaded data</div>
        </div>
        <div className="topbar-actions">
          <button className="refresh-btn" onClick={handleDownloadAllTabsPdf} disabled={downloading}>
            {downloading ? '⬇ Preparing all tabs…' : '⬇ Download All Tabs PDF'}
          </button>
        </div>
      </div>

      <ScopeBar entities={entities} properties={properties} entity={entity} property={property} onEntityChange={setEntity} onPropertyChange={setProperty} />

      <div className="subnav">
        <button className={tab === 'spendMix' ? 'active' : ''} onClick={() => setTab('spendMix')}>📊 Spend Mix</button>
        <button className={tab === 'breakup' ? 'active' : ''} onClick={() => setTab('breakup')}>🧮 Expense Breakup</button>
        <button className={tab === 'functionMatrix' ? 'active' : ''} onClick={() => setTab('functionMatrix')}>🗂️ Spend Detail by Entity</button>
        <button className={tab === 'functionMatrixExclCc' ? 'active' : ''} onClick={() => setTab('functionMatrixExclCc')}>🗂️ Spend Detail by Entity (Excl. CC & Bank Fees)</button>
      </div>

      <div ref={contentRef}>
      {tab === 'breakup' && <ExpenseBreakup client={client} entity={entity} property={property} />}
      {tab === 'functionMatrix' && <FunctionEntityMatrix client={client} entity={entity} property={property} />}
      {tab === 'functionMatrixExclCc' && (
        <FunctionEntityMatrix
          client={client} entity={entity} property={property}
          endpoint="/ceo/function-entity-matrix-excl-cc-bank"
          note="Credit Card Payments and Bank Transfers / Fees are excluded from every row and total on this view."
        />
      )}

      {tab === 'spendMix' && (
      <>
      {error && <div className="upload-errors"><div className="upload-error">{error}</div></div>}

      {data && !data.has_data && (
        <div className="empty-note" style={{ padding: 24 }}>{data.reason}</div>
      )}

      {data && data.has_data && (
        <>
          <div className="kpis" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
            <Kpi label="Total Revenue (Categorized)" value={fmtCur(data.kpis.total_revenue)} sub="Revenue / Income group" tone="green" />
            <Kpi label="Total Outflow (Categorized)" value={fmtCur(data.kpis.total_outflow)} sub="all category groups combined" tone="blue" />
            <Kpi label="Construction Spend Ratio" value={data.kpis.construction_spend_ratio_pct !== null ? `${data.kpis.construction_spend_ratio_pct}%` : '—'} sub="of total business outflow" tone="purple" />
            <Kpi label="Payroll & Overhead Ratio" value={data.kpis.payroll_overhead_ratio_pct !== null ? `${data.kpis.payroll_overhead_ratio_pct}%` : '—'} sub="Payroll + Other/Unclassified, of business outflow" tone="amber" />
            <Kpi label="Debt Service Load" value={data.kpis.debt_service_load_pct !== null ? `${data.kpis.debt_service_load_pct}%` : '—'} sub="mortgage + credit card payments" tone="red" />
            <Kpi label="Related Party Loan Exposure" value={fmtCur(data.kpis.related_party_loan_exposure)} sub="received minus given, this scope" tone="purple" />
            <Kpi label="Insurance & Tax Load" value={data.kpis.insurance_tax_load_pct !== null ? `${data.kpis.insurance_tax_load_pct}%` : '—'} sub="of total business outflow" tone="blue" />
            <Kpi label="Personal Spend Leakage" value={data.kpis.personal_spend_leakage_pct !== null ? `${data.kpis.personal_spend_leakage_pct}%` : '—'} sub="of ALL outflow incl. flagged" tone="red" />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: 18 }}>
            <div className="card">
              <h2>Spend Mix — % of Total Outflow by Group</h2>
              <p className="cardsub">Where every dollar out actually goes, real categorized amounts</p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
                {data.spend_mix.map((s) => (
                  <div key={s.group}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 3 }}>
                      <span>{s.group}</span>
                      <span style={{ fontFamily: 'var(--mono)', fontWeight: 700 }}>{fmtCur(s.amount)} ({s.pct_of_total_outflow}%)</span>
                    </div>
                    <div style={{ height: 8, background: 'var(--paper)', borderRadius: 6, overflow: 'hidden' }}>
                      <div style={{ width: `${Math.min(100, s.pct_of_total_outflow || 0)}%`, height: '100%', background: 'var(--blue)' }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h2>Key Ratios</h2>
              <p className="cardsub">Derived from real category totals, this scope</p>
              <table className="pivot" style={{ marginTop: 10 }}>
                <thead><tr><th style={{ textAlign: 'left' }}>Ratio</th><th>Value</th></tr></thead>
                <tbody>
                  {data.key_ratios.map((r) => (
                    <tr key={r.ratio}>
                      <td style={{ textAlign: 'left', fontFamily: 'var(--sans)' }}>
                        {r.ratio}
                        <div style={{ fontSize: 10.5, color: 'var(--ink-soft)', fontWeight: 400 }}>{r.meaning}</div>
                      </td>
                      <td>{r.value === null ? '—' : r.is_pct ? `${r.value}%` : `${r.value}x`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <h2>Group Totals — Full Detail</h2>
            <p className="cardsub">Every category group with $, % of outflow, and % of revenue — real data, {data.transaction_count} transactions in scope</p>
            <table className="pivot" style={{ marginTop: 10 }}>
              <thead>
                <tr><th style={{ textAlign: 'left' }}>Category Group</th><th>Amount</th><th>% of Total Outflow</th><th>% of Revenue</th></tr>
              </thead>
              <tbody>
                {data.group_totals.map((g) => (
                  <tr key={g.group}>
                    <td style={{ textAlign: 'left', fontFamily: 'var(--sans)' }}>{g.group}</td>
                    <td>{fmtCur(g.amount)}</td>
                    <td>{g.pct_of_total_outflow !== null ? `${g.pct_of_total_outflow}%` : <span className="zero">—</span>}</td>
                    <td>{g.pct_of_revenue !== null ? `${g.pct_of_revenue}%` : <span className="zero">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      </>
      )}
      </div>
    </div>
  )
}
