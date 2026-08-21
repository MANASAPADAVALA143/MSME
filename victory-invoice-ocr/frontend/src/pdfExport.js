import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'

const PAGE_W = 210 // A4 mm
const PAGE_H = 297
const MARGIN = 8

// Wide tables (e.g. Spend Detail by Entity) live inside a horizontally-scrolling
// container (overflowX: 'auto'). html2canvas only captures what's visible inside
// a scrollable container's own viewport, not its full scrollWidth — so a table
// wider than the screen gets right-side columns cut off. Temporarily force every
// scrollable descendant to its full content width/height for the capture, then
// restore the original inline styles immediately after.
function expandScrollContainers(el) {
  const candidates = [el, ...el.querySelectorAll('*')]
  const restores = []
  for (const node of candidates) {
    const style = window.getComputedStyle(node)
    const scrollsX = (style.overflowX === 'auto' || style.overflowX === 'scroll') && node.scrollWidth > node.clientWidth
    const scrollsY = (style.overflowY === 'auto' || style.overflowY === 'scroll') && node.scrollHeight > node.clientHeight
    if (scrollsX || scrollsY) {
      restores.push({ node, overflow: node.style.overflow, width: node.style.width, height: node.style.height })
      node.style.overflow = 'visible'
      if (scrollsX) node.style.width = `${node.scrollWidth}px`
      if (scrollsY) node.style.height = `${node.scrollHeight}px`
    }
  }
  return () => {
    for (const r of restores) {
      r.node.style.overflow = r.overflow
      r.node.style.width = r.width
      r.node.style.height = r.height
    }
  }
}

async function captureElement(el) {
  // html2canvas does NOT compensate for page scroll position by default — if the
  // page is scrolled at all when this runs, it captures the wrong (often blank)
  // region. Scrolling the element into view first, then explicitly overriding
  // scrollX/scrollY/window size, is the standard fix for that.
  el.scrollIntoView({ block: 'start' })
  await sleep(50)
  const restore = expandScrollContainers(el)
  await sleep(50)
  try {
    return await html2canvas(el, {
      scale: 2,
      backgroundColor: '#ffffff',
      useCORS: true,
      scrollX: 0,
      scrollY: -window.scrollY,
      windowWidth: document.documentElement.scrollWidth,
      windowHeight: document.documentElement.scrollHeight,
    })
  } finally {
    restore()
  }
}

// html2canvas's windowHeight override (needed to fix the scroll-position blank-page
// bug) can make the captured canvas taller than the element's real content — the
// extra space renders as a trailing all-white page. Trim it off the bottom before
// slicing into PDF pages, rather than emitting an extra blank page.
function trimTrailingBlank(canvas) {
  const ctx = canvas.getContext('2d')
  const w = canvas.width
  const h = canvas.height
  const data = ctx.getImageData(0, 0, w, h).data
  let lastContentRow = -1
  for (let y = h - 1; y >= 0; y--) {
    for (let x = 0; x < w; x += 4) {
      const idx = (y * w + x) * 4
      if (data[idx + 3] > 10 && (data[idx] < 250 || data[idx + 1] < 250 || data[idx + 2] < 250)) {
        lastContentRow = y
        break
      }
    }
    if (lastContentRow !== -1) break
  }
  if (lastContentRow < 0 || lastContentRow >= h - 1) return canvas
  const trimmed = document.createElement('canvas')
  trimmed.width = w
  trimmed.height = lastContentRow + 1
  trimmed.getContext('2d').drawImage(canvas, 0, 0)
  return trimmed
}

/**
 * Captures one or more DOM sections (each a { el, label } pair) into a single
 * downloadable PDF, each section starting on its own page, tall sections split
 * across multiple pages automatically. Pure client-side (html2canvas + jsPDF) —
 * no backend involved, nothing sent anywhere.
 */
export async function downloadSectionsAsPdf(sections, filename, { singlePage = false } = {}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  let isFirst = true
  for (const { el, label } of sections) {
    if (!el) continue
    if (!isFirst) doc.addPage()
    doc.setFontSize(14)
    doc.setTextColor(20, 32, 46)
    doc.text(label, MARGIN, MARGIN + 4)
    const canvas = trimTrailingBlank(await captureElement(el))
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
      if (singlePage && sliceIdx === 1) break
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
