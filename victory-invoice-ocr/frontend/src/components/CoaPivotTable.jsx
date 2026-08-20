import { fmtCur } from '../format'

export default function CoaPivotTable({ pivot }) {
  if (!pivot || !pivot.sections) return null

  return (
    <table className="pivot">
      <thead>
        <tr><th>QB Account</th><th># Transactions</th><th>Amount</th></tr>
      </thead>
      <tbody>
        {pivot.sections.map((sec) => (
          <FragmentSection key={sec.section} sec={sec} />
        ))}
        <tr className="total-row">
          <td>Grand Total</td>
          <td></td>
          <td>{fmtCur(pivot.grand_total)}</td>
        </tr>
      </tbody>
    </table>
  )
}

function FragmentSection({ sec }) {
  const flagged = sec.section.includes('Flagged')
  return (
    <>
      <tr className="section-row"><td colSpan={3}>{sec.section}</td></tr>
      {sec.accounts.map((a) => (
        <tr key={a.code} className={flagged ? 'flagged' : ''}>
          <td>{a.code} {a.name}{flagged ? <span className="cat-flag">PERSONAL</span> : null}</td>
          <td>{a.count ? `${a.count} txns` : <span className="zero">—</span>}</td>
          <td>{a.count ? fmtCur(a.amount) : <span className="zero">$0</span>}</td>
        </tr>
      ))}
    </>
  )
}
