import React, { useRef } from "react";
import TopNavBar from "./components/TopNavBar.jsx";
import Sidebar from "./components/Sidebar.jsx";
import GraphCanvas from "./components/GraphCanvas.jsx";
import RightDrawer from "./components/RightDrawer.jsx";

export default function App() {
  const cyRef = useRef(null);

  return (
    <div className="h-screen w-screen flex flex-col bg-obsidian text-slate-200 overflow-hidden">
      <TopNavBar cyRef={cyRef} />
      <div className="flex flex-1 min-h-0">
        <Sidebar />
        <GraphCanvas cyRef={cyRef} />
        <RightDrawer />
      </div>
    </div>
  );
}
