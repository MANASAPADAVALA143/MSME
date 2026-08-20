export default function FileQueue({ invoices }) {
  if (!invoices.length) {
    return (
      <div className="card">
        <div className="card-head">
          <div>
            <h2>Processing Queue</h2>
            <p className="cardsub">Live OCR extraction status for this session's uploads</p>
          </div>
        </div>
        <div className="empty-note">No invoices uploaded yet this session.</div>
      </div>
    )
  }

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Processing Queue</h2>
          <p className="cardsub">Live OCR extraction status for this session's uploads</p>
        </div>
      </div>
      <div className="file-queue">
        {invoices.map((inv) => (
          <div className={`file-row ${inv.status === 'failed' ? 'failed' : ''}`} key={inv.id}>
            <div className="ficon">{inv.status === 'failed' ? '⚠️' : '📄'}</div>
            <div className="finfo">
              <div className="fname">{inv.filename}</div>
              <div className="fsub">
                {inv.status === 'failed'
                  ? (inv.error || 'Extraction failed')
                  : inv.source === 'excel'
                    ? `${inv.vendor_name || 'Vendor unknown'} · Imported from Excel`
                    : `${inv.vendor_name || 'Vendor unknown'} · Extracted ${inv.confidence != null ? Math.round(inv.confidence * 100) + '%' : ''} confidence`}
              </div>
            </div>
            <div className="progress-track"><div className="progress-fill" style={{ width: '100%' }} /></div>
            <span className={`status-chip ${inv.status === 'confirmed' ? 'confirmed' : inv.status === 'failed' ? 'failed' : 'processing'}`}>
              {inv.status === 'confirmed' ? 'Confirmed' : inv.status === 'failed' ? 'Failed' : inv.source === 'excel' ? 'Imported' : 'Extracted'}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
