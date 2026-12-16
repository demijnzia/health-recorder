import React, { useEffect, useState } from "react";
import { Moon } from "lucide-react";
import { supabase } from "./supabaseClient";
import { T } from "./theme";

const inputStyle = {
  width: "100%", background: T.surfaceAlt, border: `1px solid ${T.border}`, borderRadius: 10,
  padding: "12px 14px", color: T.text, fontSize: 16, fontFamily: "Inter, sans-serif", marginTop: 6,
};

// Email + password rather than an email link: on iPhone, links open in Safari, not in the Home Screen app.
export default function AuthGate({ children }) {
  const [session, setSession] = useState(undefined);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (session) return children;
  const shell = { minHeight: "100vh", background: T.bg, color: T.text, fontFamily: "Inter, sans-serif", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 };
  if (session === undefined) return <div style={{ ...shell, color: T.muted }}>Loading your ledger…</div>;

  const signIn = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) setError(error.code === "invalid_credentials" ? "That email or password isn't right." : "Couldn't sign in. Check your connection and try again.");
    setBusy(false);
  };

  return (
    <div style={shell}>
      <form onSubmit={signIn} style={{ width: "100%", maxWidth: 340, display: "flex", flexDirection: "column", gap: 16 }}>
        <h1 style={{ fontFamily: "Fraunces, serif", fontWeight: 600, fontSize: 28, margin: "0 0 8px", display: "flex", alignItems: "center", gap: 10 }}>
          <Moon size={22} color={T.amber} />Nightly Ledger
        </h1>
        <label style={{ fontSize: 13, color: T.muted }}>Email
          <input style={inputStyle} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label style={{ fontSize: 13, color: T.muted }}>Password
          <input style={inputStyle} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <div role="alert" style={{ color: T.rose, fontSize: 14 }}>{error}</div>}
        <button disabled={busy} style={{ padding: "14px 0", borderRadius: 12, border: "none", background: T.amber, color: "#1A1300", fontFamily: "Fraunces, serif", fontWeight: 600, fontSize: 16, cursor: "pointer", opacity: busy ? 0.7 : 1 }}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </div>
  );
}
