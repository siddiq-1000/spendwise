import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource-variable/doto";
import "@fontsource-variable/inter";
import "@/index.css";
import "@/app.css";
import { App } from "@/App";

const root = document.getElementById("root");
if (!root) throw new Error("Spendwise could not find its application root.");
createRoot(root).render(<BrowserRouter><App /></BrowserRouter>);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
  });
}
