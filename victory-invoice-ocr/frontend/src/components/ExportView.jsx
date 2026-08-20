import { fmtCur } from '../format'

export default function ExportView({ invoices, onDownload, downloading }) {
  const confirmed = invoices.filter((i) => i.status === 'confirmed')
  const total = confirmed.reduce((a, i) => a + (Number(i.total_amount) || 0), 0)

  return (
    <>
      <div className="topbar">
        <div>
          <h1>Export to Excel</h1>
          <div className="breadcrumb">Bank account and tax ID are never extracted, so they never appear in this file</div>
        </div>
      </div>
      <div className="export-bar">
        <div className="el">Ready to export: <b>{confirmed.length}</b> confirmed invoices · <b>{fmtCur(total)}</b> total value</div>
        <button className="export-btn" onClick={onDownload} disabled={!confirmed.length || downloading}>
          {downloading ? '⬇ Preparing…' : '⬇ Download Excel'}
        </button>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <h2>Export Preview</h2>
        <p className="cardsub">Columns: Invoice #, Vendor, Date, Due Date, Project, Amount, Payment Terms, Status</p>
        <div className="scrollbox">
          {confirmed.length === 0 ? (
            <div className="empty-note">No confirmed invoices to export yet.</div>
          ) : (
            <table className="review">
              <thead>
                <tr>
                  <th>Invoice #</th><th>Vendor</th><th>Date</th><th>Due Date</th><th>Project</th>
                  <th>Amount</th><th>Terms</th><th>Status</th>
                </tr>
              </thead>
              <tbody>
                {confirmed.map((inv) => (
                  <tr key={inv.id}>
                    <td>{inv.invoice_number || '—'}</td>
                    <td>{inv.vendor_name || '—'}</td>
                    <td>{inv.invoice_date || '—'}</td>
                    <td>{inv.due_date || '—'}</td>
                    <td>{inv.project_name || '—'}</td>
                    <td>{fmtCur(inv.total_amount)}</td>
                    <td>{inv.payment_terms || '—'}</td>
                    <td><span className="status-chip confirmed">Confirmed</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  )
}
