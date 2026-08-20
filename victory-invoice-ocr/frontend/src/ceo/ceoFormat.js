export function fmtCur(n) {
  if (n === null || n === undefined) return '—'
  const neg = n < 0
  const v = Math.round(Math.abs(n)).toLocaleString('en-US')
  return (neg ? '-' : '') + '$' + v
}
export function pct(n) {
  return n.toFixed(1) + '%'
}
