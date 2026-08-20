import { useEffect, useRef } from 'react'
import { Chart, BarController, BarElement, CategoryScale, LinearScale, Tooltip } from 'chart.js'

Chart.register(BarController, BarElement, CategoryScale, LinearScale, Tooltip)

export default function BarChart({ labels, values, color = 'rgba(1,105,111,0.78)', height = 260 }) {
  const canvasRef = useRef(null)
  const chartRef = useRef(null)

  useEffect(() => {
    if (!canvasRef.current) return
    if (chartRef.current) chartRef.current.destroy()
    const colors = Array.isArray(color) ? color : values.map(() => color)
    chartRef.current = new Chart(canvasRef.current, {
      type: 'bar',
      data: { labels, datasets: [{ data: values, backgroundColor: colors, borderRadius: 8, borderSkipped: false }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { x: { grid: { display: false } }, y: { beginAtZero: true } },
      },
    })
    return () => { chartRef.current?.destroy() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(labels), JSON.stringify(values), JSON.stringify(color)])

  if (!labels.length) return <div className="cd-empty">Nothing to chart in this scope.</div>

  return (
    <div className="cd-chart-wrap" style={{ height }}>
      <canvas ref={canvasRef} />
    </div>
  )
}
