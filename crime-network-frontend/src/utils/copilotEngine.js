// Rule-based fallback planner (used when Gemini isn't configured or fails)
// plus the executor that turns a "plan" into an actual filtered view of
// whatever graph data is currently loaded on the canvas.

export function localPlanGraphQuery(prompt) {
  const p = prompt.toLowerCase();

  const clusterMatch = p.match(/(?:syndicate|gang|cluster)\s*#?\s*(\d+)/);
  const cluster = clusterMatch ? parseInt(clusterMatch[1], 10) : null;

  const confMatch = p.match(/(\d{2,3})\s*%|above\s+([0-9.]+)/);
  let min_confidence = null;
  if (confMatch) {
    const raw = confMatch[1] ? parseInt(confMatch[1], 10) / 100 : parseFloat(confMatch[2]);
    if (!Number.isNaN(raw)) min_confidence = raw > 1 ? raw / 100 : raw;
  }

  const limitMatch = p.match(/top\s+(\d+)/);
  const limit = limitMatch ? parseInt(limitMatch[1], 10) : null;

  let intent = "GENERAL";
  if (p.includes("shortest path") || p.includes("trace") || (p.includes("between") && p.includes("and"))) {
    intent = "SHORTEST_PATH";
  } else if (p.includes("predicted") || p.includes("covert") || p.includes("confidence")) {
    intent = "FILTER_CONFIDENCE";
  } else if (p.includes("top") && (p.includes("kingpin") || p.includes("mastermind") || p.includes("rank"))) {
    intent = "TOP_RANKED";
  } else if (cluster !== null) {
    intent = "CLUSTER_FILTER";
  } else if (p.includes("connected to") || p.includes("associates of") || p.includes("network of") || p.includes("linked to")) {
    intent = "EGO_NETWORK";
  } else if (p.includes("find") || p.includes("show") || p.includes("who is")) {
    intent = "SEARCH_ENTITY";
  }

  // crude proper-noun extraction: capitalized word sequences, excluding sentence-starters
  const words = prompt.split(/\s+/);
  const stop = new Set(["Show", "Find", "Trace", "Highlight", "All", "Top", "The", "Between", "And"]);
  let target_label = null;
  const nameParts = [];
  for (const w of words) {
    const clean = w.replace(/[^A-Za-z]/g, "");
    if (clean && clean[0] === clean[0].toUpperCase() && clean.length > 1 && !stop.has(clean)) {
      nameParts.push(clean);
    } else if (nameParts.length) {
      break;
    }
  }
  if (nameParts.length) target_label = nameParts.join(" ");

  const cypherParts = [];
  cypherParts.push("MATCH (n:Entity)");
  if (target_label) cypherParts.push(`WHERE n.label CONTAINS "${target_label}"`);
  if (cluster !== null) cypherParts.push(`${target_label ? "AND" : "WHERE"} n.syndicate_cluster = ${cluster}`);
  cypherParts.push("OPTIONAL MATCH (n)-[r:RECORDED_CO_OCCURRENCE|PREDICTED_COVERT_LINK]-(m)");
  if (min_confidence !== null) cypherParts.push(`WHERE r.confidence >= ${min_confidence}`);
  cypherParts.push(`RETURN n, r, m ORDER BY n.pagerank DESC${limit ? ` LIMIT ${limit}` : ""}`);

  return {
    cypher: cypherParts.join("\n"),
    intent,
    target_label,
    cluster,
    min_confidence,
    limit: limit || (intent === "TOP_RANKED" ? 5 : null),
    explanation:
      intent === "EGO_NETWORK"
        ? `Surfacing the 1-hop network${target_label ? ` around ${target_label}` : ""}, including recorded and GNN-predicted covert ties.`
        : intent === "FILTER_CONFIDENCE"
        ? `Filtering predicted covert links${min_confidence ? ` above ${(min_confidence * 100).toFixed(0)}% confidence` : ""}.`
        : intent === "TOP_RANKED"
        ? `Ranking entities by PageRank centrality${cluster !== null ? ` within syndicate cluster ${cluster}` : ""}.`
        : intent === "CLUSTER_FILTER"
        ? `Filtering the graph to syndicate cluster ${cluster}.`
        : intent === "SHORTEST_PATH"
        ? "Tracing the shortest recorded/predicted path between the named entities."
        : `Searching the network for entities matching "${target_label || prompt}".`,
  };
}

/**
 * Executes a plan against whatever nodes/edges/predicted_links are currently
 * loaded in the graph store, returning a filtered subgraph + a human summary.
 */
export function executePlanAgainstGraph(plan, { nodes, edges, predictedLinks }) {
  const byLabel = (label) =>
    nodes.filter((n) => n.data.label.toLowerCase().includes((label || "").toLowerCase()));

  let resultNodes = [];
  let resultEdges = [];
  let resultPredicted = [];
  let summaryCount = 0;

  switch (plan.intent) {
    case "TOP_RANKED": {
      let pool = nodes;
      if (plan.cluster !== null && plan.cluster !== undefined) {
        pool = pool.filter((n) => n.data.syndicate_cluster === plan.cluster);
      }
      resultNodes = [...pool].sort((a, b) => b.data.pagerank - a.data.pagerank).slice(0, plan.limit || 5);
      summaryCount = resultNodes.length;
      break;
    }
    case "CLUSTER_FILTER": {
      resultNodes = nodes.filter((n) => n.data.syndicate_cluster === plan.cluster);
      const ids = new Set(resultNodes.map((n) => n.data.id));
      resultEdges = edges.filter((e) => ids.has(e.data.source) && ids.has(e.data.target));
      resultPredicted = predictedLinks.filter((p) => ids.has(p.data.source) && ids.has(p.data.target));
      summaryCount = resultNodes.length;
      break;
    }
    case "FILTER_CONFIDENCE": {
      const threshold = plan.min_confidence ?? 0.85;
      resultPredicted = predictedLinks.filter((p) => p.data.confidence >= threshold);
      const ids = new Set(resultPredicted.flatMap((p) => [p.data.source, p.data.target]));
      resultNodes = nodes.filter((n) => ids.has(n.data.id));
      summaryCount = resultPredicted.length;
      break;
    }
    case "EGO_NETWORK":
    case "SEARCH_ENTITY":
    default: {
      const matches = plan.target_label ? byLabel(plan.target_label) : [];
      if (matches.length) {
        const center = matches[0];
        const ids = new Set([center.data.id]);
        edges.forEach((e) => {
          if (e.data.source === center.data.id) ids.add(e.data.target);
          if (e.data.target === center.data.id) ids.add(e.data.source);
        });
        predictedLinks.forEach((p) => {
          if (p.data.source === center.data.id) ids.add(p.data.target);
          if (p.data.target === center.data.id) ids.add(p.data.source);
        });
        resultNodes = nodes.filter((n) => ids.has(n.data.id));
        resultEdges = edges.filter((e) => ids.has(e.data.source) && ids.has(e.data.target));
        resultPredicted = predictedLinks.filter((p) => ids.has(p.data.source) && ids.has(p.data.target));
        summaryCount = resultNodes.length;
      }
      break;
    }
  }

  return { resultNodes, resultEdges, resultPredicted, summaryCount };
}
