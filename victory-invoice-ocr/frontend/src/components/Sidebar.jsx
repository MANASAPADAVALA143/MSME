export default function Sidebar({ view, setView, counts }) {
  const items = [
    { key: 'dashboard', label: '📊 Dashboard', cnt: null },
    { key: 'trends', label: '📈 Trends', cnt: null },
    { key: 'ceoOverviewReal', label: '🎯 CEO Overview', cnt: null },
    { key: 'incomeStatementReal', label: '📑 Income Statement', cnt: null },
    { key: 'categoryKpisReal', label: '📐 Category KPIs', cnt: null },
    { key: 'breakdownReal', label: '🧩 Breakdown', cnt: null },
    { key: 'ceo', label: '👔 CEO Dashboard (Demo)', cnt: null },
    { key: 'ceoRef', label: '🏛️ CEO Dashboard (Reference, Demo)', cnt: null },
    { key: 'invoices', label: '📄 Invoice Processing', cnt: counts.invoiceReview },
    { key: 'bank', label: '🏦 Bank Categorization', cnt: counts.bankNeedsReview },
    { key: 'coa', label: '📚 Chart of Accounts', cnt: null },
    { key: 'vendors', label: '🤝 Vendor Dashboard', cnt: null },
    { key: 'loans', label: '🔁 Related Party Loans', cnt: null },
    { key: 'personal', label: '🚩 Personal Expense Flag', cnt: counts.personalFlagged || null },
    { key: 'export', label: '📤 Export', cnt: null },
  ]

  return (
    <div className="sidebar">
      <div className="brand">
        <div className="logo">VC</div>
        <div>
          <div className="t">Victory Construction</div>
          <div className="s">Dashboard</div>
        </div>
      </div>

      <div className="nav-label">Workspace</div>
      {items.map((item) => (
        <button
          key={item.key}
          className={`nav-item ${view === item.key ? 'active' : ''}`}
          onClick={() => setView(item.key)}
        >
          <span>{item.label}</span>
          {item.cnt ? <span className="cnt">{item.cnt}</span> : null}
        </button>
      ))}

      <div className="upload-src">
        <b>This session</b>
        {counts.invoiceTotal} invoice{counts.invoiceTotal === 1 ? '' : 's'} · {counts.bankTotal} bank txn{counts.bankTotal === 1 ? '' : 's'}
        <br />
        Textract OCR · Local rule-based categorization
      </div>
      <div className="secure-badge">🔒 No bank/tax data extracted · rule-based only · private link</div>
    </div>
  )
}
