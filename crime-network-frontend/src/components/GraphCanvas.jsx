import React, { useEffect, useRef, useState, useCallback } from "react";
import cytoscape from "cytoscape";
import coseBilkent from "cytoscape-cose-bilkent";
import { ZoomIn, ZoomOut, Maximize2, Share2, CircleDot, Clock, RotateCw, Eye, EyeOff } from "lucide-react";
import { useGraph } from "../context/GraphContext.jsx";

cytoscape.use(coseBilkent);

const CLUSTER_COLORS = {
  0: "#3B82F6",
  1: "#8B5CF6",
  2: "#EC4899",
  3: "#10B981",
  4: "#F59E0B",
};

function clusterColor(cluster) {
  return CLUSTER_COLORS[cluster % 5] ?? "#64748B";
}

function pagerankToSize(pagerank, minPr, maxPr) {
  const lo = 34;
  const hi = 65;
  if (maxPr <= minPr) return lo + (hi - lo) * 0.4;
  const t = (pagerank - minPr) / (maxPr - minPr);
  return lo + t * (hi - lo);
}

function buildElements(nodes, edges, predictedLinks, { showPredicted, clusterFilter, newlyInjectedIds, selectedNodeId }) {
  const centerId = selectedNodeId ? String(selectedNodeId) : null;
  const neighborhoodEdges = edges.filter(
    (edge) => !centerId || edge.data.source === centerId || edge.data.target === centerId
  );
  const neighborhoodPredictedLinks = predictedLinks.filter(
    (link) => !centerId || link.data.source === centerId || link.data.target === centerId
  );
  const neighborIds = [
    ...neighborhoodEdges.map((edge) => edge.data.source === centerId ? edge.data.target : edge.data.source),
    ...neighborhoodPredictedLinks.map((link) => link.data.source === centerId ? link.data.target : link.data.source),
  ];
  const limitedNeighborhood = centerId
    ? new Set([centerId, ...neighborIds].filter(Boolean).slice(0, 50))
    : new Set(nodes.slice(0, 50).map((node) => node.data.id));
  const prValues = nodes.map((n) => n.data.pagerank || 0);
  const minPr = prValues.length ? Math.min(...prValues) : 0;
  const maxPr = prValues.length ? Math.max(...prValues) : 1;

  const visibleNodeIds = new Set(
    (clusterFilter === null
      ? nodes
      : nodes.filter((n) => n.data.syndicate_cluster === clusterFilter)
    ).map((n) => n.data.id).filter((id) => limitedNeighborhood.has(id))
  );

  const els = [];
  nodes.forEach((n) => {
    if (!visibleNodeIds.has(n.data.id)) return;
    els.push({
      group: "nodes",
      data: {
        id: n.data.id,
        label: n.data.label,
        entity_type: n.data.entity_type,
        syndicate_cluster: n.data.syndicate_cluster,
        pagerank: n.data.pagerank,
        betweenness: n.data.betweenness,
        degree: n.data.degree,
      },
      classes: [
        newlyInjectedIds?.includes(n.data.id) ? "injected" : "",
        n.data.entity_type !== "PERSON" ? "non-person" : "",
      ]
        .filter(Boolean)
        .join(" "),
      style: {
        "background-color": clusterColor(n.data.syndicate_cluster ?? 0),
        width: pagerankToSize(n.data.pagerank || 0, minPr, maxPr),
        height: pagerankToSize(n.data.pagerank || 0, minPr, maxPr),
      },
    });
  });

  const edgeCounts = new Map();
  edges.forEach((e) => {
    if (!visibleNodeIds.has(e.data.source) || !visibleNodeIds.has(e.data.target)) return;
    if ((edgeCounts.get(e.data.source) || 0) >= 30 || (edgeCounts.get(e.data.target) || 0) >= 30) return;
    edgeCounts.set(e.data.source, (edgeCounts.get(e.data.source) || 0) + 1);
    edgeCounts.set(e.data.target, (edgeCounts.get(e.data.target) || 0) + 1);
    els.push({
      group: "edges",
      data: {
        id: `rec-${e.data.source}-${e.data.target}`,
        source: e.data.source,
        target: e.data.target,
        edgeKind: "recorded",
        edgeType: e.data.type,
      },
    });
  });

  if (showPredicted) {
    predictedLinks.forEach((p) => {
      if (!visibleNodeIds.has(p.data.source) || !visibleNodeIds.has(p.data.target)) return;
      if ((edgeCounts.get(p.data.source) || 0) >= 30 || (edgeCounts.get(p.data.target) || 0) >= 30) return;
      edgeCounts.set(p.data.source, (edgeCounts.get(p.data.source) || 0) + 1);
      edgeCounts.set(p.data.target, (edgeCounts.get(p.data.target) || 0) + 1);
      els.push({
        group: "edges",
        data: {
          id: `pred-${p.data.source}-${p.data.target}`,
          source: p.data.source,
          target: p.data.target,
          edgeKind: "predicted",
          confidence: p.data.confidence,
          edgeType: p.data.type,
        },
      });
    });
  }

  return els;
}

