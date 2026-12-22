import { createRoot } from "react-dom/client";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/geist-mono/wght.css";
import { App } from "./app/App";
import "./styles.css";
import "./app/workspace/workspace.css";

createRoot(document.getElementById("root")!).render(
  <App />,
);
