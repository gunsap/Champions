/**
 * Smart matching core: scores one Give against one Ask with no external AI.
 * Text is reduced to "concepts": stemmed words, with common business synonyms
 * folded together (hospital ~ healthcare ~ medical, CFO ~ finance head, ...).
 * Weighted components, each 0..1, are combined only where both sides gave data,
 * then scaled so that thin data cannot produce an inflated score.
 */

export type GiveLike = {
  title: string; description?: string | null; industry?: string | null; category?: string | null;
  targetDesignation?: string | null; targetCompanyType?: string | null; keywords?: string | null;
  geography?: string | null; memberCategory?: string | null;
};
export type AskLike = {
  title: string; description?: string | null; industry?: string | null; category?: string | null;
  targetCompany?: string | null; targetDesignation?: string | null; keywords?: string | null;
  expectedIntro?: string | null; geography?: string | null;
};

export type Thresholds = { excellent: number; strong: number; potential: number };
export const DEFAULT_THRESHOLDS: Thresholds = { excellent: 85, strong: 65, potential: 45 };

export function band(score: number, t: Thresholds = DEFAULT_THRESHOLDS) {
  if (score >= t.excellent) return { key: "excellent", label: "Excellent match" } as const;
  if (score >= t.strong) return { key: "strong", label: "Strong match" } as const;
  if (score >= t.potential) return { key: "potential", label: "Potential match" } as const;
  return { key: "low", label: "Low priority" } as const;
}

const STOP = new Set(`a an the and or of for to in on at by with from into about as is are be can will would could i we you my our your me us
they them their this that these those any some all who what which looking look need needs needed want wants seeking seek require requires
required help helping provide providing offer offering give get connect connection connections connecting contact contacts introduce
introduction introductions introducing intro intros refer referral referrals reference people person persons company companies business
businesses firm firms organisation organisations organization organizations other others like such etc also more new good best
chennai india tamil nadu tn local area areas based level kind type types sector sectors field fields`.split(/\s+/));

// Synonym groups: every word in a group maps to the group's first word.
const GROUPS: string[][] = [
  ["healthcare", "hospital", "hospitals", "health", "medical", "clinic", "clinics", "healthcare", "doctor", "doctors", "nursing", "diagnostic", "diagnostics"],
  ["pharma", "pharmaceutical", "pharmaceuticals", "drug", "drugs", "medicine", "medicines"],
  ["manufacturing", "manufacturer", "manufacturers", "manufacture", "factory", "factories", "plant", "plants", "industrial", "production", "msme", "sme"],
  ["realestate", "real-estate", "realty", "property", "properties", "builder", "builders", "developer-realestate", "promoter", "promoters", "apartment", "apartments", "villa", "plots", "land"],
  ["construction", "contractor", "contractors", "civil", "infrastructure", "infra", "interior", "interiors"],
  ["finance", "cfo", "accounts", "accounting", "finance-head", "treasury", "fund", "funding", "loan", "loans", "investor", "investors", "investment", "capital", "nbfc", "bank", "banks", "banking"],
  ["ceo", "md", "founder", "founders", "owner", "owners", "director", "directors", "proprietor", "proprietors", "chairman", "cxo", "cxos", "promoter-ceo", "head", "heads", "decision", "decisionmaker", "president"],
  ["hr", "human", "recruitment", "recruiting", "hiring", "talent", "manpower", "staffing", "payroll"],
  ["admin", "administrator", "administrators", "administration", "management", "manager", "managers", "operations"],
  ["procurement", "purchase", "purchasing", "buyer", "buyers", "sourcing", "vendor", "vendors", "supply"],
  ["it", "software", "erp", "sap", "crm", "technology", "tech", "digital", "cloud", "saas", "automation"],
  ["marketing", "branding", "brand", "advertising", "digital-marketing", "seo", "social", "media", "promotion"],
  ["education", "school", "schools", "college", "colleges", "university", "institution", "institutions", "training", "academy"],
  ["hospitality", "hotel", "hotels", "restaurant", "restaurants", "catering", "food", "cafe"],
  ["automobile", "automotive", "auto", "car", "cars", "vehicle", "vehicles", "dealer", "dealers", "dealership"],
  ["insurance", "insurer", "policy", "policies", "life", "general-insurance"],
  ["legal", "lawyer", "lawyers", "advocate", "advocates", "law", "compliance"],
  ["audit", "auditor", "auditors", "ca", "chartered", "tax", "taxation", "gst"],
  ["logistics", "transport", "transportation", "shipping", "freight", "courier", "warehouse", "warehousing"],
  ["textile", "textiles", "garment", "garments", "apparel", "fabric"],
  ["retail", "shop", "shops", "store", "stores", "showroom", "showrooms", "retailer", "retailers"],
  ["export", "exports", "exporter", "exporters", "import", "imports", "importer", "trading", "trader", "traders"],
  ["corporate", "corporates", "enterprise", "enterprises", "mnc", "mncs", "large"],
  ["event", "events", "wedding", "weddings", "conference", "exhibition"],
  ["solar", "energy", "power", "electrical", "renewable"],
  ["security", "cctv", "surveillance", "safety"],
];
const SYN = new Map<string, string>();
for (const g of GROUPS) for (const w of g) SYN.set(w, g[0]);

