import React, { useState, useEffect, useCallback } from "react";
import { Search, Crown, Network, Layers, Eye, EyeOff, Loader2, User, Building2, MapPin, Landmark } from "lucide-react";
import { useGraph } from "../context/GraphContext.jsx";
import { useDebounce } from "../hooks/useDebounce.js";
import { searchEntities, fetchTopMasterminds, fetchKeyBrokers } from "../api/client.js";

const CLUSTER_META = [
  { id: 0, label: "Cluster 0", color: "#3B82F6" },
  { id: 1, label: "Cluster 1", color: "#8B5CF6" },
  { id: 2, label: "Cluster 2", color: "#EC4899" },
  { id: 3, label: "Cluster 3", color: "#10B981" },
  { id: 4, label: "Cluster 4", color: "#F59E0B" },
];

const ENTITY_ICON = {
  PERSON: User,
  ORG: Building2,
  LOCATION: MapPin,
  BANK_ACCOUNT: Landmark,
};

function EntityRow({ node, onClick, highlighted, ranking }) {
  const Icon = ENTITY_ICON[node.data.entity_type] || User;
  return (
    <button
      onClick={() => onClick(node.data.id)}
      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-left transition-colors group ${
        highlighted ? "bg-cyanaccent/10 border border-cyanaccent/30" : "hover:bg-slate-800/60 border border-transparent"
      }`}
    >
      <span
        className="shrink-0 w-2 h-2 rounded-full"
        style={{ backgroundColor: CLUSTER_META[node.data.syndicate_cluster % 5]?.color }}
      />
      <Icon size={13} className="text-slate-500 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="text-sm text-slate-200 truncate group-hover:text-cyanaccent transition-colors">
          {node.data.label}
        </div>
        <div className="text-[10px] text-slate-500 mono-label flex items-center gap-1.5">
          {ranking === "broker" ? (
            <>
              <span>Betweenness: {node.data.betweenness?.toFixed(4)}</span>
              <span className="text-cyanaccent/80">Cross-Cluster Bridge</span>
            </>
          ) : (
            <>
              <span>PR: {node.data.pagerank?.toFixed(4)}</span>
              <span>Syndicate Cluster #{node.data.syndicate_cluster}</span>
            </>
          )}
        </div>
      </div>
    </button>
  );
}

export default function Sidebar() {
  const { state, dispatch, loadEgoNetwork } = useGraph();
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [masterminds, setMasterminds] = useState([]);
  const [brokers, setBrokers] = useState([]);
  const [activeRanking, setActiveRanking] = useState("mastermind");
  const [loadingRankings, setLoadingRankings] = useState(true);
  const debouncedQuery = useDebounce(query, 300);

  useEffect(() => {
    let cancelled = false;
    setLoadingRankings(true);
    Promise.all([fetchTopMasterminds(15), fetchKeyBrokers(15)]).then(([mastermindResult, brokerResult]) => {
      if (!cancelled) {
        setMasterminds(mastermindResult.data);
        setBrokers(brokerResult.data);
        setLoadingRankings(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    if (!debouncedQuery.trim()) {
      setSearchResults([]);
      return;
    }
    setSearching(true);
    searchEntities(debouncedQuery, 12).then(({ data }) => {
      if (!cancelled) {
        setSearchResults(data);
        setSearching(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [debouncedQuery]);

  const handleSelect = useCallback(
    (id) => {
      loadEgoNetwork(id);
    },
    [loadEgoNetwork]
  );

  return (
    <aside className="w-[340px] shrink-0 h-full panel border-r border-slate-700/40 flex flex-col overflow-hidden">
      {/* Search */}
      <div className="p-4 border-b border-slate-700/40">
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search suspects, orgs, locations…"
            className="w-full bg-obsidian border border-slate-700 rounded-lg pl-9 pr-8 py-2.5 text-sm text-slate-200 placeholder:text-slate-600 focus:outline-none focus:border-cyanaccent focus:shadow-glow transition-all"
          />
          {searching && (
            <Loader2 size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-cyanaccent animate-spin" />
          )}
        </div>

        {query.trim() && (
          <div className="mt-2 max-h-64 overflow-y-auto scrollbar-thin space-y-1 animate-fade-in">
            {searchResults.length === 0 && !searching && (
              <p className="text-xs text-slate-600 px-3 py-2">No matching entities found.</p>
            )}
            {searchResults.map((n) => (
              <EntityRow
                key={n.data.id}
                node={n}
                onClick={handleSelect}
                highlighted={String(state.selectedNodeId) === n.data.id}
              />
            ))}
          </div>
        )}
      </div>

      {/* Top masterminds */}
      <div className="p-4 border-b border-slate-700/40 flex-1 min-h-0 flex flex-col">
        <div className="flex gap-1 p-1 mb-3 rounded-lg bg-slate-900/70 border border-slate-700/60">
          <button
            onClick={() => setActiveRanking("mastermind")}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-md text-[10px] mono-label transition-colors ${
              activeRanking === "mastermind" ? "bg-amber/15 text-amber" : "text-slate-500 hover:text-slate-300"
            }`}
          >
            <Crown size={13} />
            MASTERMINDS
          </button>
          <button
            onClick={() => setActiveRanking("broker")}
            className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-2 rounded-md text-[10px] mono-label transition-colors ${
              activeRanking === "broker" ? "bg-cyanaccent/15 text-cyanaccent" : "text-slate-500 hover:text-slate-300"
            }`}
          >
            <Network size={13} />
            KEY BROKERS
          </button>
        </div>
        <div className="flex items-center gap-2 mb-3">
          {activeRanking === "mastermind" ? <Crown size={14} className="text-amber" /> : <Network size={14} className="text-cyanaccent" />}
          <h3 className="mono-label text-[11px] text-slate-400 tracking-wider">
            {activeRanking === "mastermind" ? "MASTERMINDS · PAGERANK" : "BROKERS · BETWEENNESS"}
          </h3>
        </div>
        <div className="space-y-1 overflow-y-auto scrollbar-thin flex-1">
          {loadingRankings &&
            Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-11 rounded-lg bg-slate-800/40 animate-pulse" />
            ))}
          {!loadingRankings &&
            (activeRanking === "mastermind" ? masterminds : brokers).map((n, i) => (
              <div key={n.data.id} className="flex items-center gap-2">
                <span className="mono-label text-[10px] text-slate-600 w-4 text-right">{i + 1}</span>
                <div className="flex-1">
                  <EntityRow
                    node={n}
                    onClick={handleSelect}
                    highlighted={String(state.selectedNodeId) === n.data.id}
                    ranking={activeRanking}
                  />
                </div>
              </div>
            ))}
        </div>
      </div>

      {/* Cluster filters + edge toggle */}
      <div className="p-4 space-y-4">
        <div>
          <div className="flex items-center gap-2 mb-2.5">
            <Layers size={14} className="text-cyanaccent" />
            <h3 className="mono-label text-[11px] text-slate-400 tracking-wider">SYNDICATE CLUSTERS</h3>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => dispatch({ type: "SET_CLUSTER_FILTER", payload: null })}
              className={`px-2.5 py-1 rounded-md text-[11px] mono-label border transition-colors ${
                state.activeClusterFilter === null
                  ? "border-cyanaccent text-cyanaccent bg-cyanaccent/10"
                  : "border-slate-700 text-slate-400 hover:border-slate-500"
              }`}
            >
              ALL
            </button>
            {CLUSTER_META.map((c) => (
              <button
                key={c.id}
                onClick={() => dispatch({ type: "SET_CLUSTER_FILTER", payload: c.id })}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] mono-label border transition-colors ${
                  state.activeClusterFilter === c.id
                    ? "border-cyanaccent text-cyanaccent bg-cyanaccent/10"
                    : "border-slate-700 text-slate-400 hover:border-slate-500"
                }`}
              >
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: c.color }} />
                {c.id}
              </button>
            ))}
          </div>
        </div>

        <button
          onClick={() => dispatch({ type: "TOGGLE_PREDICTED" })}
          className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg panel border border-slate-700 hover:border-crimson/50 transition-colors"
        >
          <span className="flex items-center gap-2 text-xs text-slate-300">
            {state.showPredicted ? (
              <Eye size={14} className="text-crimson" />
            ) : (
              <EyeOff size={14} className="text-slate-500" />
            )}
            GNN Predicted Links
          </span>
          <span
            className={`w-8 h-4 rounded-full relative transition-colors ${
              state.showPredicted ? "bg-crimson/40" : "bg-slate-700"
            }`}
          >
            <span
              className={`absolute top-0.5 w-3 h-3 rounded-full bg-white transition-all ${
                state.showPredicted ? "left-4" : "left-0.5"
              }`}
            />
          </span>
        </button>
      </div>
    </aside>
  );
}
