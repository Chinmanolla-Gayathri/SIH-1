import React from "react";
import { ShieldAlert, UploadCloud, Bot, PanelRightClose, PanelRightOpen } from "lucide-react";
import { useGraph } from "../context/GraphContext.jsx";
import InspectorPanel from "./InspectorPanel.jsx";
import FIRUploadStudio from "./FIRUploadStudio.jsx";
import AICopilot from "./AICopilot.jsx";

const TABS = [
  { id: "inspector", label: "Inspector", icon: ShieldAlert },
  { id: "ingestion", label: "Ingestion", icon: UploadCloud },
  { id: "copilot", label: "Copilot", icon: Bot },
];

export default function RightDrawer() {
  const { state, dispatch } = useGraph();

  if (!state.drawerOpen) {
    return (
      <button
        onClick={() => dispatch({ type: "TOGGLE_DRAWER" })}
        className="w-10 shrink-0 h-full panel border-l border-slate-700/40 flex items-start justify-center pt-4 hover:bg-slate-800/40 transition-colors"
        title="Open panel"
      >
        <PanelRightOpen size={16} className="text-slate-400" />
      </button>
    );
  }

  return (
    <aside className="w-[380px] shrink-0 h-full panel border-l border-slate-700/40 flex flex-col overflow-hidden">
      <div className="flex items-center border-b border-slate-700/40 shrink-0">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = state.rightTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => dispatch({ type: "SET_RIGHT_TAB", payload: t.id })}
              className={`flex-1 flex items-center justify-center gap-1.5 py-3 text-[11px] mono-label border-b-2 transition-colors ${
                active
                  ? "border-cyanaccent text-cyanaccent"
                  : "border-transparent text-slate-500 hover:text-slate-300"
              }`}
            >
              <Icon size={13} />
              {t.label}
            </button>
          );
        })}
        <button
          onClick={() => dispatch({ type: "TOGGLE_DRAWER" })}
          className="px-3 py-3 text-slate-500 hover:text-slate-300 transition-colors"
          title="Collapse panel"
        >
          <PanelRightClose size={14} />
        </button>
      </div>

      <div className="flex-1 min-h-0">
        {state.rightTab === "inspector" && <InspectorPanel />}
        {state.rightTab === "ingestion" && <FIRUploadStudio />}
        {state.rightTab === "copilot" && <AICopilot />}
      </div>
    </aside>
  );
}
