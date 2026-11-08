/* All pages and who can open them. */
import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router";

import { AuthProvider } from "./auth/AuthProvider";
import { AppLayout, GuestOnly, IdleWarning, LanguageSync, RequireAuth } from "./auth/guards";
import { AppBanners } from "./components/AppBanners";
import { PageLoading, ToastProvider } from "./components/Feedback";
import { I18nProvider } from "./i18n/I18nProvider";
import Activity from "./pages/app/Activity";
import Home from "./pages/app/Home";
import MyQr from "./pages/app/MyQr";
import Notifications from "./pages/app/Notifications";
import Send from "./pages/app/Send";
import Settings from "./pages/app/Settings";
import TxDetail from "./pages/app/TxDetail";
import Login from "./pages/Login";
import Language from "./pages/onboarding/Language";
import Privacy from "./pages/onboarding/Privacy";
import Welcome from "./pages/onboarding/Welcome";
import RegisterFlow from "./pages/register/RegisterFlow";
import Admin from "./pages/roles/Admin";
import Agent from "./pages/roles/Agent";
import Airtime from "./pages/services/Airtime";
import Bills from "./pages/services/Bills";
import Reload from "./pages/services/Reload";
import Requests from "./pages/services/Requests";
import SplitBill from "./pages/services/SplitBill";
import SmsSimulator from "./pages/SmsSimulator";
import Splash from "./pages/Splash";

// The scanner loads the QR decoder, so it is loaded only when opened.
const Scan = lazy(() => import("./pages/app/Scan"));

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
              <Suspense fallback={<PageLoading />}>
                <Routes>
                  <Route path="/" element={<Splash />} />
                  <Route path="/sms" element={<SmsSimulator />} />

                  {/* visitors only */}
                  <Route element={<GuestOnly />}>
                    <Route path="/welcome" element={<Welcome />} />
                    <Route path="/language" element={<Language />} />
                    <Route path="/privacy" element={<Privacy />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/register/*" element={<RegisterFlow />} />
                  </Route>

                  {/* customers (with bottom navigation) */}
                  <Route element={<RequireAuth roles={["customer"]} />}>
                    <Route element={<AppLayout />}>
                      <Route path="/home" element={<Home />} />
                      <Route path="/send" element={<Send />} />
                      <Route path="/scan" element={<Scan />} />
                      <Route path="/activity" element={<Activity />} />
                      <Route path="/receive" element={<MyQr />} />
                    </Route>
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
            </div>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </I18nProvider>
  );
}
