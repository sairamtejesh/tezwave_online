import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, HashRouter } from "react-router-dom";

import App from "./App.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import "./styles.css";

document.documentElement.removeAttribute("data-theme");
document.documentElement.style.colorScheme = "light";
localStorage.removeItem("tezwave_theme");

const appTree = (
  <AuthProvider>
    <App />
  </AuthProvider>
);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    {window.location.protocol === "file:" ? (
      <HashRouter>{appTree}</HashRouter>
    ) : (
      <BrowserRouter>{appTree}</BrowserRouter>
    )}
  </React.StrictMode>
);
