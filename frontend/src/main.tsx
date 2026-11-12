import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import { registerServiceWorker } from "./lib/pwa";
import { applyTheme } from "./lib/theme";
import { preloadPages, wakeServer } from "./lib/warmup";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/pages.css";

applyTheme(); // before the first paint, so dark mode does not flash
registerServiceWorker(); // installable app + offline shell (production build only)
void wakeServer();       // wake the server now, while the first screen is shown
window.addEventListener("load", preloadPages);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
