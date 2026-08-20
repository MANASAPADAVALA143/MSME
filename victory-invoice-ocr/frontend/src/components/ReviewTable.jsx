import { useState } from 'react'
import { fmtCur, confLabel } from '../format'

function EditableRow({ inv, onSave, onConfirm, confirming }) {
  const [draft, setDraft] = useState({
    invoice_number: inv.invoice_number || '',
    vendor_name: inv.vendor_name || '',
    project_name: inv.project_name || '',
    po_number: inv.po_number || '',
    total_amount: inv.total_amount ?? '',
    payment_terms: inv.payment_terms || '',
  })
  const [dirty, setDirty] = useState(false)

  function field(name, value) {
    setDraft((d) => ({ ...d, [name]: value }))
    setDirty(true)
  }

  function blurSave() {
    if (!dirty) return
    onSave(inv.id, {
      invoice_number: draft.invoice_number,
      vendor_name: draft.vendor_name,
      project_name: draft.project_name,
      po_number: draft.po_number,
      total_amount: draft.total_amount === '' ? null : Number(draft.total_amount),
      payment_terms: draft.payment_terms,
    })
    setDirty(false)
  }

  return (
    <tr className={inv.confidence_level === 'low' ? 'needs-review' : ''}>
      <td>
        {inv.source === 'excel' ? (
          <span className="cnt" title="Imported from Excel — no OCR confidence to score">📋 Manual Entry</span>
        ) : (
          <>
            <span className={`conf-dot ${inv.confidence_level || ''}`} />
            {confLabel(inv.confidence_level)}{inv.confidence != null ? ` (${Math.round(inv.confidence * 100)}%)` : ''}
          </>
        )}
      </td>
      <td><input className="field-input sans" value={draft.invoice_number} onChange={(e) => field('invoice_number', e.target.value)} onBlur={blurSave} /></td>
      <td><input className="field-input sans" value={draft.vendor_name} onChange={(e) => field('vendor_name', e.target.value)} onBlur={blurSave} /></td>
      <td>{inv.invoice_date || '—'}</td>
      <td>{inv.due_date || '—'}</td>
      <td><input className="field-input sans" value={draft.project_name} onChange={(e) => field('project_name', e.target.value)} onBlur={blurSave} /></td>
      <td><input className="field-input sans" value={draft.po_number} onChange={(e) => field('po_number', e.target.value)} onBlur={blurSave} /></td>
      <td><input className="field-input" value={draft.total_amount} onChange={(e) => field('total_amount', e.target.value)} onBlur={blurSave} /></td>
      <td><input className="field-input sans" value={draft.payment_terms} onChange={(e) => field('payment_terms', e.target.value)} onBlur={blurSave} /></td>
      <td>
        <button className="row-btn confirm" disabled={confirming} onClick={() => onConfirm(inv.id)}>
          {confirming ? 'Confirming…' : 'Confirm'}
        </button>
      </td>
    </tr>
  )
}

export default function ReviewTable({ invoices, filter, onSave, onConfirm, confirmingId }) {
  let rows = invoices.filter((i) => i.status === 'review')
  if (filter === 'Needs Review') rows = rows.filter((i) => i.confidence_level === 'low')
  if (filter === 'High Confidence') rows = rows.filter((i) => i.confidence_level === 'high')

  const failedRows = invoices.filter((i) => i.status === 'failed')

  if (!rows.length && !failedRows.length) {
    return <div className="empty-note">Nothing in the review queue{filter !== 'All Confidence' ? ' for this filter' : ''}.</div>
  }

  return (
    <table className="review">
      <thead>
        <tr>
          <th>Confidence</th><th>Invoice #</th><th>Vendor</th><th>Date</th><th>Due Date</th>
          <th>Project</th><th>PO #</th><th>Amount</th><th>Terms</th><th>Action</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((inv) => (
          <EditableRow key={inv.id} inv={inv} onSave={onSave} onConfirm={onConfirm} confirming={confirmingId === inv.id} />
        ))}
        {filter === 'All Confidence' && failedRows.map((inv) => (
          <tr className="failed-row" key={inv.id}>
            <td colSpan={9}>⚠️ <b>{inv.filename}</b> — {inv.error || 'extraction failed'}</td>
            <td><span className="status-chip failed">Failed</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
