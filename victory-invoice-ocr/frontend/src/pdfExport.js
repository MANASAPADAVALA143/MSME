import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'

const PAGE_W = 210 // A4 mm
const PAGE_H = 297
const MARGIN = 8

async function captureElement(el) {
  return html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true })
}

/**
 * Captures one or more DOM sections (each a { el, label } pair) into a single
 * downloadable PDF, each section starting on its own page, tall sections split
 * across multiple pages automatically. Pure client-side (html2canvas + jsPDF) —
 * no backend involved, nothing sent anywhere.
 */
export async function downloadSectionsAsPdf(sections, filename) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  let isFirst = true
  for (const { el, label } of sections) {
    if (!el) continue
    if (!isFirst) doc.addPage()
    doc.setFontSize(14)
    doc.setTextColor(20, 32, 46)
    doc.text(label, MARGIN, MARGIN + 4)
    const canvas = await captureElement(el)
    // Reserve space for the label by shifting the image down slightly on this
    // first page of the section — simplest approach: draw label, then image
    // starting a bit lower, on the SAME page as the label (not a new addPage).
    const usableW = PAGE_W - MARGIN * 2
    const pxPerMm = canvas.width / usableW
    const usableHFirst = PAGE_H - MARGIN * 2 - 8
    const pageHeightPxFirst = usableHFirst * pxPerMm

    let renderedPx = 0
    let sliceIdx = 0
    while (renderedPx < canvas.height) {
      const availPageHeightPx = sliceIdx === 0 ? pageHeightPxFirst : (PAGE_H - MARGIN * 2) * pxPerMm
      const sliceHeightPx = Math.min(availPageHeightPx, canvas.height - renderedPx)
      const sliceCanvas = document.createElement('canvas')
      sliceCanvas.width = canvas.width
      sliceCanvas.height = sliceHeightPx
      const ctx = sliceCanvas.getContext('2d')
      ctx.drawImage(canvas, 0, renderedPx, canvas.width, sliceHeightPx, 0, 0, canvas.width, sliceHeightPx)

      if (sliceIdx > 0) doc.addPage()
      const imgH = sliceHeightPx / pxPerMm
      const yOffset = sliceIdx === 0 ? MARGIN + 8 : MARGIN
      doc.addImage(sliceCanvas.toDataURL('image/png'), 'PNG', MARGIN, yOffset, usableW, imgH)

      renderedPx += sliceHeightPx
      sliceIdx += 1
    }
    isFirst = false
  }
  doc.save(filename)
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
