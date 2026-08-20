export function fmtCur(n) {
  if (n === null || n === undefined || n === '') return '—'
  const num = Number(n)
  if (Number.isNaN(num)) return String(n)
  return '$' + Math.round(num).toLocaleString('en-US')
}

export function confLabel(level) {
  if (level === 'high') return 'High'
  if (level === 'medium') return 'Medium'
  if (level === 'low') return 'Low'
  return '—'
}
