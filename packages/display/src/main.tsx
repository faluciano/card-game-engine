import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import "./styles.css";

// StrictMode is safe here: useRelayDisplayHost opens the relay socket in an
// effect and stops it on cleanup, so the dev double-mount ends the first room
// cleanly instead of leaking a second connection.
const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
