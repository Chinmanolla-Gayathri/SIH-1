import React, { useMemo } from "react";
import { User, Building2, MapPin, Landmark, ShieldAlert, Users, TrendingUp, Network, Crown } from "lucide-react";
import { useGraph } from "../context/GraphContext.jsx";

const ENTITY_ICON = {
  PERSON: User,
  ORG: Building2,
  LOCATION: MapPin,
  BANK_ACCOUNT: Landmark,
};

const CLUSTER_COLORS = { 0: "#3B82F6", 1: "#8B5CF6", 2: "#EC4899", 3: "#10B981", 4: "#F59E0B" };

function percentileLabel(pagerank, allNodes) {
  if (!allNodes.length) return "—";
  const sorted = [...allNodes].map((n) => n.data.pagerank).sort((a, b) => a - b);
  const rank = sorted.filter((v) => v <= pagerank).length;
  const pct = (rank / sorted.length) * 100;
  return `Top ${Math.max(1, (100 - pct)).toFixed(1)}%`;
}

function buildRationale(node, allNodes, predictedLinks) {
  if (!node) return "";
  const pct = percentileLabel(node.data.pagerank, allNodes);
  const covertCount = predictedLinks.filter(
    (p) => p.data.source === node.data.id || p.data.target === node.data.id
  ).length;
  const riskLevel = node.data.pagerank > 0.007 || covertCount >= 2 ? "High-Risk Mastermind" : node.data.degree > 15 ? "Key Connector" : "Person of Interest";

  return `Flagged as ${riskLevel} due to ${pct} PageRank score${
    covertCount ? ` and ${covertCount} GNN-predicted covert link${covertCount > 1 ? "s" : ""} to known syndicate hubs` : ""
  }. Betweenness centrality of ${node.data.betweenness?.toFixed(4)} indicates this entity ${
    node.data.betweenness > 0.05 ? "acts as a structural bridge between otherwise disconnected cells" : "operates primarily within a single local cluster"
  }.`;
}

