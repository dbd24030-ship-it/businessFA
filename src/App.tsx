import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  Activity, ArrowDownLeft, ArrowUpRight, Bell, BriefcaseBusiness, Building2,
  CalendarDays, ChevronDown, CircleHelp, CreditCard, FileText, LayoutDashboard,
  LogOut, Pencil, Plus, RefreshCw, Search, Settings, Trash2, Wallet, X
} from "lucide-react";
import { supabase } from "./lib/supabase";

type Workspace = { id: string; name: string; currency_code: string; role: string };
type Transaction = { id: string; kind: "income" | "expense"; amount: number; transaction_date: string; category: string | null; description: string | null; reference: string | null };
// Keep invoice dates in the client type aligned with the Supabase invoices table.
type Invoice = { id: string; kind: "receivable" | "payable"; counterparty_name: string | null; invoice_number: string | null; amount: number; amount_paid: number; issue_date: string | null; due_date: string | null; status: string };
type Loan = { id: string; lender_name: string; loan_name: string | null; principal_amount: number; outstanding_principal: number; annual_interest_rate: number; status: string };
type Project = { id: string; name: string; customer_name: string | null; status: string; contract_value: number; expected_end_date: string | null };
type Page = "Overview" | "Transactions" | "Receivables & Payables" | "Loans & Liabilities" | "Projects" | "Cash Flow" | "Reports" | "Settings";

const navItems: { label: Page; icon: typeof LayoutDashboard }[] = [
  { label: "Overview", icon: LayoutDashboard },
  { label: "Transactions", icon: Activity },
  { label: "Receivables & Payables", icon: FileText },
  { label: "Loans & Liabilities", icon: CreditCard },
  { label: "Projects", icon: BriefcaseBusiness },
  { label: "Cash Flow", icon: Wallet },
  { label: "Reports", icon: FileText },
  { label: "Settings", icon: Settings },
];