function stem(w: string) {
  if (w.length <= 4) return w;
  for (const suf of ["ations", "ation", "ings", "ing", "ers", "ies", "es", "er", "s", "ly"]) {
    if (w.endsWith(suf) && w.length - suf.length >= 4) return suf === "ies" ? w.slice(0, -3) + "y" : w.slice(0, -suf.length);
  }
  return w;
}

/** Text to a set of concepts. Multi-word phrases for real estate / human resources are joined first. */
export function concepts(text: string | null | undefined): Set<string> {
  const out = new Set<string>();
  if (!text) return out;
  const t = text.toLowerCase()
    .replace(/real[\s-]+estate/g, "realestate").replace(/human\s+resources?/g, "hr")
    .replace(/chartered\s+accountants?/g, "ca").replace(/\bfinance\s+heads?\b/g, "cfo").replace(/\bc\.?f\.?o\.?s?\b/g, "cfo")
    .replace(/\bm\.d\.?/g, "md").replace(/decision[\s-]+makers?/g, "ceo");
  for (const raw of t.split(/[^a-z0-9+&]+/)) {
    if (!raw || raw.length < 2 || STOP.has(raw) || /^\d+$/.test(raw)) continue;
    const direct = SYN.get(raw);
    if (direct) { out.add(direct); continue; }
    const s = stem(raw);
    const viaStem = SYN.get(s) ?? SYN.get(s + "s") ?? SYN.get(s + "e");
    out.add(viaStem ?? s);
  }
  return out;
}

const PRETTY: Record<string, string> = {
  realestate: "real estate", hr: "HR", it: "IT / software", ceo: "owners / CXOs", cfo: "finance heads",
  finance: "finance", admin: "management", pharma: "pharma", healthcare: "healthcare", ca: "CA",
};
const pretty = (c: string) => PRETTY[c] ?? c;

function overlap(a: Set<string>, b: Set<string>) {
  const shared: string[] = [];
  for (const x of a) if (b.has(x)) shared.push(x);
  return shared;
}
/** Share of `need` covered by `have` (0..1). */
function coverage(need: Set<string>, have: Set<string>) {
  if (need.size === 0) return 0;
  return overlap(need, have).length / need.size;
}

export type ScoreResult = { score: number; reasons: string[]; shared: string[] };

