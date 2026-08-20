import { useCallback, useEffect, useMemo, useState } from 'react'
import Kpis from '../components/Kpis.jsx'
import UploadZone from '../components/UploadZone.jsx'
import InvoiceExcelImport from '../components/InvoiceExcelImport.jsx'
import FileQueue from '../components/FileQueue.jsx'
import Insights from '../components/Insights.jsx'
import ReviewTable from '../components/ReviewTable.jsx'
import ConfirmedTable from '../components/ConfirmedTable.jsx'
import ExportView from '../components/ExportView.jsx'
import { makeClient } from '../api'

const TODAY = new Date().toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })

export default function InvoiceProcessing({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const [view, setView] = useState('upload')
  const [invoices, setInvoices] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [confirmingId, setConfirmingId] = useState(null)
  const [downloading, setDownloading] = useState(false)
  const [filter, setFilter] = useState('All Confidence')
  const [serverError, setServerError] = useState('')

  const refresh = useCallback(async () => {
    try {
      const { data } = await client.get('/invoices')
      setInvoices(data)
      setServerError('')
    } catch (err) {
      setServerError('Could not reach the server. Refresh or check your connection.')
    } finally {
      setLoaded(true)
    }
  }, [client])

  useEffect(() => { refresh() }, [refresh])

  async function handleFiles(files) {
    setUploading(true)
    setServerError('')
    const form = new FormData()
    files.forEach((f) => form.append('files', f))
    try {
      const { data } = await client.post('/upload', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setInvoices((prev) => {
        const byId = new Map(prev.map((i) => [i.id, i]))
        data.forEach((inv) => { if (inv.id) byId.set(inv.id, inv) })
        return Array.from(byId.values()).sort((a, b) => (a.created_at || 0) - (b.created_at || 0))
      })
    } catch (err) {
      if (err?.response?.status === 429) {
        setServerError('Upload rate limit reached (20/hour). Try again later.')
      } else {
        setServerError(err?.response?.data?.detail || 'Upload failed.')
      }
    } finally {
      setUploading(false)
    }
  }

  async function handleImport(file) {
    setImporting(true)
    setServerError('')
    const form = new FormData()
    form.append('file', file)
    try {
      const { data } = await client.post('/invoices/import', form, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      setInvoices((prev) => {
        const byId = new Map(prev.map((i) => [i.id, i]))
        data.invoices.forEach((inv) => { if (inv.id) byId.set(inv.id, inv) })
        return Array.from(byId.values()).sort((a, b) => (a.created_at || 0) - (b.created_at || 0))
      })
    } catch (err) {
      if (err?.response?.status === 429) {
        setServerError('Import rate limit reached (20/hour). Try again later.')
      } else {
        setServerError(err?.response?.data?.detail || 'Import failed.')
      }
    } finally {
      setImporting(false)
    }
  }

  async function handleSave(id, fields) {
    try {
      const { data } = await client.patch(`/invoices/${id}`, fields)
      setInvoices((prev) => prev.map((i) => (i.id === id ? data : i)))
    } catch (err) {
      setServerError('Could not save changes.')
    }
  }

  async function handleConfirm(id) {
    setConfirmingId(id)
    try {
      const { data } = await client.post(`/invoices/${id}/confirm`)
      setInvoices((prev) => prev.map((i) => (i.id === id ? data : i)))
    } catch (err) {
      setServerError('Could not confirm invoice.')
    } finally {
      setConfirmingId(null)
    }
  }

  async function handleDownload() {
    setDownloading(true)
    try {
      const res = await client.get('/export', { responseType: 'blob' })
      const url = window.URL.createObjectURL(new Blob([res.data]))
      const a = document.createElement('a')
      a.href = url
      a.download = 'victory-invoices-export.xlsx'
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)
    } catch (err) {
      setServerError('Export failed — confirm at least one invoice first.')
    } finally {
      setDownloading(false)
    }
  }

  const counts = {
    total: invoices.length,
    review: invoices.filter((i) => i.status === 'review').length,
    confirmed: invoices.filter((i) => i.status === 'confirmed').length,
  }

  return (
    <div>
      <div className="subnav">
        <button className={view === 'upload' ? 'active' : ''} onClick={() => setView('upload')}>⬆ Upload</button>
        <button className={view === 'review' ? 'active' : ''} onClick={() => setView('review')}>🔍 Review Queue<span className="cnt">{counts.review}</span></button>
        <button className={view === 'confirmed' ? 'active' : ''} onClick={() => setView('confirmed')}>✅ Confirmed<span className="cnt">{counts.confirmed}</span></button>
        <button className={view === 'export' ? 'active' : ''} onClick={() => setView('export')}>📤 Export</button>
      </div>

      {serverError && <div className="upload-errors"><div className="upload-error">{serverError}</div></div>}

      <div className={`view-section ${view === 'upload' ? 'active' : ''}`}>
        <div className="topbar">
          <div>
            <h1>Invoice OCR Extraction</h1>
            <div className="breadcrumb"><span className="live-dot" />Upload · Victory Construction · {TODAY}</div>
          </div>
          <div className="topbar-actions">
            <button className="refresh-btn" onClick={refresh}>↻ Refresh</button>
          </div>
        </div>

        <Kpis invoices={invoices} />
        <UploadZone onFiles={handleFiles} uploading={uploading} />
        <InvoiceExcelImport onFile={handleImport} importing={importing} />
        <FileQueue invoices={invoices} />
        <Insights invoices={invoices} />
        {loaded && !invoices.length && (
          <div className="empty-note">Nothing processed yet — drop an invoice above to get started.</div>
        )}
      </div>

      <div className={`view-section ${view === 'review' ? 'active' : ''}`}>
        <div className="topbar">
          <div>
            <h1>Review Queue</h1>
            <div className="breadcrumb">Confirm or correct extracted fields before export</div>
          </div>
          <div className="filters">
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option>All Confidence</option>
              <option>Needs Review</option>
              <option>High Confidence</option>
            </select>
          </div>
        </div>
        <div className="card" style={{ padding: 0 }}>
          <div className="scrollbox">
            <ReviewTable invoices={invoices} filter={filter} onSave={handleSave} onConfirm={handleConfirm} confirmingId={confirmingId} />
          </div>
        </div>
      </div>

      <div className={`view-section ${view === 'confirmed' ? 'active' : ''}`}>
        <div className="topbar">
          <div>
            <h1>Confirmed Invoices</h1>
            <div className="breadcrumb">Reviewed and ready for export</div>
          </div>
        </div>
        <div className="card" style={{ padding: 0 }}>
          <div className="scrollbox">
            <ConfirmedTable invoices={invoices} />
          </div>
        </div>
      </div>

      <div className={`view-section ${view === 'export' ? 'active' : ''}`}>
        <ExportView invoices={invoices} onDownload={handleDownload} downloading={downloading} />
      </div>
    </div>
  )
}