const STYLE = [
  {
    selector: "node",
    style: {
      shape: "ellipse",
      label: "data(label)",
      color: "#E2E8F0",
      "font-size": 9,
      "font-family": "JetBrains Mono, monospace",
      "text-valign": "bottom",
      "text-margin-y": 6,
      "text-wrap": "ellipsis",
      "text-max-width": "90px",
      "text-background-color": "#0B0F17",
      "text-background-opacity": 0.86,
      "text-background-padding": "3px",
      "border-width": 2,
      "border-color": "#0B0F17",
      "overlay-opacity": 0,
      "transition-property": "background-color, border-color, width, height, opacity",
      "transition-duration": 150,
    },
  },
  {
    selector: "node.non-person",
    style: {
      shape: "ellipse",
    },
  },
  {
    selector: "node.injected",
    style: {
      "border-width": 4,
      "border-color": "#F59E0B",
      "border-style": "double",
    },
  },
  {
    selector: "node:selected",
    style: {
      "border-width": 4,
      "border-color": "#06B6D4",
      "overlay-color": "#06B6D4",
      "overlay-opacity": 0.15,
      "overlay-padding": 6,
    },
  },
  {
    selector: "node.dimmed",
    style: { opacity: 0.15 },
  },
  {
    selector: "node.highlighted",
    style: { "border-color": "#06B6D4", "border-width": 3 },
  },
  {
    selector: "edge",
    style: {
      "curve-style": "bezier",
      "target-arrow-shape": "none",
      opacity: 0.85,
    },
  },
  {
    selector: 'edge[edgeKind = "recorded"]',
    style: {
      "line-color": "#334155",
      width: 1.5,
      opacity: 0.6,
    },
  },
  {
    selector: 'edge[edgeKind = "predicted"]',
    style: {
      "line-color": "#EF4444",
      "line-style": "dashed",
      width: 2.5,
      opacity: 0.9,
      "line-dash-pattern": [6, 4],
      "target-arrow-shape": "triangle",
      "target-arrow-color": "#EF4444",
      "arrow-scale": 0.9,
    },
  },
  {
    selector: "edge.dimmed",
    style: { opacity: 0.06 },
  },
];

