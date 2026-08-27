// Realistic mock/fallback data mirroring the exact shape returned by the
// FastAPI crime-network-backend. Used only when the live API is unreachable,
// so the frontend still runs end-to-end out of the box.

const FIRST_NAMES = [
  "Vikram", "Rajesh", "Arjun", "Suresh", "Manoj", "Farhan", "Imran", "Rahul",
  "Aditya", "Karan", "Naveen", "Zubair", "Sameer", "Deepak", "Anil", "Irfan",
];
const LAST_NAMES = [
  "Reddy", "Sharma", "Verma", "Khan", "Nair", "Iyer", "Chowdhury", "Malik",
  "Gowda", "Patil", "Rao", "Ansari", "Singh", "Bhat", "Mehta", "Qureshi",
];
const ORG_NAMES = [
  "Mule Account #8821", "Shellcorp Traders", "Coastal Freight Ltd.",
  "Banjara Hills Safehouse", "Crypto Wallet 0x4F2A", "Nizamabad Depot",
];
const LOCATIONS = ["Banjara Hills", "Charminar", "Secunderabad", "Gachibowli", "Nizamabad", "Warangal"];
const ENTITY_TYPES = ["PERSON", "ORG", "LOCATION", "BANK_ACCOUNT"];

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hashStr(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) >>> 0;
  }
  return h || 1;
}

function makeNode(id) {
  const rnd = seededRandom(hashStr(`node-${id}`));
  const isPerson = rnd() > 0.25;
  const label = isPerson
    ? `${FIRST_NAMES[Math.floor(rnd() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(rnd() * LAST_NAMES.length)]}`
    : rnd() > 0.5
    ? ORG_NAMES[Math.floor(rnd() * ORG_NAMES.length)]
    : LOCATIONS[Math.floor(rnd() * LOCATIONS.length)];
  const entity_type = isPerson ? "PERSON" : ENTITY_TYPES[1 + Math.floor(rnd() * 3)];
  return {
    data: {
      id: String(id),
      label,
      entity_type,
      syndicate_cluster: Math.floor(rnd() * 5),
      pagerank: +(rnd() * 0.012).toFixed(5),
      betweenness: +(rnd() * 0.15).toFixed(4),
      degree: 2 + Math.floor(rnd() * 30),
    },
  };
}

export const MOCK_HEALTH = { status: "offline-demo", total_nodes: 24855 };

export function MOCK_TOP_MASTERMINDS(limit = 10) {
  const nodes = Array.from({ length: Math.max(limit, 10) }, (_, i) => makeNode(100 + i));
  return nodes
    .sort((a, b) => b.data.pagerank - a.data.pagerank)
    .slice(0, limit);
}

export function MOCK_SEARCH(query, limit = 12) {
  const pool = Array.from({ length: 40 }, (_, i) => makeNode(200 + i));
  const q = query.toLowerCase();
  const matches = pool.filter((n) => n.data.label.toLowerCase().includes(q));
  if (matches.length === 0) {
    // Guarantee at least one relevant-looking result for any query
    const synthetic = makeNode(hashStr(query) % 5000);
    synthetic.data.label = `${query
      .split(" ")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ")}`;
    return [synthetic];
  }
  return matches.slice(0, limit);
}

export function MOCK_SUBGRAPH(nodeId, includePredicted = true) {
  const centerId = String(nodeId);
  const center = makeNode(centerId);
  center.data.pagerank = Math.max(center.data.pagerank, 0.009);
  const rnd = seededRandom(hashStr(`sub-${centerId}`));
  const neighborCount = 6 + Math.floor(rnd() * 6);
  const neighbors = Array.from({ length: neighborCount }, (_, i) =>
    makeNode(`${centerId}-n${i}-${1000 + Math.floor(rnd() * 9000)}`)
  );

  const edges = neighbors.slice(0, Math.max(2, neighborCount - 3)).map((n) => ({
    data: {
      source: centerId,
      target: n.data.id,
      type: "RECORDED_CO_OCCURRENCE",
    },
  }));

  // A few extra recorded links between neighbors for a richer web
  for (let i = 0; i < Math.min(3, neighbors.length - 1); i++) {
    edges.push({
      data: {
        source: neighbors[i].data.id,
        target: neighbors[(i + 1) % neighbors.length].data.id,
        type: "RECORDED_CO_OCCURRENCE",
      },
    });
  }

  const predicted_links = includePredicted
    ? neighbors.slice(-3).map((n) => ({
        data: {
          source: centerId,
          target: n.data.id,
          confidence: +(0.6 + rnd() * 0.38).toFixed(3),
          type: "PREDICTED_COVERT_LINK",
        },
      }))
    : [];

  return {
    nodes: [center, ...neighbors],
    edges,
    predicted_links,
  };
}

export function MOCK_FIR_RESULT(filename = "uploaded_FIR.pdf") {
  const rnd = seededRandom(hashStr(filename + Date.now()));
  const extracted = [
    `${FIRST_NAMES[Math.floor(rnd() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(rnd() * LAST_NAMES.length)]}`,
    LOCATIONS[Math.floor(rnd() * LOCATIONS.length)],
    ORG_NAMES[Math.floor(rnd() * ORG_NAMES.length)],
    `${FIRST_NAMES[Math.floor(rnd() * FIRST_NAMES.length)]} ${LAST_NAMES[Math.floor(rnd() * LAST_NAMES.length)]}`,
  ];
  const hubs = MOCK_TOP_MASTERMINDS(3);
  const predicted_covert_links = extracted
    .filter((_, i) => i % 2 === 0)
    .map((name, i) => ({
      source: name,
      target: hubs[i % hubs.length].data.label,
      target_cluster: hubs[i % hubs.length].data.syndicate_cluster,
      confidence: +(0.75 + rnd() * 0.23).toFixed(3),
      type: "PREDICTED_COVERT_LINK",
    }));

  return {
    filename: filename || "uploaded_FIR.pdf",
    extracted_entities: extracted,
    predicted_covert_links,
    preview_text:
      "Demo mode (backend offline): showing a simulated extraction. On F.I.R. dated the complainant reported suspicious financial activity linked to persons of interest in the referenced locality, consistent with prior syndicate operating patterns...",
  };
}
