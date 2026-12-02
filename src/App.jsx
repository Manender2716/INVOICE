import { useEffect, useState } from "react";

import { requestJson } from "./utils/api";

import PublicSite from "./pages/public/PublicSite";
import LoginPage from "./pages/LoginPage";
import Dashboard from "./pages/Dashboard";
import SupplierPreflight from "./pages/SupplierPreflight";
import InvoicesPage from "./pages/InvoicesPage";
import ReviewPage from "./pages/ReviewPage";
import VendorsPage from "./pages/VendorsPage";
import SettingsPage from "./pages/SettingsPage";
import PurchaseOrdersPage from "./pages/PurchaseOrdersPage";
import GstReconciliationPage from "./pages/GstReconciliationPage";
import ReportsPage from "./pages/ReportsPage";

import Sidebar from "./components/Sidebar";
import Topbar from "./components/Topbar";
import UploadModal from "./modals/UploadModal";

const DEFAULT_SETTINGS = {
  companyName: "", companyGstin: "", paymentTermsDays: 30, requireCleanApproval: false, highValueThreshold: 0,
};

// Settings are optional for the app to work: fall back to defaults if they can't be loaded.
const loadSettings = () =>
  requestJson("/api/settings").then((data) => data.settings).catch(() => null);

function App() {
  const [screen, setScreen] = useState("landing");
  const [view, setView] = useState("dashboard");

  const [showUpload, setShowUpload] = useState(false);
  const [reviewInvoice, setReviewInvoice] = useState(null);

  const [currentUser, setCurrentUser] = useState(null);
  const [invoices, setInvoices] = useState([]);

  const [authChecking, setAuthChecking] = useState(true);
  const [aiStatus, setAiStatus] = useState({ aiExtraction: false, aiProvider: null });
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  // Filter/search to open the Invoices page with (from the top-bar search and alerts).
  const [invoiceView, setInvoiceView] = useState({ filter: "All", query: "", nonce: 0 });

  // Public pages set their own titles; reset it inside the app and on the login screen.
  useEffect(() => {
    if (screen !== "landing") document.title = "LedgerAI";
  }, [screen]);

  const [loginMode, setLoginMode] = useState("register");
  const [pendingView, setPendingView] = useState("dashboard");

  useEffect(() => {
    let active = true;

    requestJson("/api/config")
      .then((config) => active && setAiStatus(config))
      .catch(() => {});

    requestJson("/api/auth/me")
      .then(async ({ user }) => {
        if (!user) return;

        const [result, saved] = await Promise.all([
          requestJson("/api/invoices"),
          loadSettings(),
        ]);

        if (active) {
          setCurrentUser(user);
          setInvoices(result.invoices);
          if (saved) setSettings(saved);
          setScreen("app");
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) {
          setAuthChecking(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const handleAuth = async (
    email,
    password,
    mode
  ) => {
    const { user } = await requestJson(
      `/api/auth/${mode}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
        }),
      }
    );

    setCurrentUser(user);
    setView(pendingView);
    setScreen("app");

    // Already signed in; a failure loading data must not send the user back to the login form.
    const [result, saved] = await Promise.all([
      requestJson("/api/invoices").catch(() => ({ invoices: [] })),
      loadSettings(),
    ]);
    setInvoices(result.invoices);
    if (saved) setSettings(saved);
  };

  const handleSignOut = async () => {
    try {
      await requestJson("/api/auth/logout", {
        method: "POST",
      });
    } finally {
      setCurrentUser(null);
      setInvoices([]);
      setSettings(DEFAULT_SETTINGS);
      setReviewInvoice(null);
      setScreen("landing");
    }
  };

  const openReview = (invoice) => {
    setReviewInvoice(invoice);
    setView("review");
  };

  const handleUpload = async (details, file) => {
    const body = new FormData();

    Object.entries(details).forEach(
      ([key, value]) => {
        body.append(key, value);
      }
    );

    body.append("invoice", file);

    const { invoice } = await requestJson(
      "/api/invoices",
      {
        method: "POST",
        body,
      }
    );

    setInvoices((current) => [
      invoice,
      ...current,
    ]);

    setReviewInvoice(invoice);
    setShowUpload(false);
    setView("review");
  };

  // PO changes and status changes re-check other open invoices on the server, so reload the list.
  const refreshInvoices = async () => {
    const result = await requestJson("/api/invoices");
    setInvoices(result.invoices);
    return result.invoices;
  };

  const handleStatusChange = async (invoiceId, status) => {
    const { invoice } = await requestJson(
      `/api/invoices/${invoiceId}/status`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      }
    );

    setReviewInvoice(invoice);
    await refreshInvoices();
  };

  const handleEdit = async (invoiceId, fields) => {
    const { invoice } = await requestJson(`/api/invoices/${invoiceId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(fields),
    });
    setReviewInvoice(invoice);
    // Other open invoices may have been re-checked (duplicates, PO balances).
    await refreshInvoices();
  };

  const handleDelete = async (invoiceId, reason) => {
    await requestJson(`/api/invoices/${invoiceId}`, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    changeView("invoices"); // also clears any search left on the Invoices page
    await refreshInvoices();
  };

  const changeView = (nextView) => {
    setView(nextView);
    if (nextView === "invoices") setInvoiceView((current) => ({ filter: "All", query: "", nonce: current.nonce + 1 }));

    if (nextView !== "review") {
      setReviewInvoice(null);
    }
  };

  if (authChecking) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading LedgerAI...
      </main>
    );
  }

  if (screen === "landing") {
    return (
      <PublicSite
        goApp={() => {
          setLoginMode("register");
          setPendingView("dashboard");
          setScreen("login");
        }}
        goSupplier={() => {
          setLoginMode("register");
          setPendingView("supplier portal");
          setScreen("login");
        }}
        goLogin={() => {
          setLoginMode("login");
          setPendingView("dashboard");
          setScreen("login");
        }}
      />
    );
  }

  if (screen === "login") {
    return (
      <LoginPage
        onSignIn={handleAuth}
        initialMode={loginMode}
        onBack={() => setScreen("landing")}
      />
    );
  }

  const titles = {
    dashboard: "Overview",
    invoices: "Invoices",
    "supplier portal": "Supplier portal",
    review: "Invoice Review",
    vendors: "Vendors",
    "purchase orders": "Purchase Orders",
    reports: "Reports",
    "gst reconciliation": "GST Reconciliation",
    settings: "Settings",
  };

  return (
    <div className="h-screen flex bg-slate-50">
      <Sidebar
        view={view}
        setView={changeView}
        currentUser={currentUser}
        companyName={settings.companyName}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Topbar
          title={titles[view] || "Overview"}
          onSignOut={handleSignOut}
          currentUser={currentUser}
          invoices={invoices}
          onOpenInvoice={openReview}
          onShowInvoices={(filter, query) => {
            setInvoiceView((current) => ({ filter, query, nonce: current.nonce + 1 }));
            setView("invoices");
          }}
        />

        <div className="flex-1 overflow-y-auto">
          {view === "dashboard" && (
            <Dashboard
              invoices={invoices}
              openReview={openReview}
              termsDays={settings.paymentTermsDays}
            />
          )}

          {view === "invoices" && (
            <InvoicesPage
              key={invoiceView.nonce}
              initialFilter={invoiceView.filter}
              initialQuery={invoiceView.query}
              invoices={invoices}
              openReview={openReview}
              openUpload={() => setShowUpload(true)}
            />
          )}

          {view === "supplier portal" && (
            <SupplierPreflight />
          )}

          {view === "review" && (
            <ReviewPage
              invoice={reviewInvoice}
              back={() => changeView("invoices")}
              onStatusChange={handleStatusChange}
              onEdit={handleEdit}
              onDelete={handleDelete}
              settings={settings}
            />
          )}

          {view === "vendors" && (
            <VendorsPage invoices={invoices} />
          )}

          {view === "settings" && (
            <SettingsPage
              settings={settings}
              currentUser={currentUser}
              aiStatus={aiStatus}
              invoiceIds={new Set(invoices.map((invoice) => invoice.id))}
              onOpenInvoice={(invoiceId) => {
                const invoice = invoices.find((candidate) => candidate.id === invoiceId);
                if (invoice) openReview(invoice);
              }}
              onSaved={async (saved) => {
                setSettings(saved);
                // Terms and checks changed server-side; reload invoices.
                await refreshInvoices();
              }}
            />
          )}

          {view === "purchase orders" && (
            <PurchaseOrdersPage
              onChanged={() => refreshInvoices().catch(() => {})}
            />
          )}

          {view === "reports" && (
            <ReportsPage invoices={invoices} />
          )}

          {view === "gst reconciliation" && (
            <GstReconciliationPage invoices={invoices} openReview={openReview} />
          )}
        </div>
      </div>

      {showUpload && (
        <UploadModal
          onClose={() => setShowUpload(false)}
          onUpload={handleUpload}
          aiEnabled={aiStatus.aiExtraction}
        />
      )}
    </div>
  );
}

export default App;
