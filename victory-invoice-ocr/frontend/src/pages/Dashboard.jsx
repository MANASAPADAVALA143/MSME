import { useCallback, useEffect, useMemo, useState } from 'react'
import Sidebar from '../components/Sidebar.jsx'
import DashboardView from './DashboardView.jsx'
import TrendsView from './TrendsView.jsx'
import InvoiceProcessing from './InvoiceProcessing.jsx'
import BankCategorization from './BankCategorization.jsx'
import ChartOfAccounts from './ChartOfAccounts.jsx'
import VendorDashboard from './VendorDashboard.jsx'
import RelatedPartyLoans from './RelatedPartyLoans.jsx'
import PersonalExpenseFlag from './PersonalExpenseFlag.jsx'
import BankExport from './BankExport.jsx'
import CeoDashboard from '../ceo/CeoDashboard.jsx'
import CeoReferenceDashboard from './CeoReferenceDashboard.jsx'
import CeoOverviewReal from './CeoOverviewReal.jsx'
import IncomeStatementReal from './IncomeStatementReal.jsx'
import CategoryKpisReal from './CategoryKpisReal.jsx'
import BreakdownReal from './BreakdownReal.jsx'
import { makeClient } from '../api'

const PAGES = {
  dashboard: DashboardView,
  trends: TrendsView,
  ceoOverviewReal: CeoOverviewReal,
  incomeStatementReal: IncomeStatementReal,
  categoryKpisReal: CategoryKpisReal,
  breakdownReal: BreakdownReal,
  ceo: CeoDashboard,
  ceoRef: CeoReferenceDashboard,
  invoices: InvoiceProcessing,
  bank: BankCategorization,
  coa: ChartOfAccounts,
  vendors: VendorDashboard,
  loans: RelatedPartyLoans,
  personal: PersonalExpenseFlag,
  export: BankExport,
}

export default function Dashboard({ slug }) {
  const client = useMemo(() => makeClient(slug), [slug])
  const [view, setView] = useState('dashboard')
  const [counts, setCounts] = useState({
    invoiceTotal: 0, invoiceReview: 0, bankTotal: 0, bankNeedsReview: 0, personalFlagged: 0,
  })

  const refreshCounts = useCallback(async () => {
    try {
      const [invRes, bankRes, personalRes] = await Promise.all([
        client.get('/invoices'),
        client.get('/bank/transactions'),
        client.get('/bank/personal-expenses'),
      ])
      setCounts({
        invoiceTotal: invRes.data.length,
        invoiceReview: invRes.data.filter((i) => i.status === 'review').length,
        bankTotal: bankRes.data.length,
        bankNeedsReview: bankRes.data.filter((t) => t.status === 'needs_review').length,
        personalFlagged: personalRes.data.total_count,
      })
    } catch (err) {
      // sidebar badges are non-critical
    }
  }, [client])

  useEffect(() => { refreshCounts() }, [refreshCounts, view])

  const Page = PAGES[view] || DashboardView

  return (
    <div className="shell">
      <Sidebar view={view} setView={setView} counts={counts} />
      <div className="main">
        <Page slug={slug} />
      </div>
    </div>
  )
}
