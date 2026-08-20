import { fmtCur } from '../format'

const STATUS_DOT = { matched: 'high', recurring: 'medium', needs_review: 'low' }
const STATUS_LABEL = { matched: 'Matched', recurring: 'Recurring', needs_review: 'Needs Review' }

export default function BankTransactionsTable({ transactions, accounts, onAccountChange }) {
  if (!transactions.length) {
    return <div className="empty-note">No transactions match the current filters.</div>
  }

  return (
    <table className="review txn-table">
      <thead>
        <tr>
          <th>Date</th><th>Bank Acct</th><th>Entity</th><th>Property</th>
          <th>Function Name</th><th>Party Name</th><th>Description</th><th>Amount</th><th>Category</th><th>QB Account</th><th>Status</th>
        </tr>
      </thead>
      <tbody>
        {transactions.map((t) => (
          <tr key={t.id} className={t.status === 'needs_review' ? 'needs-review' : ''}>
            <td>{t.date || '—'}</td>
            <td>
              {t.bank_account_no || '—'}
              {t.bank_account_flagged && <span className="cat-flag" title="Looks unshortened">⚠</span>}
            </td>
            <td>{t.entity_name || '—'}</td>
            <td>{t.property_name || '—'}</td>
            <td>{t.function_name || '—'}</td>
            <td>{t.party_name || '—'}</td>
            <td style={{ maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.description || '—'}</td>
            <td>{fmtCur(t.amount)}</td>
            <td>{t.category ? <span className="category-tag">{t.category}</span> : <span className="zero">—</span>}</td>
            <td>
              <select
                className={`qb-select ${t.status === 'needs_review' ? 'needs-review' : ''}`}
                value={t.qb_account || ''}
                onChange={(e) => onAccountChange(t.id, e.target.value)}
              >
                <option value="" disabled>Select account…</option>
                {accounts.map((a) => <option key={a}>{a}</option>)}
              </select>
              {t.is_personal && <span className="cat-flag">PERSONAL</span>}
            </td>
            <td><span className={`conf-dot ${STATUS_DOT[t.status] || 'low'}`} />{STATUS_LABEL[t.status] || t.status}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
