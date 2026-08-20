export default function InsightCards({ items }) {
  if (!items.length) return null
  return (
    <div className="cd-insights">
      {items.map(([title, body, tone], idx) => (
        <article className={`cd-card cd-insight ${tone || ''}`} key={idx}>
          <h4>{title}</h4>
          <p>{body}</p>
        </article>
      ))}
    </div>
  )
}
