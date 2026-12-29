
function App() {
  return (
    <div className="app">
      <aside className="sidebar">
        <h2>ClearLedger</h2>
        <p>Financial Intelligence</p>
        <nav>
          <p>Overview</p>
          <p>Projects</p>
          <p>Transactions</p>
          <p>Receivables & Payables</p>
          <p>Loans & Liabilities</p>
          <p>Cash Flow</p>
          <p>AI Advisor</p>
          <p>Reports</p>
        </nav>
      </aside>

      <main className="dashboard">
        <h1>Business Overview</h1>
        <p>Welcome to your financial intelligence dashboard.</p>

        <section className="cards">
          <div className="card">
            <p>Available Cash</p>
            <h2>₹8,50,000</h2>
          </div>
          <div className="card">
            <p>Expected Receivables</p>
            <h2>₹4,20,000</h2>
          </div>
          <div className="card">
            <p>Outstanding Loans</p>
            <h2>₹12,00,000</h2>
          </div>
          <div className="card">
            <p>Upcoming Payments</p>
            <h2>₹1,80,000</h2>
          </div>
        </section>

        <section className="card">
          <h2>Financial Intelligence</h2>
          <p>Your business financial overview will appear here.</p>
        </section>
      </main>
    </div>
  );
}

export default App;
