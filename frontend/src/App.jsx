import { useEffect } from "react";

import AppRoutes from "./routes/AppRoutes";

function App() {
  useEffect(() => {
    document.documentElement.removeAttribute("data-theme");
    document.documentElement.style.colorScheme = "light";
    localStorage.removeItem("tezwave_theme");
  }, []);

  return <AppRoutes />;
}

export default App;
