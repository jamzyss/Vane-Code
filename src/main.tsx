import { createRoot } from "react-dom/client";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import { App } from "./app/App";
import "./styles.css";
import "./app/workspace/workspace.css";

createRoot(document.getElementById("root")!).render(
  <App />,
);
