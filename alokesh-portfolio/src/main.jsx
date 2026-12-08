import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles.css";
import "./festival-layout.css";
import "./festival-themes.css";
import "./festival-theme-details.css";
import "./assistant.css";
import "./leisure.css";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
