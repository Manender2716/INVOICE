import { useState } from "react";
import { Logo } from "./public/PublicLayout";

export default function LoginPage({ onSignIn, onBack, initialMode, notice: initialNotice = "", defaultEmail = "" }) {
  const [email, setEmail] = useState(defaultEmail);
  const [info, setInfo] = useState(initialNotice);
  const [remember, setRemember] = useState(true);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState("");
  const [mode, setMode] = useState(initialMode);
  const [submitting, setSubmitting] = useState(false);
  const [showReset, setShowReset] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setNotice("");
    setInfo("");
    try {
      await onSignIn(email, password, mode, remember);
    } catch (error) {
      setNotice(error.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="ledger min-h-screen flex flex-col">
      <header className="h-16 border-b border-ruling flex items-center justify-between px-6">
        <div className="flex items-center gap-2 font-bold text-lg">
          <Logo />LedgerAI
        </div>
        <button
          onClick={onBack}
          className="text-sm text-ink-soft hover:text-ink"
        >
          Back to home
        </button>
      </header>
      <div className="flex-1 flex items-center justify-center px-4 py-10">
        <section className="w-full max-w-md">
          <div className="sheet p-6 sm:p-8">
            <h1 className="text-3xl font-extrabold tracking-[-0.02em]">
              {mode === "register" ? "Create your account" : "Welcome back"}
            </h1>
            <p className="text-sm text-ink-soft mt-2">
              {mode === "register"
                ? "Create an account to manage and review invoices."
                : "Sign in to review invoices and track their status."}
            </p>
            {info && (
              <p role="status" className="mt-5 text-sm bg-rule/5 border border-rule/30 text-rule rounded-md px-3 py-2">
                {info}
              </p>
            )}
            <form className="mt-6 space-y-4" onSubmit={submit}>
              <label className="block text-sm font-medium text-ink">
                Work email
                <input
                  type="email"
                  autoComplete="username"
                  autoFocus={!defaultEmail}
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@company.com"
                  className="mt-1.5 w-full border border-ink/25 rounded-md px-3 py-2.5 text-sm outline-none focus:border-stamp focus:ring-2 focus:ring-stamp/15"
                />
              </label>
              <label className="block text-sm font-medium text-ink">
                Password
                <div className="relative mt-1.5">
                  <input
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      mode === "register" ? "new-password" : "current-password"
                    }
                    minLength={mode === "register" ? 10 : undefined}
                    maxLength={256}
                    required
                    value={password}
                    autoFocus={Boolean(defaultEmail)}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder={
                      mode === "register"
                        ? "At least 10 characters"
                        : "Enter your password"
                    }
                    className="w-full border border-ink/25 rounded-md px-3 py-2.5 pr-16 text-sm outline-none focus:border-stamp focus:ring-2 focus:ring-stamp/15"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute inset-y-0 right-3 text-xs font-medium text-ink-soft hover:text-ink"
                  >
                    {showPassword ? "Hide" : "Show"}
                  </button>
                </div>
              </label>
              {mode === "login" && (
                <div className="-mt-2 text-right">
                  <button type="button" onClick={() => setShowReset((value) => !value)} aria-expanded={showReset}
                    className="text-xs font-medium text-stamp hover:text-stamp-deep">
                    Forgot password?
                  </button>
                  {showReset && (
                    <p className="mt-2 text-left text-xs leading-5 text-ink-soft bg-paper border border-ruling rounded-md p-3">
                      Ask whoever runs your LedgerAI server to reset it. They run{" "}
                      <code className="bg-white border border-ruling rounded px-1">npm run reset-password -- you@company.com</code>{" "}
                      and give you a temporary password. Sign in with it, then change it in Settings → Account.
                    </p>
                  )}
                </div>
              )}
              <label className="flex items-start gap-2 text-sm text-ink">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(event) => setRemember(event.target.checked)}
                  className="mt-0.5 accent-[#5b3fa0]"
                />
                <span>
                  Keep me signed in
                  <span className="block text-xs text-ink-soft">
                    {remember
                      ? "For 7 days, renewed while you use it. Untick on a shared computer."
                      : "You'll be signed out when you close the browser."}
                  </span>
                </span>
              </label>
              {notice && (
                <p role="alert" className="text-sm text-margin">
                  {notice}
                </p>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="w-full bg-stamp text-white rounded-md py-2.5 text-[15px] font-semibold hover:bg-stamp-deep disabled:opacity-60"
              >
                {submitting
                  ? "Please wait..."
                  : mode === "register"
                    ? "Create account"
                    : "Sign in"}
              </button>
            </form>
            <p className="mt-5 border-t border-ruling pt-4 text-xs leading-5 text-ink-soft">
              Accounts are stored in the local database. Passwords are stored as
              salted hashes.
            </p>
          </div>
          <p className="text-center text-sm text-ink-soft mt-5">
            {mode === "register"
              ? "Already have an account?"
              : "New to LedgerAI?"}{" "}
            <button
              onClick={() => {
                setMode(mode === "register" ? "login" : "register");
                setNotice("");
                setInfo("");
                setShowReset(false);
              }}
              className="font-medium text-stamp hover:text-stamp-deep"
            >
              {mode === "register" ? "Sign in" : "Create an account"}
            </button>
          </p>
        </section>
      </div>
    </main>
  );
}