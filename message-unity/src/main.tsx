import { createRoot } from "react-dom/client";
import "./lib/apiClient"; // side effect: attaches auth + tenant headers to every API call
import App from "./App.tsx";
import "./index.css";

createRoot(document.getElementById("root")!).render(<App />);
