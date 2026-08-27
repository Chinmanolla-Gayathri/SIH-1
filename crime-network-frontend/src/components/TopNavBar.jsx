import React, { useEffect, useState } from "react";
import { ShieldHalf, Activity, FileDown, Wifi, WifiOff, Table2 } from "lucide-react";
import { useGraph } from "../context/GraphContext.jsx";
import { generateDossier, exportCSV } from "../utils/dossierExport.js";

export default function TopNavBar({ cyRef }) {
  const { state, refreshHealth } = useGraph();
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    refreshHealth();
    const interval = setInterval(refreshHealth, 15000);
    return () => clearInterval(interval);
  }, [refreshHealth]);

  const isOnline = !state.apiOffline && state.health.status !== "connecting";

  const handleExport = async () => {
    setExporting(true);
    try {
      await generateDossier(state, cyRef?.current);
    } finally {
      setExporting(false);
    }
  };

  return (
    <header className="h-16 shrink-0 panel border-b border-slate-700/40 flex items-center px-5 gap-6 z-30">
      <div className="flex items-center gap-2.5">
        <ShieldHalf size={22} className="text-cyanaccent" />
        <div className="leading-tight">
          <div className="mono-label text-sm font-semibold text-slate-100 tracking-wider">KAVACH-NET</div>
          <div className="text-[10px] text-slate-500 tracking-wide">Criminal Network Intelligence</div>
        </div>
      </div>

      <div className="h-8 w-px bg-slate-700/50" />

      <div className="flex items-center gap-2">
        {isOnline ? (
          <Wifi size={14} className="text-glow" />
        ) : (
          <WifiOff size={14} className="text-amber" />
        )}
        <span className={`mono-label text-[11px] ${isOnline ? "text-glow" : "text-amber"}`}>
          {isOnline ? "API ONLINE" : "DEMO MODE (backend offline)"}
        </span>
      </div>

      <div className="flex items-center gap-2 text-slate-400">
        <Activity size={14} className="text-cyanaccent" />
        <span className="mono-label text-[11px]">
          NODES <span className="text-slate-100 font-semibold">{state.health.total_nodes?.toLocaleString() ?? "—"}</span>
        </span>
        <span className="text-slate-600">|</span>
        <span className="mono-label text-[11px]">
          LOADED <span className="text-slate-100 font-semibold">{state.nodes.length}</span>
        </span>
        <span className="text-slate-600">|</span>
        <span className="mono-label text-[11px]">
          EDGES <span className="text-slate-100 font-semibold">{state.edges.length + state.predictedLinks.length}</span>
        </span>
      </div>

      {state.lastAction && (
        <div className="flex-1 text-right text-[11px] text-slate-500 truncate hidden lg:block">
          {state.lastAction}
        </div>
      )}
      {!state.lastAction && <div className="flex-1" />}

      <button
        onClick={() => exportCSV(state)}
        disabled={state.nodes.length === 0}
        className="flex items-center gap-2 rounded-lg border border-slate-700 text-slate-300 px-3 py-2 text-xs mono-label hover:border-slate-500 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        title="Export raw evidentiary data as CSV"
      >
        <Table2 size={14} />
        CSV
      </button>

      <button
        onClick={handleExport}
        disabled={exporting || state.nodes.length === 0}
        className="flex items-center gap-2 rounded-lg bg-cyanaccent/10 border border-cyanaccent/40 text-cyanaccent px-3.5 py-2 text-xs mono-label hover:bg-cyanaccent/20 hover:shadow-glow transition-all disabled:opacity-40 disabled:cursor-not-allowed"
      >
        <FileDown size={14} />
        {exporting ? "GENERATING…" : "GENERATE DOSSIER"}
      </button>
    </header>
  );
}
