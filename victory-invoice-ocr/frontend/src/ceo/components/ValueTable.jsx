export default function ValueTable({ headers, rows, totalRow }) {
  if (!rows.length) return <div className="cd-empty">No rows in this scope.</div>
  return (
    <div className="cd-scrollbox">
      <table>
        <thead>
          <tr>{headers.map((h) => <th key={h} style={{ textAlign: 'right' }}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri}>
              {r.map((c, ci) => {
                const isFirst = ci === 0
                const neg = typeof c === 'string' && c.trim().startsWith('-')
                return (
                  <td key={ci} className={isFirst ? '' : `num ${neg ? 'cd-neg' : ''}`} style={isFirst ? { textAlign: 'left', fontWeight: 600 } : undefined}>
                    {c}
                  </td>
                )
              })}
            </tr>
          ))}
          {totalRow && (
            <tr className="cd-total-row">
              {totalRow.map((c, ci) => <td key={ci} className={ci === 0 ? '' : 'num'} style={ci === 0 ? { textAlign: 'left' } : undefined}>{c}</td>)}
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
