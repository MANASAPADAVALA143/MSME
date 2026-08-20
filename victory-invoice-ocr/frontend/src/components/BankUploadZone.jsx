import { useRef, useState } from 'react'

export default function BankUploadZone({ onFile, uploading }) {
  const inputRef = useRef(null)
  const [dragOver, setDragOver] = useState(false)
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
    <>
      {localError && <div className="upload-errors"><div className="upload-error">{localError}</div></div>}
      <div className="upload-zone">
        <div className="uz-left">
          <h2>Upload bank transactions</h2>
          <p>.xlsx or .csv — columns must be exactly Date, Bank Account No., Entity, Property, Function Name, Party Name, Description, Amount. If the workbook has multiple sheets, the "All Bank Transactions" sheet is used automatically.</p>
        </div>
        <div
          className={`uz-drop ${dragOver ? 'dragover' : ''}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragOver(false)
            handleFile(e.dataTransfer.files?.[0])
          }}
        >
          <div className="icon">📊</div>
          <div className="t1">{uploading ? 'Uploading…' : 'Drag file here'}</div>
          <div className="t2">or click to browse</div>
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={(e) => {
              handleFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
        </div>
      </div>
    </>
  )
}
