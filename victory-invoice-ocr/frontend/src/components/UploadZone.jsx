import { useRef, useState } from 'react'

const ACCEPTED = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png']
const MAX_MB = 10

export default function UploadZone({ onFiles, uploading }) {
  const inputRef = useRef(null)
  const [dragOver, setDragOver] = useState(false)
  const [localErrors, setLocalErrors] = useState([])

  function validate(files) {
    const ok = []
    const errors = []
    for (const f of files) {
      if (!ACCEPTED.includes(f.type)) {
        errors.push(`${f.name}: unsupported file type — only PDF, JPG, and PNG are accepted.`)
        continue
      }
      if (f.size > MAX_MB * 1024 * 1024) {
        errors.push(`${f.name}: exceeds the ${MAX_MB}MB size limit.`)
        continue
      }
      ok.push(f)
    }
    setLocalErrors(errors)
    return ok
  }

  function handleFiles(fileList) {
    const files = Array.from(fileList)
    const ok = validate(files)
    if (ok.length) onFiles(ok)
  }

  return (
    <>
      {localErrors.length > 0 && (
        <div className="upload-errors">
          {localErrors.map((e, i) => (
            <div className="upload-error" key={i}>{e}</div>
          ))}
        </div>
      )}
      <div className="upload-zone">
        <div className="uz-left">
          <h2>Drop invoices to extract</h2>
          <p>PDF, JPG, or PNG — up to 10MB each. Extracted via AWS Textract; every result is reviewed before it's confirmed, nothing is auto-committed. Bank details and tax ID are never extracted.</p>
        </div>
        <div
          className={`uz-drop ${dragOver ? 'dragover' : ''}`}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDragOver(false)
            handleFiles(e.dataTransfer.files)
          }}
        >
          <div className="icon">📄</div>
          <div className="t1">{uploading ? 'Uploading…' : 'Drag files here'}</div>
          <div className="t2">or click to browse</div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={(e) => {
              handleFiles(e.target.files)
              e.target.value = ''
            }}
          />
        </div>
      </div>
    </>
  )
}
