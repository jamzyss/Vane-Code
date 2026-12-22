import { createRoot } from "react-dom/client";
import { App } from "./app/App";
import "./styles.css";
import "./app/workspace/workspace.css";

createRoot(document.getElementById("root")!).render(
  <App />,
);
