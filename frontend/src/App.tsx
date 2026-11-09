/* All pages and who can open them. */
import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";

import { AuthProvider } from "./auth/AuthProvider";
import { AppLayout, GuestOnly, IdleWarning, LanguageSync, RequireAuth } from "./auth/guards";
import { AppBanners } from "./components/AppBanners";
import { MaintenanceGate } from "./components/Maintenance";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { PageLoading, ToastProvider } from "./components/Feedback";
import { I18nProvider } from "./i18n/I18nProvider";
import Home from "./pages/app/Home";
import Send from "./pages/app/Send";
import Forgot from "./pages/Forgot";
import { PrivacyPolicy, Terms } from "./pages/Legal";
import Unlock from "./pages/Unlock";
import ResetLink from "./pages/ResetLink";
import Login from "./pages/Login";
import Welcome from "./pages/onboarding/Welcome";
import Splash from "./pages/Splash";

// The first screens a user sees are in the main file (fast first load).
// Every other screen is downloaded only when it is opened.
const Activity = lazy(() => import("./pages/app/Activity"));
const MyQr = lazy(() => import("./pages/app/MyQr"));
const PayAtShop = lazy(() => import("./pages/app/PayAtShop"));
const Collect = lazy(() => import("./pages/app/Collect"));
const Notifications = lazy(() => import("./pages/app/Notifications"));
const Scan = lazy(() => import("./pages/app/Scan"));
const Settings = lazy(() => import("./pages/app/Settings"));
const TxDetail = lazy(() => import("./pages/app/TxDetail"));
const Language = lazy(() => import("./pages/onboarding/Language"));
const Privacy = lazy(() => import("./pages/onboarding/Privacy"));
const RegisterFlow = lazy(() => import("./pages/register/RegisterFlow"));
const Admin = lazy(() => import("./pages/roles/Admin"));
const Agent = lazy(() => import("./pages/roles/Agent"));
const Airtime = lazy(() => import("./pages/services/Airtime"));
const Bills = lazy(() => import("./pages/services/Bills"));
const Reload = lazy(() => import("./pages/services/Reload"));
const Requests = lazy(() => import("./pages/services/Requests"));
const SplitBill = lazy(() => import("./pages/services/SplitBill"));
const SmsSimulator = lazy(() => import("./pages/SmsSimulator"));

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <LanguageSync />
            <IdleWarning />
            <div className="app-shell">
              <AppBanners />
              <MaintenanceGate />
              <ErrorBoundary>
              <Suspense fallback={<PageLoading />}>
                <Routes>
                  <Route path="/" element={<Splash />} />
                  <Route path="/sms" element={<SmsSimulator />} />
                  <Route path="/privacy-policy" element={<PrivacyPolicy />} />
                  <Route path="/terms" element={<Terms />} />

                  {/* visitors only */}
                  <Route element={<GuestOnly />}>
                    <Route path="/welcome" element={<Welcome />} />
                    <Route path="/language" element={<Language />} />
                    <Route path="/privacy" element={<Privacy />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/forgot" element={<Forgot />} />
                    <Route path="/unlock" element={<Unlock />} />
                    <Route path="/reset" element={<ResetLink />} />
                    <Route path="/register/*" element={<RegisterFlow />} />
                  </Route>

                  {/* customers and the owner (with bottom navigation) */}
                  <Route element={<RequireAuth roles={["customer", "admin"]} />}>
                    <Route element={<AppLayout />}>
                      <Route path="/home" element={<Home />} />
                      <Route path="/send" element={<Send />} />
                      <Route path="/scan" element={<Scan />} />
                      <Route path="/activity" element={<Activity />} />
                      <Route path="/receive" element={<MyQr />} />
                    </Route>
                    <Route path="/pay-shop" element={<PayAtShop />} />
                    <Route path="/collect" element={<Collect />} />
                    <Route path="/reload" element={<Reload />} />
                    <Route path="/bills" element={<Bills />} />
                    <Route path="/airtime" element={<Airtime />} />
                    <Route path="/requests" element={<Requests />} />
                    <Route path="/requests/split" element={<SplitBill />} />
                  </Route>

                  {/* every logged-in role */}
                  <Route element={<RequireAuth />}>
                    <Route path="/tx/:id" element={<TxDetail />} />
                    <Route path="/notifications" element={<Notifications />} />
                    <Route path="/settings" element={<Settings />} />
                  </Route>

                  <Route element={<RequireAuth roles={["agent"]} />}>
                    <Route path="/agent" element={<Agent />} />
                  </Route>
                  <Route element={<RequireAuth roles={["admin"]} />}>
                    <Route path="/admin" element={<Admin />} />
                  </Route>

                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
              </ErrorBoundary>
            </div>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </I18nProvider>
  );
}
