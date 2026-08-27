import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

function timestamp() {
  const d = new Date();
  return d.toISOString().replace("T", " ").slice(0, 19) + " UTC";
}

function caseFileId() {
  const d = new Date();
  return `KN-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(
    2,
    "0"
  )}-${Math.floor(Math.random() * 9000 + 1000)}`;
}

function riskLevel(node) {
  const pr = node.data.pagerank || 0;
  if (pr > 0.007) return "HIGH";
  if (pr > 0.003) return "MEDIUM";
  return "LOW";
}

/**
 * Generates a formatted Law Enforcement Investigation Dossier PDF, including
 * a snapshot of the current Cytoscape canvas, suspect/risk tables, and
 * predicted covert-link evidence with a legal disclaimer.
 */
export async function generateDossier(state, cy) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const caseId = caseFileId();
  const ts = timestamp();

  // ---------- Header ----------
  doc.setFillColor(11, 15, 23);
  doc.rect(0, 0, pageWidth, 90, "F");
  doc.setTextColor(6, 182, 212);
  doc.setFont("courier", "bold");
  doc.setFontSize(16);
  doc.text("KAVACH-NET // CRIMINAL NETWORK INTELLIGENCE", 40, 35);
  doc.setFontSize(10);
  doc.setTextColor(148, 163, 184);
  doc.setFont("courier", "normal");
  doc.text(`CASE FILE: ${caseId}`, 40, 55);
  doc.text(`GENERATED: ${ts}`, 40, 70);
  doc.setTextColor(239, 68, 68);
  doc.text("CLASSIFICATION: LAW ENFORCEMENT SENSITIVE", pageWidth - 260, 55);
  doc.setTextColor(148, 163, 184);
  doc.text(`ENTITIES: ${state.nodes.length}  |  LINKS: ${state.edges.length + state.predictedLinks.length}`, pageWidth - 260, 70);

  let cursorY = 110;
  doc.setTextColor(15, 23, 42);

  // ---------- Canvas snapshot ----------
  try {
    if (cy && typeof cy.png === "function") {
      const png = cy.png({ full: true, scale: 1.5, bg: "#0B0F17" });
      const imgProps = doc.getImageProperties(png);
      const maxW = pageWidth - 80;
      const imgH = Math.min(260, (imgProps.height * maxW) / imgProps.width);
      doc.setFontSize(11);
      doc.setFont("helvetica", "bold");
      doc.text("NETWORK CANVAS SNAPSHOT", 40, cursorY);
      cursorY += 10;
      doc.addImage(png, "PNG", 40, cursorY, maxW, imgH);
      cursorY += imgH + 25;
    }
  } catch (err) {
    console.warn("Could not capture canvas snapshot for dossier:", err);
  }

  // ---------- Suspects table ----------
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("IDENTIFIED SUSPECTS & RISK SCORES", 40, cursorY);
  cursorY += 8;

  const suspectRows = state.nodes
    .slice()
    .sort((a, b) => (b.data.pagerank || 0) - (a.data.pagerank || 0))
    .slice(0, 40)
    .map((n) => [
      n.data.id,
      n.data.label,
      n.data.entity_type,
      `#${n.data.syndicate_cluster}`,
      (n.data.pagerank || 0).toFixed(5),
      (n.data.betweenness || 0).toFixed(4),
      String(n.data.degree ?? "—"),
      riskLevel(n),
    ]);

  autoTable(doc, {
    startY: cursorY,
    head: [["ID", "Name", "Type", "Cluster", "PageRank", "Betweenness", "Degree", "Risk"]],
    body: suspectRows,
    styles: { fontSize: 7.5, cellPadding: 3, font: "helvetica" },
    headStyles: { fillColor: [17, 24, 39], textColor: [6, 182, 212] },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    margin: { left: 40, right: 40 },
  });

  cursorY = doc.lastAutoTable.finalY + 25;

  // ---------- Predicted covert links table ----------
  if (cursorY > 680) {
    doc.addPage();
    cursorY = 40;
  }
  doc.setFontSize(11);
  doc.setFont("helvetica", "bold");
  doc.text("AI-PREDICTED COVERT LINKS (GNN INFERENCE)", 40, cursorY);
  cursorY += 8;

  const nodeLabel = (id) => state.nodes.find((n) => n.data.id === id)?.data.label || id;
  const predictedRows = state.predictedLinks
    .slice()
    .sort((a, b) => b.data.confidence - a.data.confidence)
    .slice(0, 40)
    .map((p) => [nodeLabel(p.data.source), nodeLabel(p.data.target), `${(p.data.confidence * 100).toFixed(1)}%`, p.data.type]);

  autoTable(doc, {
    startY: cursorY,
    head: [["Source Entity", "Target Entity", "Confidence", "Link Type"]],
    body: predictedRows.length ? predictedRows : [["—", "—", "—", "No predicted links in current view"]],
    styles: { fontSize: 7.5, cellPadding: 3, font: "helvetica" },
    headStyles: { fillColor: [17, 24, 39], textColor: [239, 68, 68] },
    alternateRowStyles: { fillColor: [254, 242, 242] },
    margin: { left: 40, right: 40 },
  });

  cursorY = doc.lastAutoTable.finalY + 20;

  // ---------- Legal disclaimer ----------
  if (cursorY > 720) {
    doc.addPage();
    cursorY = 40;
  }
  doc.setFillColor(254, 243, 199);
  doc.rect(40, cursorY, pageWidth - 80, 70, "F");
  doc.setTextColor(120, 53, 15);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.text("LEGAL DISCLAIMER", 48, cursorY + 16);
  doc.setFont("helvetica", "normal");
  const disclaimer =
    "AI-predicted covert links are generated by a Graph Neural Network (GNN) link-prediction model and represent " +
    "probabilistic inference, not confirmed evidence of association or wrongdoing. These leads require independent " +
    "corroboration through lawful investigative procedure before being relied upon in any judicial proceeding.";
  const wrapped = doc.splitTextToSize(disclaimer, pageWidth - 100);
  doc.text(wrapped, 48, cursorY + 30);

  doc.save(`KAVACH-NET_Dossier_${caseId}.pdf`);
}

/**
 * Exports the raw current graph data (nodes + predicted links) as CSV files
 * for evidentiary handoff / further analysis in spreadsheet tools.
 */
export function exportCSV(state) {
  const nodeHeader = ["id", "label", "entity_type", "syndicate_cluster", "pagerank", "betweenness", "degree"];
  const nodeRows = state.nodes.map((n) => [
    n.data.id,
    `"${(n.data.label || "").replace(/"/g, '""')}"`,
    n.data.entity_type,
    n.data.syndicate_cluster,
    n.data.pagerank,
    n.data.betweenness,
    n.data.degree,
  ]);
  const nodeCsv = [nodeHeader.join(","), ...nodeRows.map((r) => r.join(","))].join("\n");

  const linkHeader = ["source", "target", "type", "confidence"];
  const recordedRows = state.edges.map((e) => [e.data.source, e.data.target, e.data.type, ""]);
  const predictedRows = state.predictedLinks.map((p) => [p.data.source, p.data.target, p.data.type, p.data.confidence]);
  const linkCsv = [linkHeader.join(","), ...[...recordedRows, ...predictedRows].map((r) => r.join(","))].join("\n");

  downloadBlob(nodeCsv, "kavach-net_entities.csv");
  downloadBlob(linkCsv, "kavach-net_links.csv");
}

function downloadBlob(content, filename) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
