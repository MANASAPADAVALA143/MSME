import { useRef, useState } from 'react'

export default function InvoiceExcelImport({ onFile, importing }) {
  const inputRef = useRef(null)
  const [localError, setLocalError] = useState('')

  function handleFile(file) {
    if (!file) return
    const lower = file.name.toLowerCase()
    if (!lower.endsWith('.xlsx') && !lower.endsWith('.csv')) {
      setLocalError(`${file.name}: only .xlsx and .csv files are accepted.`)
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setLocalError(`${file.name}: exceeds the 10MB size limit.`)
      return
    }
    setLocalError('')
    onFile(file)
  }

  return (
    <div className="card">
      <div className="card-head">
        <div>
          <h2>Or import invoices from Excel</h2>
          <p className="cardsub">.xlsx or .csv — columns: Invoice Number, Vendor Name, Invoice Date, Due Date, Project Name, PO Number, Description, Amount, Payment Terms. Same Review/Confirm/Export flow as OCR — just no confidence score, since nothing was extracted from an image.</p>
        </div>
        <button className="refresh-btn" disabled={importing} onClick={() => inputRef.current?.click()}>
          {importing ? 'Importing…' : '📋 Import Excel'}
        </button>
        <input
          ref={inputRef}
          type="file"
          style={{ display: 'none' }}
          accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          onChange={(e) => {
            handleFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      {localError && <div className="upload-errors"><div className="upload-error">{localError}</div></div>}
    </div>
  )
}