export default function InspectorPanel() {
  const { state, loadEgoNetwork, selectedNode } = useGraph();

  const associates = useMemo(() => {
    if (!selectedNode) return { recorded: [], predicted: [] };
    const id = selectedNode.data.id;
    const recordedIds = new Set();
    state.edges.forEach((e) => {
      if (e.data.source === id) recordedIds.add(e.data.target);
      if (e.data.target === id) recordedIds.add(e.data.source);
    });
    const predictedMap = new Map();
    state.predictedLinks.forEach((p) => {
      if (p.data.source === id) predictedMap.set(p.data.target, p.data.confidence);
      if (p.data.target === id) predictedMap.set(p.data.source, p.data.confidence);
    });
    const lookup = (nid) => state.nodes.find((n) => n.data.id === nid);
    return {
      recorded: Array.from(recordedIds).map(lookup).filter(Boolean),
      predicted: Array.from(predictedMap.entries()).map(([nid, conf]) => ({ node: lookup(nid), conf })).filter((x) => x.node),
      total: new Set([...recordedIds, ...predictedMap.keys()]).size,
    };
  }, [selectedNode, state.edges, state.predictedLinks, state.nodes]);

  if (!selectedNode) {
    return (
      <div className="p-6 text-center h-full flex flex-col items-center justify-center">
        <ShieldAlert size={28} className="text-slate-700 mb-3" />
        <p className="text-sm text-slate-500">Select a node on the canvas to inspect evidence and centrality metrics.</p>
      </div>
    );
  }

  const Icon = ENTITY_ICON[selectedNode.data.entity_type] || User;
  const clusterColor = CLUSTER_COLORS[selectedNode.data.syndicate_cluster % 5];
  const isBroker = selectedNode.data.betweenness > 0.05;
  const RoleIcon = isBroker ? Network : Crown;

  return (
    <div className="p-4 space-y-4 overflow-y-auto scrollbar-thin h-full animate-fade-in">
      {/* Identity header */}
      <div className="panel rounded-xl p-4">
        <div className="flex items-start gap-3">
          <div
            className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0"
            style={{ backgroundColor: `${clusterColor}22`, border: `1px solid ${clusterColor}66` }}
          >
            <Icon size={20} style={{ color: clusterColor }} />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-100 truncate">{selectedNode.data.label}</h2>
            <p className="text-[11px] mono-label text-slate-500">
              ID #{selectedNode.data.id} · {selectedNode.data.entity_type}
            </p>
            <span className={`inline-flex items-center gap-1 mt-2 px-2 py-1 rounded-md text-[10px] mono-label border ${isBroker ? "text-cyanaccent border-cyanaccent/30 bg-cyanaccent/10" : "text-amber border-amber/30 bg-amber/10"}`}>
              <RoleIcon size={11} /> {isBroker ? "Syndicate Broker" : "Kingpin / Boss"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 mt-4">
          <Metric label="Syndicate Cluster" value={`#${selectedNode.data.syndicate_cluster}`} color={clusterColor} />
          <Metric label="PageRank Percentile" value={percentileLabel(selectedNode.data.pagerank, state.nodes)} icon={TrendingUp} />
          <Metric label="Betweenness" value={selectedNode.data.betweenness?.toFixed(4)} icon={Network} />
          <Metric label="Total Associates" value={associates.total} icon={Users} />
        </div>
      </div>

      {/* Explainability card */}
      <div className="panel rounded-xl p-4 border-amber/30">
        <div className="flex items-center gap-2 mb-2">
          <ShieldAlert size={14} className="text-amber" />
          <h3 className="mono-label text-[11px] text-amber tracking-wider">EXPLAINABILITY CARD</h3>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed">{buildRationale(selectedNode, state.nodes, state.predictedLinks)}</p>
      </div>

      {/* Recorded associates */}
      <div>
        <h3 className="mono-label text-[11px] text-slate-400 tracking-wider mb-2 flex items-center gap-2">
          <span className="w-2 h-0.5 bg-verified inline-block" /> RECORDED ASSOCIATES ({associates.recorded.length})
        </h3>
        <div className="space-y-1">
          {associates.recorded.map((n) => (
            <AssociateRow key={n.data.id} node={n} onClick={() => loadEgoNetwork(n.data.id)} />
          ))}
          {associates.recorded.length === 0 && <p className="text-xs text-slate-600 px-1">No recorded co-occurrences.</p>}
        </div>
      </div>

      {/* Predicted associates */}
      <div>
        <h3 className="mono-label text-[11px] text-crimson tracking-wider mb-2 flex items-center gap-2">
          <span className="w-2 h-0.5 bg-crimson inline-block border-t border-dashed" /> PREDICTED COVERT LINKS ({associates.predicted.length})
        </h3>
        <div className="space-y-1">
          {associates.predicted.map(({ node, conf }) => (
            <AssociateRow key={node.data.id} node={node} onClick={() => loadEgoNetwork(node.data.id)} confidence={conf} />
          ))}
          {associates.predicted.length === 0 && (
            <p className="text-xs text-slate-600 px-1">No GNN-predicted covert ties for this entity.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value, color, icon: Icon }) {
  return (
    <div className="bg-obsidian/60 rounded-lg px-3 py-2 border border-slate-700/40">
      <div className="text-[9px] mono-label text-slate-500 mb-0.5 flex items-center gap-1">
        {Icon && <Icon size={10} />}
        {label}
      </div>
      <div className="text-sm font-semibold" style={{ color: color || "#E2E8F0" }}>
        {value}
      </div>
    </div>
  );
}

function AssociateRow({ node, onClick, confidence }) {
  const Icon = ENTITY_ICON[node.data.entity_type] || User;
  return (
    <button
      onClick={onClick}
      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg hover:bg-slate-800/60 transition-colors text-left"
    >
      <span className="flex items-center gap-2 min-w-0">
        <Icon size={12} className="text-slate-500 shrink-0" />
        <span className="text-xs text-slate-300 truncate">{node.data.label}</span>
      </span>
      {confidence !== undefined && (
        <span className="mono-label text-[10px] text-crimson shrink-0">{(confidence * 100).toFixed(0)}%</span>
      )}
    </button>
  );
}
