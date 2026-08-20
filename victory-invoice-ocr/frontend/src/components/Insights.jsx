import { fmtCur } from '../format'

export default function Insights({ invoices }) {
  const review = invoices.filter((i) => i.status === 'review')
  const lowConf = invoices.filter((i) => i.confidence_level === 'low')
  const failed = invoices.filter((i) => i.status === 'failed')
  const reviewValue = review.reduce((a, i) => a + (Number(i.total_amount) || 0), 0)

  if (!invoices.length) return null

  const insights = [
    {
      cls: 'warn', icon: '⚠️', title: `${review.length} invoice${review.length === 1 ? '' : 's'} need review`,
      body: `Totaling ${fmtCur(reviewValue)} — confidence below threshold on one or more fields, most often amount or vendor name on lower-quality scans.`,
      items: ['Open the Review Queue to confirm or correct flagged fields', 'Low-confidence extractions are highlighted red-tinted in the queue'],
    },
    {
      cls: 'good', icon: '🔒', title: 'Bank & Tax ID are never extracted',
      body: 'These fields are excluded at the parsing step, not just hidden — even if AWS Textract detects an EIN or account number on the document, it is discarded before this data ever reaches the dashboard or the exported Excel file.',
      items: ['Processed entirely via AWS Textract — no invoice content is ever sent to Anthropic/Claude or any other AI API', 'Project and Payment Terms are tagged manually in Review since Textract doesn’t reliably extract them'],
    },
  ]

  if (lowConf.length) {
    insights.push({
      cls: '', icon: '🎯', title: `${lowConf.length} low-confidence extraction${lowConf.length === 1 ? '' : 's'}`,
      body: 'These invoices had overall extraction confidence below 65% — usually due to scan quality or handwritten annotations.',
      items: ['Verify amount and vendor name manually before confirming', 'Consider re-scanning at higher resolution for future uploads'],
    })
  }

  if (failed.length) {
    insights.push({
      cls: 'risk', icon: '⛔', title: `${failed.length} extraction${failed.length === 1 ? '' : 's'} failed`,
      body: 'These files could not be processed automatically — the document may be unreadable, corrupted, or too low quality.',
      items: ['Re-upload a clearer scan or a different file format', 'Check the Processing Queue above for the specific error'],
    })
  }

  return (
    <div className="insights">
      {insights.map((i, idx) => (
        <div className={`insight-card ${i.cls}`} key={idx}>
          <div className="ihead">{i.icon} {i.title}</div>
          <div className="ibody">
            {i.body}
            <ul>{i.items.map((x, j) => <li key={j}>{x}</li>)}</ul>
          </div>
        </div>
      ))}
    </div>
  )
}