export default function GraphCanvas({ cyRef: externalCyRef }) {
  const { state, dispatch, loadEgoNetwork } = useGraph();
  const containerRef = useRef(null);
  const internalCyRef = useRef(null);
  const cyRef = externalCyRef || internalCyRef;
  const [layoutName, setLayoutName] = useState("cose-bilkent");
  const [hoverTooltip, setHoverTooltip] = useState(null);

  // Init cytoscape once
  useEffect(() => {
    const cy = cytoscape({
      container: containerRef.current,
      style: STYLE,
      elements: [],
      wheelSensitivity: 0.25,
      minZoom: 0.1,
      maxZoom: 4,
    });
    cyRef.current = cy;

    cy.on("tap", "node", (evt) => {
      const id = evt.target.id();
      const neighborhood = evt.target.closedNeighborhood();
      cy.elements().removeClass("dimmed highlighted");
      cy.elements().difference(neighborhood).addClass("dimmed");
      neighborhood.addClass("highlighted");
      loadEgoNetwork(id);
    });

    cy.on("tap", (evt) => {
      if (evt.target === cy) {
        cy.elements().removeClass("dimmed highlighted");
      }
    });

    cy.on("mouseover", "node", (evt) => {
      const n = evt.target;
      const neighborhood = n.closedNeighborhood();
      cy.elements().difference(neighborhood).addClass("dimmed");
      neighborhood.addClass("highlighted");
    });
    cy.on("mouseout", "node", () => {
      cy.elements().removeClass("dimmed highlighted");
    });

    cy.on("mouseover", "edge[edgeKind = 'predicted']", (evt) => {
      const e = evt.target;
      const pos = evt.renderedPosition || e.renderedMidpoint();
      setHoverTooltip({
        x: pos.x,
        y: pos.y,
        confidence: e.data("confidence"),
      });
    });
    cy.on("mouseout", "edge[edgeKind = 'predicted']", () => setHoverTooltip(null));

    return () => cy.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync elements whenever graph store changes
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    const els = buildElements(state.nodes, state.edges, state.predictedLinks, {
      showPredicted: state.showPredicted,
      clusterFilter: state.activeClusterFilter,
      newlyInjectedIds: state.newlyInjectedIds,
      selectedNodeId: state.selectedNodeId,
    });
    cy.json({ elements: els });

    if (state.selectedNodeId) {
      cy.$id(String(state.selectedNodeId)).select();
    }

    if (els.length && els.length < 4000) {
      runLayout(layoutName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.nodes, state.edges, state.predictedLinks, state.showPredicted, state.activeClusterFilter, state.newlyInjectedIds, state.selectedNodeId]);

  // Animated pulsing gold ring for newly-injected FIR/CDR entities
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || !state.newlyInjectedIds?.length) return;
    const injected = cy.collection(state.newlyInjectedIds.map((id) => cy.$id(id)).filter((n) => n.nonempty()));
    let cancelled = false;

    function pulse() {
      if (cancelled || injected.empty()) return;
      injected
        .animate({ style: { "border-width": 8, "border-opacity": 1 } }, { duration: 550 })
        .animate({ style: { "border-width": 4, "border-opacity": 0.6 } }, { duration: 550, complete: pulse });
    }
    cy.animate({ fit: { eles: injected, padding: 80 } }, { duration: 700 });
    pulse();
    return () => {
      cancelled = true;
      injected.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.newlyInjectedIds]);

  const runLayout = useCallback((name) => {
    const cy = cyRef.current;
    if (!cy) return;
    const opts =
      name === "concentric"
        ? { name: "concentric", animate: true, minNodeSpacing: 40 }
        : name === "grid"
        ? { name: "grid", animate: true }
        : {
            name: "cose",
            animate: "end",
            randomize: false,
            idealEdgeLength: 100,
            nodeRepulsion: 400000,
            edgeElasticity: 100,
            nestingFactor: 5,
            componentSpacing: 100,
            nodeOverlap: 20,
            fit: true,
            padding: 50,
          };
    cy.layout(opts).run();
  }, [cyRef]);

  const handleLayoutChange = (name) => {
    setLayoutName(name);
    runLayout(name);
  };

  return (
    <div className="relative flex-1 h-full grid-backdrop bg-obsidian overflow-hidden">
      <div ref={containerRef} className="absolute inset-0" />

      {/* Floating controls */}
      <div className="absolute top-4 right-4 flex flex-col gap-2 z-10">
        <button
          onClick={() => cyRef.current?.zoom(cyRef.current.zoom() * 1.25)}
          className="p-2 rounded-lg panel hover:border-cyanaccent text-slate-300 hover:text-cyanaccent transition-colors"
          title="Zoom in"
        >
          <ZoomIn size={16} />
        </button>
        <button
          onClick={() => cyRef.current?.zoom(cyRef.current.zoom() * 0.8)}
          className="p-2 rounded-lg panel hover:border-cyanaccent text-slate-300 hover:text-cyanaccent transition-colors"
          title="Zoom out"
        >
          <ZoomOut size={16} />
        </button>
        <button
          onClick={() => cyRef.current?.fit(undefined, 40)}
          className="p-2 rounded-lg panel hover:border-cyanaccent text-slate-300 hover:text-cyanaccent transition-colors"
          title="Fit to view"
        >
          <Maximize2 size={16} />
        </button>
        <div className="h-px bg-slate-700 my-1" />
        <button
          onClick={() => handleLayoutChange("cose-bilkent")}
          className={`p-2 rounded-lg panel transition-colors ${
            layoutName === "cose-bilkent" ? "border-cyanaccent text-cyanaccent" : "text-slate-300 hover:text-cyanaccent"
          }`}
          title="Force-directed layout (cose)"
        >
          <Share2 size={16} />
        </button>
        <button
          onClick={() => runLayout(layoutName)}
          className="p-2 rounded-lg panel text-slate-300 hover:text-cyanaccent transition-colors"
          title="Re-run layout"
        >
          <RotateCw size={16} />
        </button>
        <button
          onClick={() => dispatch({ type: "TOGGLE_PREDICTED" })}
          className="p-2 rounded-lg panel text-slate-300 hover:text-cyanaccent transition-colors"
          title="Toggle GNN predicted links"
        >
          {state.showPredicted ? <Eye size={16} /> : <EyeOff size={16} />}
        </button>
        <button
          onClick={() => handleLayoutChange("concentric")}
          className={`p-2 rounded-lg panel transition-colors ${
            layoutName === "concentric" ? "border-cyanaccent text-cyanaccent" : "text-slate-300 hover:text-cyanaccent"
          }`}
          title="Concentric layout"
        >
          <CircleDot size={16} />
        </button>
      </div>

      {/* Time-filter slider (visual placeholder wired to opacity of oldest links) */}
      <div className="absolute bottom-4 left-4 right-4 max-w-md z-10">
        <div className="panel rounded-lg px-4 py-3 flex items-center gap-3">
          <Clock size={14} className="text-cyanaccent shrink-0" />
          <span className="mono-label text-[10px] text-slate-400 shrink-0">TIMELINE</span>
          <input
            type="range"
            min="0"
            max="100"
            defaultValue="100"
            className="w-full accent-cyan-500"
            onChange={(e) => {
              const cy = cyRef.current;
              if (!cy) return;
              const t = Number(e.target.value) / 100;
              cy.edges().forEach((edge, i) => {
                const keep = (i % 100) / 100 <= t || t === 1;
                edge.style("opacity", keep ? 0.85 : 0.03);
              });
            }}
          />
          <span className="mono-label text-[10px] text-slate-500 shrink-0">NOW</span>
        </div>
      </div>

      {/* Empty state */}
      {state.nodes.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="text-center max-w-sm animate-fade-in">
            <p className="mono-label text-cyanaccent text-xs mb-2">AWAITING TARGET SELECTION</p>
            <p className="text-slate-400 text-sm">
              Search a suspect or select a top mastermind from the left panel to render their ego-network on the canvas.
            </p>
          </div>
        </div>
      )}

      {/* Predicted-link confidence tooltip */}
      {hoverTooltip && (
        <div
          className="absolute z-20 pointer-events-none panel border-crimson rounded px-2 py-1 text-xs mono-label text-crimson shadow-glow-crimson"
          style={{ left: hoverTooltip.x + 12, top: hoverTooltip.y - 10 }}
        >
          COVERT LINK · {(hoverTooltip.confidence * 100).toFixed(1)}% CONF.
        </div>
      )}
    </div>
  );
}
