import { useState } from 'react'
import { fmtCur } from '../ceoFormat'

function Box({ group, defaultOpen }) {
  const [open, setOpen] = useState(!!defaultOpen)
  const flagged = group.tone === 'risk'
  return (
    <div className="cd-cat-box">
      <div className={`cd-cat-box-head ${open ? 'open' : ''}`} onClick={() => setOpen((o) => !o)}>
        <span><span className="cd-chev">▶</span>{group.label}</span>
        <span className="cd-box-total">{fmtCur(group.amount)}</span>
      </div>
      {open && (
        <div className="cd-cat-box-body">
          {group.lineItems.map((item) => (
            <div className={`cd-cat-item-row ${flagged ? 'flagged' : ''}`} key={item.label}>
              <span>{item.label}{flagged && <span className="cd-cat-flag">PERSONAL</span>}</span>
              <span className="ci-val">{fmtCur(item.amount)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function CategoryAccordion({ groups, showTotal = true }) {
  const total = groups.reduce((a, g) => a + g.amount, 0)
  if (!groups.length) return <div className="cd-empty">No category data in this scope.</div>

  return (
    <div className="cd-cat-boxes">
      {groups.map((g) => <Box group={g} key={g.key} />)}
      {showTotal && (
        <div className="cd-cat-total-box">
          <span>Total</span>
          <span className="cd-box-total">{fmtCur(total)}</span>
        </div>
      )}
    </div>
  )
}
