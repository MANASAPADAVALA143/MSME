import { fmtCur, confLabel } from '../format'

export default function ConfirmedTable({ invoices }) {
  const rows = invoices.filter((i) => i.status === 'confirmed')
  if (!rows.length) return <div className="empty-note">No confirmed invoices yet.</div>

  return (
    <table className="review">
      <thead>
        <tr>
          <th>Confidence</th><th>Invoice #</th><th>Vendor</th><th>Date</th><th>Due Date</th>
          <th>Project</th><th>PO #</th><th>Amount</th><th>Terms</th><th>Status</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((inv) => (
          <tr key={inv.id}>
            <td>
              {inv.source === 'excel' ? (
                <span className="cnt">📋 Manual Entry</span>
              ) : (
                <>
                  <span className={`conf-dot ${inv.confidence_level || ''}`} />
                  {confLabel(inv.confidence_level)}{inv.confidence != null ? ` (${Math.round(inv.confidence * 100)}%)` : ''}
                </>
              )}
            </td>
            <td>{inv.invoice_number || '—'}</td>
            <td>{inv.vendor_name || '—'}</td>
            <td>{inv.invoice_date || '—'}</td>
            <td>{inv.due_date || '—'}</td>
            <td>{inv.project_name || '—'}</td>
            <td>{inv.po_number || '—'}</td>
            <td>{fmtCur(inv.total_amount)}</td>
            <td>{inv.payment_terms || '—'}</td>
            <td><span className="status-chip confirmed">Confirmed</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
