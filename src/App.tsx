import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./lib/supabase";

type Workspace = { id: string; name: string; currency_code: string; role: string };

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [signingIn, setSigningIn] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [businessName, setBusinessName] = useState("");
  const [currency, setCurrency] = useState("INR");
  const [creating, setCreating] = useState(false);
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);

  const loadWorkspaces = useCallback(async (userId: string) => {
    setLoadingWorkspaces(true);
    const { data, error } = await supabase
      .from("business_members")
      .select("role, businesses(id, name, currency_code)")
      .eq("user_id", userId);

    if (error) {
      setErrorMessage(error.message);
      setWorkspaces([]);
    } else {
      const rows = (data ?? []).flatMap((row: any) => {
        const business = Array.isArray(row.businesses) ? row.businesses[0] : row.businesses;
        return business ? [{ ...business, role: row.role }] : [];
      });
      setWorkspaces(rows);
    }
    setLoadingWorkspaces(false);
  }, []);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) setErrorMessage(error.message);
      setSession(data.session);
      setLoading(false);
      if (data.session?.user) void loadWorkspaces(data.session.user.id);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
      if (nextSession?.user) void loadWorkspaces(nextSession.user.id);
      else setWorkspaces([]);
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, [loadWorkspaces]);

  async function handleGoogleSignIn() {
    setSigningIn(true);
    setErrorMessage("");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) {
      setErrorMessage(error.message);
      setSigningIn(false);
    }
  }

  async function handleCreateBusiness(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setCreating(true);
    const { data, error } = await supabase.rpc("create_business_workspace", {
      p_name: businessName.trim(),
      p_currency_code: currency,
    });
    if (error) {
      setErrorMessage(error.message);
    } else if (session?.user) {
      await loadWorkspaces(session.user.id);
      setBusinessName("");
    }
    setCreating(false);
  }

  async function handleSignOut() {
    setErrorMessage("");
    const { error } = await supabase.auth.signOut();
    if (error) setErrorMessage(error.message);
  }

  if (loading) return <main className="loading-screen"><div className="loader" /><p>Loading businessFA…</p></main>;

  if (session) {
    const user = session.user;
    const displayName = user.user_metadata?.full_name || user.user_metadata?.name || user.email?.split("@")[0] || "there";
    return (
      <main className="signed-in-screen">
        <header className="topbar">
          <a className="brand" href="/"><span className="brand-mark">b</span>businessFA</a>
          <button className="text-button" onClick={handleSignOut}>Sign out</button>
        </header>
        <section className="onboarding-panel">
          <p className="eyebrow">BUSINESS FINANCIAL INTELLIGENCE</p>
          <h1>{workspaces.length ? "Your business workspaces" : "Set up your business"}</h1>
          <p className="welcome-copy">Welcome, {displayName}. {workspaces.length ? "Choose a workspace to continue." : "Create a workspace to start organizing your business finances."}</p>

          {loadingWorkspaces ? <div className="loading-inline"><div className="loader" /> Loading your workspaces…</div> : (
            <>
              {workspaces.map((workspace) => (
                <article className="workspace-card" key={workspace.id}>
                  <div className="workspace-icon">▦</div>
                  <div className="workspace-details"><strong>{workspace.name}</strong><span>{workspace.currency_code} · {workspace.role}</span></div>
                  <span className="connected-label">Created</span>
                </article>
              ))}
              <div className="setup-card">
                <p className="eyebrow">{workspaces.length ? "ADD ANOTHER WORKSPACE" : "GET STARTED"}</p>
                <h2>{workspaces.length ? "Create another business" : "Create your business workspace"}</h2>
                <p className="form-help">You can manage multiple businesses separately under one account.</p>
                <form onSubmit={handleCreateBusiness}>
                  <label htmlFor="businessName">Business name</label>
                  <input id="businessName" value={businessName} onChange={(e) => setBusinessName(e.target.value)} placeholder="e.g. Acme Enterprises" minLength={2} maxLength={100} required />
                  <label htmlFor="currency">Base currency</label>
                  <select id="currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                    <option value="INR">INR — Indian Rupee (₹)</option>
                    <option value="USD">USD — US Dollar ($)</option>
                    <option value="EUR">EUR — Euro (€)</option>
                    <option value="GBP">GBP — British Pound (£)</option>
                    <option value="AED">AED — UAE Dirham</option>
                    <option value="SGD">SGD — Singapore Dollar</option>
                    <option value="CAD">CAD — Canadian Dollar</option>
                    <option value="AUD">AUD — Australian Dollar</option>
                  </select>
                  <button className="create-button" type="submit" disabled={creating || businessName.trim().length < 2}>
                    {creating ? "Creating workspace…" : "Create workspace"}
                  </button>
                </form>
              </div>
            </>
          )}
          {errorMessage && <p className="error-message">{errorMessage}</p>}
        </section>
      </main>
    );
  }

  return (
    <main className="auth-layout">
      <section className="brand-panel">
        <div className="brand"><span className="brand-mark">b</span>businessFA</div>
        <div className="brand-message">
          <p className="eyebrow">BUSINESS FINANCIAL INTELLIGENCE</p>
          <h1>See the full picture.<br /><span>Make better decisions.</span></h1>
          <p>Understand your cash flow, commitments and financial position — all in one place.</p>
        </div>
        <p className="panel-footer">Clarity for every business.</p>
      </section>
      <section className="auth-panel">
        <div className="auth-content">
          <p className="eyebrow">WELCOME TO BUSINESSFA</p>
          <h2>Sign in to your workspace</h2>
          <p className="auth-description">Use your Google account to continue.</p>
          <button className="google-button" onClick={handleGoogleSignIn} disabled={signingIn}>
            <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.76 7.18l7.73 6C44.42 37.98 46.98 31.88 46.98 24.55Z"/><path fill="#FBBC05" d="M10.53 28.59A14.4 14.4 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.2A23.9 23.9 0 0 0 0 24c0 3.87.93 7.54 2.56 10.78l7.97-6.19Z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.14 1.45-4.88 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/></svg>
            {signingIn ? "Connecting to Google…" : "Continue with Google"}
          </button>
          {errorMessage && <p className="error-message">{errorMessage}</p>}
          <p className="terms-copy">By continuing, you agree to use businessFA responsibly and keep your account secure.</p>
        </div>
        <p className="copyright">© {new Date().getFullYear()} businessFA</p>
      </section>
    </main>
  );
}
export default App;