const money = (value: number, currency: string) => new Intl.NumberFormat("en-IN", {
  style: "currency", currency, maximumFractionDigits: 0
}).format(value || 0);

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState("");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState("");
  const [page, setPage] = useState<Page>("Overview");
  const [loadingData, setLoadingData] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loans, setLoans] = useState<Loan[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [showTransactionForm, setShowTransactionForm] = useState(false);
  const [savingTransaction, setSavingTransaction] = useState(false);
  const [txKind, setTxKind] = useState<"income" | "expense">("income");
  const [txAmount, setTxAmount] = useState("");
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [txCategory, setTxCategory] = useState("General");
  const [txDescription, setTxDescription] = useState("");
  const [editingTransactionId, setEditingTransactionId] = useState("");
  const [txSearch, setTxSearch] = useState("");
  const [txKindFilter, setTxKindFilter] = useState<"all" | "income" | "expense">("all");
  const [deletingTransactionId, setDeletingTransactionId] = useState("");
  const [showInvoiceForm, setShowInvoiceForm] = useState(false);
  const [savingInvoice, setSavingInvoice] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState("");
  const [invoiceKind, setInvoiceKind] = useState<"receivable" | "payable">("receivable");
  const [invoiceParty, setInvoiceParty] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoiceAmount, setInvoiceAmount] = useState("");
  const [invoicePaid, setInvoicePaid] = useState("0");
  const [invoiceIssueDate, setInvoiceIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [invoiceDueDate, setInvoiceDueDate] = useState("");

  const selectedBusiness = workspaces.find((item) => item.id === selectedBusinessId);
  const currency = selectedBusiness?.currency_code || "INR";
  const displayName = session?.user.user_metadata?.full_name || session?.user.user_metadata?.name || session?.user.email?.split("@")[0] || "there";

  const loadWorkspaces = useCallback(async (userId: string) => {
    const { data, error: workspaceError } = await supabase
      .from("business_members")
      .select("role, businesses(id, name, currency_code)")
      .eq("user_id", userId);
    if (workspaceError) {
      setError(workspaceError.message);
      return;
    }
    const rows: Workspace[] = (data ?? []).flatMap((row: { role: string; businesses: unknown }) => {
      const business = Array.isArray(row.businesses) ? row.businesses[0] : row.businesses;
      if (!business || typeof business !== "object") return [];
      const item = business as { id: string; name: string; currency_code: string };
      return [{ ...item, role: row.role }];
    });
    setWorkspaces(rows);
    setSelectedBusinessId((current) => rows.some((item) => item.id === current) ? current : (rows[0]?.id || ""));
  }, []);

  const loadBusinessData = useCallback(async (businessId: string) => {
    if (!businessId) return;
    setLoadingData(true);
    setError("");
    const [tx, inv, loan, project] = await Promise.all([
      supabase.from("transactions").select("id, kind, amount, transaction_date, category, description, reference").eq("business_id", businessId).order("transaction_date", { ascending: false }).limit(100),
      supabase.from("invoices").select("id, kind, counterparty_name, invoice_number, amount, amount_paid, due_date, status").eq("business_id", businessId).order("due_date", { ascending: true }).limit(100),
      supabase.from("loans").select("id, lender_name, loan_name, principal_amount, outstanding_principal, annual_interest_rate, status").eq("business_id", businessId).order("created_at", { ascending: false }),
      supabase.from("projects").select("id, name, customer_name, status, contract_value, expected_end_date").eq("business_id", businessId).order("created_at", { ascending: false }),
    ]);
    const firstError = tx.error || inv.error || loan.error || project.error;
    if (firstError) setError(firstError.message);
    setTransactions((tx.data ?? []) as Transaction[]);
    setInvoices((inv.data ?? []) as Invoice[]);
    setLoans((loan.data ?? []) as Loan[]);
    setProjects((project.data ?? []) as Project[]);
    setLoadingData(false);
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!mounted) return;
      if (sessionError) setError(sessionError.message);
      setSession(data.session);
      setAuthLoading(false);
      if (data.session?.user) void loadWorkspaces(data.session.user.id);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.user) void loadWorkspaces(nextSession.user.id);
      else {
        setWorkspaces([]);
        setSelectedBusinessId("");
      }
      setAuthLoading(false);
    });
    return () => { mounted = false; listener.subscription.unsubscribe(); };
  }, [loadWorkspaces]);

  useEffect(() => {
    if (selectedBusinessId) void loadBusinessData(selectedBusinessId);
  }, [selectedBusinessId, loadBusinessData]);

  async function handleGoogleSignIn() {
    setSigningIn(true);
    setError("");
    const { error: signInError } = await supabase.auth.signInWithOAuth({
      provider: "google", options: { redirectTo: window.location.origin }
    });
    if (signInError) { setError(signInError.message); setSigningIn(false); }
  }

  function resetTransactionForm() {
    setEditingTransactionId("");
    setTxKind("income");
    setTxAmount("");
    setTxDate(new Date().toISOString().slice(0, 10));
    setTxCategory("General");
    setTxDescription("");
  }

  function startEditingTransaction(item: Transaction) {
    setEditingTransactionId(item.id);
    setTxKind(item.kind);
    setTxAmount(String(item.amount));
    setTxDate(item.transaction_date);
    setTxCategory(item.category || "General");
    setTxDescription(item.description || "");
    setShowTransactionForm(true);
    setError("");
  }

  async function handleCreateTransaction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session?.user || !selectedBusinessId) return;
    const amount = Number(txAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    setSavingTransaction(true);
    setError("");
    const payload = {
      business_id: selectedBusinessId,
      kind: txKind,
      amount,
      transaction_date: txDate,
      category: txCategory.trim() || "General",
      description: txDescription.trim() || null,
    };
    const result = editingTransactionId
      ? await supabase.from("transactions").update(payload).eq("id", editingTransactionId).eq("business_id", selectedBusinessId)
      : await supabase.from("transactions").insert({ ...payload, created_by: session.user.id });
    if (result.error) {
      setError(result.error.message);
    } else {
      setShowTransactionForm(false);
      resetTransactionForm();
      await loadBusinessData(selectedBusinessId);
    }
    setSavingTransaction(false);
  }

  async function handleDeleteTransaction(item: Transaction) {
    const confirmed = window.confirm("Delete this transaction? This will change the business financial totals.");
    if (!confirmed) return;
    setDeletingTransactionId(item.id);
    setError("");
    const { error: deleteError } = await supabase.from("transactions")
      .delete()
      .eq("id", item.id)
      .eq("business_id", selectedBusinessId);
    if (deleteError) setError(deleteError.message);
    else await loadBusinessData(selectedBusinessId);
    setDeletingTransactionId("");
  }

  function resetInvoiceForm() {
    setEditingInvoiceId("");
    setInvoiceKind("receivable");
    setInvoiceParty("");
    setInvoiceNumber("");
    setInvoiceAmount("");
    setInvoicePaid("0");
    setInvoiceIssueDate(new Date().toISOString().slice(0, 10));
    setInvoiceDueDate("");
  }

  function startEditingInvoice(item: Invoice) {
    setEditingInvoiceId(item.id);
    setInvoiceKind(item.kind);
    setInvoiceParty(item.counterparty_name || "");
    setInvoiceNumber(item.invoice_number || "");
    setInvoiceAmount(String(item.amount));
    setInvoicePaid(String(item.amount_paid));
    setInvoiceIssueDate(item.issue_date || new Date().toISOString().slice(0, 10));
    setInvoiceDueDate(item.due_date || "");
    setShowInvoiceForm(true);
    setError("");
  }

  async function handleSaveInvoice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedBusinessId) return;
    const amount = Number(invoiceAmount);
    const amountPaid = Number(invoicePaid || 0);
    if (!invoiceParty.trim()) { setError("Enter the customer or supplier name."); return; }
    if (!Number.isFinite(amount) || amount <= 0) { setError("Invoice amount must be greater than zero."); return; }
    if (!Number.isFinite(amountPaid) || amountPaid < 0 || amountPaid > amount) {
      setError("Amount paid must be between zero and the invoice amount.");
      return;
    }
    const today = new Date().toISOString().slice(0, 10);
    const status = amountPaid >= amount ? "paid" : amountPaid > 0 ? "part_paid" : invoiceDueDate && invoiceDueDate < today ? "overdue" : "pending";
    setSavingInvoice(true);
    setError("");
    const payload = {
      business_id: selectedBusinessId,
      kind: invoiceKind,
      counterparty_name: invoiceParty.trim(),
      invoice_number: invoiceNumber.trim() || null,
      amount,
      amount_paid: amountPaid,
      issue_date: invoiceIssueDate || null,
      due_date: invoiceDueDate || null,
      status,
    };
    const result = editingInvoiceId
      ? await supabase.from("invoices").update(payload).eq("id", editingInvoiceId).eq("business_id", selectedBusinessId)
      : await supabase.from("invoices").insert(payload);
    if (result.error) {
      setError(result.error.message);
    } else {
      setShowInvoiceForm(false);
      resetInvoiceForm();
      await loadBusinessData(selectedBusinessId);
    }
    setSavingInvoice(false);
  }

  async function handleDeleteInvoice(item: Invoice) {
    if (!window.confirm("Delete this invoice or bill? This removes its outstanding balance from the dashboard.")) return;
    setDeletingTransactionId(item.id);
    setError("");
    const { error: deleteError } = await supabase.from("invoices").delete().eq("id", item.id).eq("business_id", selectedBusinessId);
    if (deleteError) setError(deleteError.message);
    else await loadBusinessData(selectedBusinessId);
    setDeletingTransactionId("");
  }

  async function handleSignOut() {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) setError(signOutError.message);
  }

  const metrics = useMemo(() => {
    const income = transactions.filter((item) => item.kind === "income").reduce((sum, item) => sum + Number(item.amount), 0);
    const expense = transactions.filter((item) => item.kind === "expense").reduce((sum, item) => sum + Number(item.amount), 0);
    const receivable = invoices.filter((item) => item.kind === "receivable" && !["paid", "cancelled"].includes(item.status)).reduce((sum, item) => sum + Number(item.amount) - Number(item.amount_paid), 0);
    const payable = invoices.filter((item) => item.kind === "payable" && !["paid", "cancelled"].includes(item.status)).reduce((sum, item) => sum + Number(item.amount) - Number(item.amount_paid), 0);
    const outstandingLoans = loans.filter((item) => item.status === "active").reduce((sum, item) => sum + Number(item.outstanding_principal), 0);
    return { income, expense, net: income - expense, receivable, payable, outstandingLoans };
  }, [transactions, invoices, loans]);

  const filteredTransactions = useMemo(() => {
    const query = txSearch.trim().toLowerCase();
    return transactions.filter((item) => {
      const matchesType = txKindFilter === "all" || item.kind === txKindFilter;
      const matchesSearch = !query || [item.description, item.category, item.reference].some((value) => (value || "").toLowerCase().includes(query));
      return matchesType && matchesSearch;
    });
  }, [transactions, txSearch, txKindFilter]);

  if (authLoading) return <main className="loading-screen"><div className="loader" /><p>Loading businessFA…</p></main>;

  if (!session) return (
    <main className="auth-layout">
      <section className="brand-panel">
        <div className="brand"><span className="brand-mark">b</span>businessFA</div>
        <div className="brand-message"><p className="eyebrow">BUSINESS FINANCIAL INTELLIGENCE</p><h1>See the full picture.<br /><span>Make better decisions.</span></h1><p>Understand your cash flow, commitments and financial position — all in one place.</p></div>
        <p className="panel-footer">Clarity for every business.</p>
      </section>
      <section className="auth-panel"><div className="auth-content"><p className="eyebrow">WELCOME TO BUSINESSFA</p><h2>Sign in to your workspace</h2><p className="auth-description">Use your Google account to continue.</p><button className="google-button" onClick={handleGoogleSignIn} disabled={signingIn}><span className="google-g">G</span>{signingIn ? "Connecting…" : "Continue with Google"}</button>{error && <p className="error-message">{error}</p>}</div><p className="copyright">© {new Date().getFullYear()} businessFA</p></section>
    </main>
  );

  if (!workspaces.length) return <main className="empty-onboarding"><header className="topbar"><a className="brand" href="/"><span className="brand-mark">b</span>businessFA</a><button className="text-button" onClick={handleSignOut}>Sign out</button></header><section className="setup-card standalone"><p className="eyebrow">GET STARTED</p><h1>Create your business workspace</h1><p className="form-help">Create a separate, secure workspace for each business you manage.</p><form onSubmit={async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("businessName") || "").trim();
    const currencyCode = String(form.get("currency") || "INR");
    const { error: createError } = await supabase.rpc("create_business_workspace", { p_name: name, p_currency_code: currencyCode });
    if (createError) setError(createError.message);
    else if (session.user) await loadWorkspaces(session.user.id);
  }}><label>Business name</label><input name="businessName" minLength={2} maxLength={100} placeholder="e.g. Acme Enterprises" required /><label>Base currency</label><select name="currency"><option value="INR">INR — Indian Rupee (₹)</option><option value="USD">USD — US Dollar ($)</option><option value="EUR">EUR — Euro (€)</option><option value="GBP">GBP — British Pound (£)</option><option value="AED">AED — UAE Dirham</option></select><button className="primary-button">Create workspace</button></form>{error && <p className="error-message">{error}</p>}</section></main>;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand sidebar-brand" href="/"><span className="brand-mark">b</span>businessFA</a>
        <div className="workspace-switcher"><div className="workspace-avatar"><Building2 size={17} /></div><div className="switcher-copy"><span>WORKSPACE</span><strong>{selectedBusiness?.name || "Select business"}</strong></div><ChevronDown size={15} /></div>
        <p className="nav-caption">WORKSPACE</p>
        <nav className="main-nav">{navItems.map(({ label, icon: Icon }) => <button key={label} className={page === label ? "nav-item active" : "nav-item"} onClick={() => setPage(label)}><Icon size={17} strokeWidth={1.8} /><span>{label}</span></button>)}</nav>
        <div className="sidebar-bottom"><div className="help-link"><CircleHelp size={16} /> Help & support</div><div className="profile-row"><div className="profile-avatar">{displayName.slice(0, 1).toUpperCase()}</div><div className="profile-copy"><strong>{displayName}</strong><span>{session.user.email}</span></div><button className="icon-button" title="Sign out" onClick={handleSignOut}><LogOut size={16} /></button></div></div>
      </aside>
      <main className="main-area">
        <header className="main-header"><div><p className="breadcrumb">Workspace <span>/</span> {page}</p><h1>{page}</h1></div><div className="header-actions"><span className="today-label"><CalendarDays size={15} /> {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date())}</span><button className="icon-button notification-button" title="Notifications"><Bell size={17} /></button><button className="icon-button" title="Refresh data" onClick={() => void loadBusinessData(selectedBusinessId)}><RefreshCw size={16} /></button></div></header>
        <div className="content-area">
          {error && <div className="inline-error"><span>{error}</span><button onClick={() => setError("")}><X size={15} /></button></div>}
          {loadingData ? <div className="page-loading"><div className="loader" />Loading your business data…</div> : null}
          {page === "Overview" && !loadingData && <><div className="welcome-row"><div><p className="eyebrow">BUSINESS OVERVIEW</p><h2>Good to see you, {displayName.split(" ")[0]}.</h2><p>Here's the latest recorded financial picture for {selectedBusiness?.name}.</p></div><button className="primary-button" onClick={() => { setPage("Transactions"); setShowTransactionForm(true); }}><Plus size={16} /> Add transaction</button></div>
            <div className="metric-grid">
              <MetricCard label="Recorded income" value={money(metrics.income, currency)} note="From recorded transactions" icon={<ArrowDownLeft size={18} />} tone="green" />
              <MetricCard label="Recorded expenses" value={money(metrics.expense, currency)} note="From recorded transactions" icon={<ArrowUpRight size={18} />} tone="red" />
              <MetricCard label="Net recorded movement" value={money(metrics.net, currency)} note="Income minus expenses" icon={<Activity size={18} />} tone="blue" />
              <MetricCard label="Outstanding receivables" value={money(metrics.receivable, currency)} note="Unpaid customer invoices" icon={<ArrowDownLeft size={18} />} tone="purple" />
              <MetricCard label="Outstanding payables" value={money(metrics.payable, currency)} note="Unpaid supplier invoices" icon={<ArrowUpRight size={18} />} tone="amber" />
              <MetricCard label="Loan principal outstanding" value={money(metrics.outstandingLoans, currency)} note="Active loans only" icon={<CreditCard size={18} />} tone="slate" />
            </div>
            <div className="dashboard-grid"><section className="panel recent-panel"><div className="panel-heading"><div><h3>Recent transactions</h3><p>Your latest recorded income and expenses</p></div><button className="subtle-button" onClick={() => setPage("Transactions")}>View all</button></div>{transactions.length ? <div className="table-wrap"><table><thead><tr><th>DESCRIPTION</th><th>CATEGORY</th><th>DATE</th><th className="align-right">AMOUNT</th></tr></thead><tbody>{transactions.slice(0, 6).map((item) => <tr key={item.id}><td><strong>{item.description || item.category || "Transaction"}</strong></td><td>{item.category || "—"}</td><td>{new Date(item.transaction_date + "T00:00:00").toLocaleDateString("en-IN")}</td><td className={item.kind === "income" ? "amount-positive align-right" : "amount-negative align-right"}>{item.kind === "income" ? "+" : "−"}{money(Number(item.amount), currency)}</td></tr>)}</tbody></table></div> : <EmptyState title="No transactions recorded yet" copy="Add your first income or expense to start building a financial picture." action="Add transaction" onAction={() => { setPage("Transactions"); setShowTransactionForm(true); }} />}</section>
              <section className="panel snapshot-panel"><div className="panel-heading"><div><h3>Business snapshot</h3><p>What needs your attention</p></div></div><SnapshotRow label="Open customer invoices" value={String(invoices.filter((item) => item.kind === "receivable" && !["paid", "cancelled"].includes(item.status)).length)} /><SnapshotRow label="Open supplier bills" value={String(invoices.filter((item) => item.kind === "payable" && !["paid", "cancelled"].includes(item.status)).length)} /><SnapshotRow label="Active loans" value={String(loans.filter((item) => item.status === "active").length)} /><SnapshotRow label="Active projects" value={String(projects.filter((item) => item.status === "active").length)} /><p className="snapshot-footnote">Figures are based only on information entered in businessFA. Pending invoices are not treated as available cash.</p></section></div>
          </>}
          {page === "Transactions" && !loadingData && <><div className="section-intro"><div><h2>Income and expenses</h2><p>Record money that has actually moved in or out of the business.</p></div><button className="primary-button" onClick={() => { resetTransactionForm(); setShowTransactionForm((value) => !value); }}><Plus size={16} /> Add transaction</button></div>
            {showTransactionForm && <form className="transaction-form panel" onSubmit={handleCreateTransaction}>
              <div className="form-title"><h3>{editingTransactionId ? "Edit transaction" : "New transaction"}</h3><button type="button" className="icon-button" onClick={() => { setShowTransactionForm(false); resetTransactionForm(); }}><X size={16} /></button></div>
              <div className="form-grid">
                <div><label>Type</label><select value={txKind} onChange={(event) => setTxKind(event.target.value as "income" | "expense")}><option value="income">Income</option><option value="expense">Expense</option></select></div>
                <div><label>Amount ({currency})</label><input type="number" min="0.01" step="0.01" value={txAmount} onChange={(event) => setTxAmount(event.target.value)} placeholder="0.00" required /></div>
                <div><label>Date</label><input type="date" value={txDate} onChange={(event) => setTxDate(event.target.value)} required /></div>
                <div><label>Category</label><input value={txCategory} onChange={(event) => setTxCategory(event.target.value)} placeholder="e.g. Materials, Sales" required /></div>
                <div className="form-span"><label>Description (optional)</label><input value={txDescription} onChange={(event) => setTxDescription(event.target.value)} placeholder="Add a short note" /></div>
              </div>
              <div className="form-actions"><button type="button" className="subtle-button" onClick={() => { setShowTransactionForm(false); resetTransactionForm(); }}>Cancel</button><button className="primary-button" disabled={savingTransaction}>{savingTransaction ? "Saving…" : editingTransactionId ? "Save changes" : "Save transaction"}</button></div>
            </form>}
            <section className="panel data-panel">
              <div className="table-toolbar">
                <div className="table-search"><Search size={15} /><input value={txSearch} onChange={(event) => setTxSearch(event.target.value)} placeholder="Search description or category" aria-label="Search transactions" /></div>
                <select className="filter-select" value={txKindFilter} onChange={(event) => setTxKindFilter(event.target.value as "all" | "income" | "expense")} aria-label="Filter transaction type"><option value="all">All transactions</option><option value="income">Income only</option><option value="expense">Expenses only</option></select>
                <span className="result-count">{filteredTransactions.length} of {transactions.length}</span>
              </div>
              {filteredTransactions.length ? <div className="table-wrap"><table><thead><tr><th>DESCRIPTION</th><th>TYPE</th><th>CATEGORY</th><th>DATE</th><th className="align-right">AMOUNT</th><th className="align-right">ACTIONS</th></tr></thead><tbody>{filteredTransactions.map((item) => <tr key={item.id}>
                <td><strong>{item.description || "—"}</strong>{item.reference && <small className="transaction-reference">Ref: {item.reference}</small>}</td>
                <td><span className={item.kind === "income" ? "type-pill income" : "type-pill expense"}>{item.kind}</span></td>
                <td>{item.category || "—"}</td>
                <td>{new Date(item.transaction_date + "T00:00:00").toLocaleDateString("en-IN")}</td>
                <td className={(item.kind === "income" ? "amount-positive" : "amount-negative") + " align-right"}>{item.kind === "income" ? "+" : "−"}{money(Number(item.amount), currency)}</td>
                <td className="align-right"><div className="row-actions"><button className="row-action" title="Edit transaction" aria-label="Edit transaction" onClick={() => startEditingTransaction(item)}><Pencil size={14} /></button><button className="row-action danger" title="Delete transaction" aria-label="Delete transaction" disabled={deletingTransactionId === item.id} onClick={() => void handleDeleteTransaction(item)}><Trash2 size={14} /></button></div></td>
              </tr>)}</tbody></table></div> : transactions.length ? <EmptyState title="No matching transactions" copy="Try a different search term or transaction type." /> : <EmptyState title="Your transaction list is empty" copy="Start with a real income or expense. Invoices and expected payments belong in receivables and payables, not here." action="Add first transaction" onAction={() => { resetTransactionForm(); setShowTransactionForm(true); }} />}
            </section>
          </>}
          {page === "Receivables & Payables" && !loadingData && <><div className="section-intro"><div><h2>Money owed to and by your business</h2><p>Track invoices separately from money already received or paid.</p></div><button className="primary-button" onClick={() => { resetInvoiceForm(); setShowInvoiceForm((value) => !value); }}><Plus size={16} /> Add invoice or bill</button></div><div className="metric-grid two-metrics"><MetricCard label="Outstanding receivables" value={money(metrics.receivable, currency)} note="Expected from customers" icon={<ArrowDownLeft size={18} />} tone="green" /><MetricCard label="Outstanding payables" value={money(metrics.payable, currency)} note="Due to suppliers and others" icon={<ArrowUpRight size={18} />} tone="amber" /></div>
            {showInvoiceForm && <form className="transaction-form panel" onSubmit={handleSaveInvoice}>
              <div className="form-title"><h3>{editingInvoiceId ? "Edit invoice or bill" : "New invoice or bill"}</h3><button type="button" className="icon-button" onClick={() => { setShowInvoiceForm(false); resetInvoiceForm(); }}><X size={16} /></button></div>
              <div className="form-grid">
                <div><label>Record type</label><select value={invoiceKind} onChange={(event) => setInvoiceKind(event.target.value as "receivable" | "payable")}><option value="receivable">Customer invoice — money owed to you</option><option value="payable">Supplier bill — money you owe</option></select></div>
                <div><label>Customer / supplier name</label><input value={invoiceParty} onChange={(event) => setInvoiceParty(event.target.value)} placeholder="Business or person name" required /></div>
                <div><label>Invoice / bill number (optional)</label><input value={invoiceNumber} onChange={(event) => setInvoiceNumber(event.target.value)} placeholder="e.g. INV-001" /></div>
                <div><label>Total amount ({currency})</label><input type="number" min="0.01" step="0.01" value={invoiceAmount} onChange={(event) => setInvoiceAmount(event.target.value)} placeholder="0.00" required /></div>
                <div><label>Amount already paid ({currency})</label><input type="number" min="0" step="0.01" value={invoicePaid} onChange={(event) => setInvoicePaid(event.target.value)} placeholder="0.00" /></div>
                <div><label>Issue date</label><input type="date" value={invoiceIssueDate} onChange={(event) => setInvoiceIssueDate(event.target.value)} /></div>
                <div><label>Due date</label><input type="date" value={invoiceDueDate} onChange={(event) => setInvoiceDueDate(event.target.value)} /></div>
              </div>
              <p className="form-note">The outstanding balance is total amount minus amount already paid. This is not counted as available cash.</p>
              <div className="form-actions"><button type="button" className="subtle-button" onClick={() => { setShowInvoiceForm(false); resetInvoiceForm(); }}>Cancel</button><button className="primary-button" disabled={savingInvoice}>{savingInvoice ? "Saving…" : editingInvoiceId ? "Save changes" : "Save invoice"}</button></div>
            </form>}
            <section className="panel data-panel"><div className="panel-heading"><div><h3>Invoices and bills</h3><p>Outstanding amounts are calculated as invoice amount less amount paid.</p></div></div>{invoices.length ? <div className="table-wrap"><table><thead><tr><th>PARTY</th><th>REFERENCE</th><th>TYPE</th><th>DUE DATE</th><th>STATUS</th><th className="align-right">TOTAL</th><th className="align-right">BALANCE</th><th className="align-right">ACTIONS</th></tr></thead><tbody>{invoices.map((item) => <tr key={item.id}><td><strong>{item.counterparty_name || "—"}</strong></td><td>{item.invoice_number || "—"}</td><td><span className={item.kind === "receivable" ? "type-pill income" : "type-pill expense"}>{item.kind}</span></td><td>{item.due_date || "—"}</td><td><span className="status-pill">{item.status.replace("_", " ")}</span></td><td className="align-right">{money(Number(item.amount), currency)}</td><td className="align-right"><strong>{money(Number(item.amount) - Number(item.amount_paid), currency)}</strong></td><td className="align-right"><div className="row-actions"><button className="row-action" title="Edit invoice" aria-label="Edit invoice" onClick={() => startEditingInvoice(item)}><Pencil size={14} /></button><button className="row-action danger" title="Delete invoice" aria-label="Delete invoice" disabled={deletingTransactionId === item.id} onClick={() => void handleDeleteInvoice(item)}><Trash2 size={14} /></button></div></td></tr>)}</tbody></table></div> : <EmptyState title="No invoices or bills yet" copy="Add a customer invoice or supplier bill to start tracking what is owed." action="Add first invoice" onAction={() => { resetInvoiceForm(); setShowInvoiceForm(true); }} />}</section></>}
          {page === "Loans & Liabilities" && !loadingData && <section className="panel data-panel"><div className="panel-heading"><div><h3>Loans and liabilities</h3><p>Outstanding principal is separate from future instalments and interest.</p></div></div>{loans.length ? <div className="table-wrap"><table><thead><tr><th>LENDER</th><th>LOAN</th><th>RATE</th><th>STATUS</th><th className="align-right">OUTSTANDING PRINCIPAL</th></tr></thead><tbody>{loans.map((item) => <tr key={item.id}><td><strong>{item.lender_name}</strong></td><td>{item.loan_name || "—"}</td><td>{Number(item.annual_interest_rate)}%</td><td><span className="status-pill">{item.status}</span></td><td className="align-right"><strong>{money(Number(item.outstanding_principal), currency)}</strong></td></tr>)}</tbody></table></div> : <EmptyState title="No loans recorded" copy="Add loans when we build the loan entry workflow. We will keep principal, interest and repayments distinct." />}</section>}
          {page === "Projects" && !loadingData && <section className="panel data-panel"><div className="panel-heading"><div><h3>Projects and contracts</h3><p>Track project value and delivery status without mixing it with cash received.</p></div></div>{projects.length ? <div className="table-wrap"><table><thead><tr><th>PROJECT</th><th>CUSTOMER</th><th>STATUS</th><th>EXPECTED END</th><th className="align-right">CONTRACT VALUE</th></tr></thead><tbody>{projects.map((item) => <tr key={item.id}><td><strong>{item.name}</strong></td><td>{item.customer_name || "—"}</td><td><span className="status-pill">{item.status.replace("_", " ")}</span></td><td>{item.expected_end_date || "—"}</td><td className="align-right"><strong>{money(Number(item.contract_value), currency)}</strong></td></tr>)}</tbody></table></div> : <EmptyState title="No projects added" copy="Projects are optional. Add them when you need to track contract value, customers and expected completion." />}</section>}
          {page === "Cash Flow" && !loadingData && <><div className="section-intro"><div><h2>Cash flow clarity</h2><p>Recorded money movement and outstanding commitments, kept separate.</p></div></div><div className="metric-grid three-metrics"><MetricCard label="Recorded net movement" value={money(metrics.net, currency)} note="Income less expenses recorded" icon={<Activity size={18} />} tone="blue" /><MetricCard label="Receivables not yet collected" value={money(metrics.receivable, currency)} note="Not available bank cash" icon={<ArrowDownLeft size={18} />} tone="green" /><MetricCard label="Payables not yet paid" value={money(metrics.payable, currency)} note="Outstanding commitments" icon={<ArrowUpRight size={18} />} tone="amber" /></div><div className="notice-card"><Wallet size={19} /><div><strong>Actual bank balance is not connected yet</strong><p>businessFA currently shows recorded transactions and pending invoices. It will not label expected payments as cash on hand. We can add bank balance entry and cash-flow forecasting in the next stage.</p></div></div></>}
          {page === "Reports" && !loadingData && <section className="panel empty-module"><FileText size={25} /><h3>Reports are coming next</h3><p>We'll build downloadable summaries once the transaction and invoice workflows are in place.</p></section>}
          {page === "Settings" && !loadingData && <section className="panel settings-panel"><p className="eyebrow">BUSINESS PROFILE</p><h3>{selectedBusiness?.name}</h3><div className="settings-row"><span>Base currency</span><strong>{currency}</strong></div><div className="settings-row"><span>Your workspace role</span><strong>{selectedBusiness?.role}</strong></div><div className="settings-row"><span>Signed in as</span><strong>{session.user.email}</strong></div><div className="settings-row"><span>Business ID</span><code>{selectedBusinessId}</code></div><p className="snapshot-footnote">Keep your business data private. Workspace access is controlled by database membership and row-level security.</p></section>}
        </div>
        <footer className="main-footer">businessFA <span>·</span> Financial clarity for every business</footer>
      </main>
      {workspaces.length > 1 && <div className="workspace-picker"><label htmlFor="businessPicker">Switch business</label><select id="businessPicker" value={selectedBusinessId} onChange={(event) => setSelectedBusinessId(event.target.value)}>{workspaces.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></div>}
    </div>
  );
}

function MetricCard({ label, value, note, icon, tone }: { label: string; value: string; note: string; icon: React.ReactNode; tone: string }) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><span className={"metric-icon " + tone}>{icon}</span></div><strong className="metric-value">{value}</strong><p>{note}</p></article>;
}
function SnapshotRow({ label, value }: { label: string; value: string }) { return <div className="snapshot-row"><span>{label}</span><strong>{value}</strong></div>; }
function EmptyState({ title, copy, action, onAction }: { title: string; copy: string; action?: string; onAction?: () => void }) {
  return <div className="empty-state"><div className="empty-icon"><Search size={19} /></div><h4>{title}</h4><p>{copy}</p>{action && onAction && <button className="subtle-button" onClick={onAction}>{action}</button>}</div>;
}
export default App;