export function scoreMatch(g: GiveLike, a: AskLike): ScoreResult {
  const gAll = concepts([g.title, g.description, g.keywords, g.industry, g.category, g.targetDesignation, g.targetCompanyType].join(" "));
  const aCore = concepts([a.title, a.description, a.expectedIntro].join(" "));
  const aKeys = concepts(a.keywords);
  const gKeys = concepts([g.keywords, g.title].join(" "));
  const aAll = new Set([...aCore, ...aKeys, ...concepts([a.industry, a.targetCompany, a.targetDesignation, a.category].join(" "))]);

  const parts: { w: number; s: number }[] = [];
  const reasons: string[] = [];

  // 1. Keywords: what the Ask spells out, covered by the Give (35)
  const kwNeed = aKeys.size ? aKeys : aCore;
  const kwShared = overlap(kwNeed, gAll);
  const kwScore = kwNeed.size ? Math.min(1, kwShared.length / Math.min(kwNeed.size, 3)) : 0;
  parts.push({ w: 35, s: kwScore });

  // 2. Description text both ways (20)
  const textScore = Math.max(coverage(aCore, gAll), coverage(gKeys, aAll) * 0.9);
  parts.push({ w: 20, s: textScore });

  // 3. Industry (20)
  const gi = concepts(g.industry), ai = concepts(a.industry);
  if (ai.size || gi.size) {
    const s = ai.size && gi.size ? (overlap(ai, gi).length ? 1 : 0) : (overlap(ai.size ? ai : gi, ai.size ? gAll : aAll).length ? 0.7 : 0);
    parts.push({ w: 20, s });
    if (s > 0) reasons.push(`Same industry: ${[...(ai.size ? ai : gi)].map(pretty).join(", ")}`);
  }

  // 4. Business category asked for vs the Give's category / giver's category (10)
  const ac = concepts(a.category), gc = concepts([g.category, g.memberCategory].join(" "));
  if (ac.size) {
    const s = overlap(ac, gc).length ? 1 : overlap(ac, gAll).length ? 0.6 : 0;
    parts.push({ w: 10, s });
    if (s > 0) reasons.push(`Category asked for: ${a.category}`);
  }

  // 5. Target designation (10)
  const ad = concepts(a.targetDesignation), gd = concepts(g.targetDesignation);
  if (ad.size || gd.size) {
    const s = ad.size && gd.size ? (overlap(ad, gd).length ? 1 : 0) : (overlap(ad.size ? ad : gd, ad.size ? gAll : aAll).length ? 0.6 : 0);
    parts.push({ w: 10, s });
    if (s > 0) reasons.push(`Target contacts: ${[...overlap(ad.size ? ad : gd, ad.size ? (gd.size ? gd : gAll) : aAll)].map(pretty).join(", ") || (a.targetDesignation ?? g.targetDesignation)}`);
  }

  // 6. Company type (5)
  const at = concepts(a.targetCompany), gt = concepts(g.targetCompanyType);
  if (at.size && gt.size) {
    const s = overlap(at, gt).length ? 1 : 0;
    parts.push({ w: 5, s });
    if (s > 0) reasons.push(`Company type: ${g.targetCompanyType}`);
  }

  const wSum = parts.reduce((x, p) => x + p.w, 0);
  let score = parts.reduce((x, p) => x + p.w * p.s, 0) / wSum;

  const shared = overlap(aAll, gAll);
  // Confidence: thin evidence caps the score; one shared concept alone is at most "potential".
  if (shared.length === 0) score = Math.min(score, 0.2);
  else if (shared.length === 1) score = Math.min(score, 0.5 + 0.25 * coverage(aAll, gAll));
  else if (shared.length === 2) score = Math.min(score * 1.05, 0.9);
  else score = Math.min(1, score * 1.1);

  // Same geography is a small plus, different named cities a small minus.
  const gg = concepts(g.geography), ag = concepts(a.geography);
  if (gg.size && ag.size) {
    if (overlap(gg, ag).length) { score = Math.min(1, score + 0.03); reasons.push(`Same area: ${a.geography}`); }
    else score = Math.max(0, score - 0.05);
  }

  if (shared.length) reasons.unshift(`Both mention ${shared.slice(0, 4).map(pretty).join(", ")}`);
  return { score: Math.round(score * 100), reasons: [...new Set(reasons)].slice(0, 4), shared };
}
