/* All pages and who can open them. */
import { BrowserRouter, Navigate, Route, Routes } from "react-router";

import { AuthProvider } from "./auth/AuthProvider";
import { AppLayout, GuestOnly, IdleWarning, LanguageSync, RequireAuth } from "./auth/guards";
import { ToastProvider } from "./components/Feedback";
import { I18nProvider } from "./i18n/I18nProvider";
import Placeholder from "./pages/Placeholder";
import Splash from "./pages/Splash";

export default function App() {
  return (
    <I18nProvider>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <LanguageSync />
            <IdleWarning />
            <div className="app-shell">
              <Routes>
                <Route path="/" element={<Splash />} />
                <Route path="/sms" element={<Placeholder title="SMS Simulator" />} />

                {/* visitors only */}
                <Route element={<GuestOnly />}>
                  <Route path="/welcome" element={<Placeholder title="Welcome" />} />
                  <Route path="/login" element={<Placeholder title="Login" />} />
                  <Route path="/register/*" element={<Placeholder title="Register" />} />
                </Route>

                {/* customers (with bottom navigation) */}
                <Route element={<RequireAuth roles={["customer"]} />}>
                  <Route element={<AppLayout />}>
                    <Route path="/home" element={<Placeholder title="Home" nav />} />
                    <Route path="/send" element={<Placeholder title="Transfer" nav />} />
                    <Route path="/scan" element={<Placeholder title="Scan" nav />} />
                    <Route path="/activity" element={<Placeholder title="Activity" nav />} />
                    <Route path="/receive" element={<Placeholder title="My QR" nav />} />
                  </Route>
                </Route>

                {/* every logged-in role */}
                <Route element={<RequireAuth />}>
                  <Route path="/notifications" element={<Placeholder title="Notifications" />} />
                  <Route path="/settings" element={<Placeholder title="Settings" />} />
                </Route>

                <Route element={<RequireAuth roles={["agent"]} />}>
                  <Route path="/agent" element={<Placeholder title="Agent" />} />
                </Route>
                <Route element={<RequireAuth roles={["admin"]} />}>
                  <Route path="/admin" element={<Placeholder title="Admin" />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </div>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </I18nProvider>
  );
}
