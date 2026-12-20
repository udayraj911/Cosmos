import { defaultKnowledgeStore, normalizeQuestionKey, type KnowledgeBaseStore, type KnowledgeStoreSnapshot } from "./store.ts";
import type {
  KnowledgeMatchStrength,
  KnowledgeQaDifficulty,
  KnowledgeQaMatch,
  KnowledgeQaRecord,
  KnowledgeQaSearchResponse,
} from "./types.ts";

const STOPWORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
  "do", "does", "did", "can", "could", "will", "would", "shall", "should",
  "may", "might", "must", "have", "has", "had", "to", "of", "in", "on",
  "at", "for", "with", "by", "from", "as", "into", "like", "through",
  "after", "over", "between", "out", "against", "during", "without",
  "before", "under", "around", "among", "about", "what", "which", "who",
  "whom", "whose", "where", "when", "why", "how", "me", "my", "you", "your",
  "we", "our", "they", "their", "it", "its", "this", "that", "these", "those",
  "and", "or", "but", "if", "so", "than", "then", "also", "very", "just",
  "please", "tell", "explain", "describe", "give", "show", "know", "understand",
  "work", "works", "mean", "means", "meaning", "define", "definition", "simply",
  "simple", "briefly", "detail", "details", "example", "examples", "help", "need",
  "want", "get", "make", "used", "use", "using", "kind", "type", "way", "thing",
]);

// Scientific synonym groups so natural-language paraphrases & abbreviations hit saved Q&A records
const SYNONYM_GROUPS: ReadonlyArray<ReadonlyArray<string>> = [
  ["cme", "coronal mass ejection"],
  ["co2", "carbon dioxide"],
  ["ch4", "methane"],
  ["n2o", "nitrous oxide"],
  ["ghg", "greenhouse gas", "greenhouse gases"],
  ["sst", "sea surface temperature"],
  ["neo", "near earth object", "asteroid"],
  ["pha", "potentially hazardous asteroid"],
  ["au", "astronomical unit"],
  ["ly", "light year", "light years"],
  ["pc", "parsec"],
  ["cmb", "cosmic microwave background"],
  ["gw", "gravitational wave", "gravitational waves"],
  ["bh", "black hole", "black holes", "singularity", "event horizon"],
  ["ns", "neutron star", "pulsar", "magnetar"],
  ["wd", "white dwarf"],
  ["sn", "supernova", "supernovae"],
  ["hr", "hertzsprung russell"],
  ["jwst", "james webb"],
  ["hst", "hubble"],
  ["iss", "international space station"],
  ["isro", "indian space research organisation", "chandrayaan", "mangalyaan", "aditya"],
  ["nasa", "national aeronautics and space administration"],
  ["noaa", "national oceanic and atmospheric administration"],
  ["esa", "european space agency"],
  ["ml", "machine learning"],
  ["dl", "deep learning"],
  ["ai", "artificial intelligence"],
  ["nlp", "natural language processing"],
  ["cv", "computer vision"],
  ["llm", "large language model", "language model"],
  ["nn", "neural network", "neural networks"],
  ["cnn", "convolutional neural network"],
  ["rnn", "recurrent neural network"],
  ["dna", "deoxyribonucleic acid"],
  ["rna", "ribonucleic acid"],
  ["atp", "adenosine triphosphate"],
  ["ph", "acidity", "alkalinity", "acid base"],
  ["em", "electromagnetic"],
  ["uv", "ultraviolet"],
  ["ir", "infrared"],
  ["emf", "electromotive force", "voltage"],
  ["csv", "comma separated values", "spreadsheet"],
  ["sd", "standard deviation"],
  ["iqr", "interquartile range"],
  ["rmse", "root mean square error"],
  ["r2", "coefficient of determination", "r squared"],
  ["solar flare", "solar eruption", "xray flare"],
  ["aurora", "northern lights", "southern lights", "aurora borealis", "aurora australis"],
  ["global warming", "climate warming", "climate change"],
  ["ozone", "o3", "ozone layer"],
  ["gravity", "gravitational force", "gravitation"],
  ["orbit", "orbital", "revolution"],
  ["redshift", "red shift", "doppler shift"],
  ["blueshift", "blue shift"],
  ["exoplanet", "extrasolar planet"],
  ["webcam", "camera", "hand tracking", "gesture tracking"],
  ["jarvis", "assistant", "copilot"],
  ["login", "sign in", "signin", "authentication", "auth", "key portal"],
  ["signup", "sign up", "register", "registration", "create account"],
  ["logout", "sign out", "signout"],
  ["velocity", "speed"],
  ["mass", "weight"],
  ["temperature", "temp", "heat"],
  ["precipitation", "rainfall", "rain"],
  ["earthquake", "seismic", "quake", "tremor"],
  ["volcano", "volcanic", "eruption"],
  ["biodiversity", "species diversity", "ecosystem diversity"],
  ["deforestation", "forest loss", "logging"],
  ["renewable", "solar power", "wind energy", "clean energy"],
  ["uncertainty", "error bar", "margin of error"],
  ["outlier", "anomaly", "extreme value"],
];

const SYNONYM_MAP = new Map<string, string[]>();
for (const group of SYNONYM_GROUPS) {
  for (const term of group) {
    const norm = term.toLowerCase().trim();
    const list = SYNONYM_MAP.get(norm) ?? [];
    for (const other of group) {
      const otherNorm = other.toLowerCase().trim();
      if (otherNorm !== norm && !list.includes(otherNorm)) {
        list.push(otherNorm);
      }
    }
    SYNONYM_MAP.set(norm, list);
  }
}

function stemWord(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith("ies") && word.length > 4) return word.slice(0, -3) + "y";
  if (word.endsWith("es") && word.length > 4 && /(s|sh|ch|x|z)es$/.test(word)) {
    return word.slice(0, -2);
  }
  if (word.endsWith("ing") && word.length > 5) return word.slice(0, -3);
  if (word.endsWith("ed") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) return word.slice(0, -1);
  return word;
}

function tokenizeRaw(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/₂/g, "2")
    .replace(/₃/g, "3")
    .replace(/₄/g, "4")
    .replace(/₀/g, "0")
    .replace(/['’"“”`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);
}

function tokenizeContent(text: string): string[] {
  const raw = tokenizeRaw(text);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const tok of raw) {
    if (STOPWORDS.has(tok)) continue;
    const stemmed = stemWord(tok);
    if (!seen.has(tok)) {
      seen.add(tok);
      out.push(tok);
    }
    if (stemmed !== tok && stemmed.length >= 2 && !seen.has(stemmed)) {
      seen.add(stemmed);
      out.push(stemmed);
    }
  }
  return out;
}

/**
 * Bounded Damerau-Levenshtein distance for spelling-mistake tolerance.
 * Returns maxDist + 1 early when distance exceeds threshold.
 */
function damerauLevenshtein(a: string, b: string, maxDist: number): number {
  const lenA = a.length;
  const lenB = b.length;
  if (Math.abs(lenA - lenB) > maxDist) return maxDist + 1;
  if (a === b) return 0;

  const prevPrev = new Array<number>(lenB + 1).fill(0);
  const prev = new Array<number>(lenB + 1).fill(0);
  const curr = new Array<number>(lenB + 1).fill(0);

  for (let j = 0; j <= lenB; j++) prev[j] = j;

  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= lenB; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, prevPrev[j - 2] + 1);
      }
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= lenB; j++) {
      prevPrev[j] = prev[j];
      prev[j] = curr[j];
    }
  }
  return prev[lenB];
}

interface IndexedRecord {
  record: KnowledgeQaRecord;
  normQuestion: string;
  questionTokens: Set<string>;
  coreQuestionTokens: string[];
  keywordTokens: Set<string>;
  conceptTokens: Set<string>;
  subcategoryTokens: Set<string>;
  answerTokens: Set<string>;
  keywordsText: string;
  conceptsText: string;
  normAnswer: string;
}

export class LocalKnowledgeSearchEngine {
  private readonly store: KnowledgeBaseStore;
  private indexed: IndexedRecord[] = [];
  private exactQuestionMap = new Map<string, number>();
  private invertedIndex = new Map<string, Set<number>>();
  private vocabularyByLen = new Map<number, string[]>();
  private datasetVersion = "1.0.0";
  private built = false;

  constructor(store: KnowledgeBaseStore = defaultKnowledgeStore) {
    this.store = store;
    this.store.onChange((snap) => this.buildIndex(snap));
  }

  private ensureIndex(): void {
    if (!this.built) {
      this.buildIndex(this.store.load());
    }
  }

  public rebuild(): void {
    this.buildIndex(this.store.load(true));
  }

  private addToInverted(term: string, docIdx: number): void {
    let set = this.invertedIndex.get(term);
    if (!set) {
      set = new Set<number>();
      this.invertedIndex.set(term, set);
      if (term.length >= 4 && term.length <= 24) {
        let lenList = this.vocabularyByLen.get(term.length);
        if (!lenList) {
          lenList = [];
          this.vocabularyByLen.set(term.length, lenList);
        }
        lenList.push(term);
      }
    }
    set.add(docIdx);
  }

  private buildIndex(snap: KnowledgeStoreSnapshot): void {
    this.indexed = [];
    this.exactQuestionMap.clear();
    this.invertedIndex.clear();
    this.vocabularyByLen.clear();
    this.datasetVersion = snap.manifest.version;

    snap.records.forEach((record, idx) => {
      const normQuestion = normalizeQuestionKey(record.question);
      const qTokensArr = tokenizeContent(record.question);
      const kwText = record.keywords.join(" ");
      const kwTokensArr = tokenizeContent(kwText);
      const cText = record.relatedConcepts.join(" ");
      const cTokensArr = tokenizeContent(cText);
      const subTokensArr = tokenizeContent(`${record.category} ${record.subcategory}`);
      const ansTokensArr = tokenizeContent(record.answer.slice(0, 1200));

      const entry: IndexedRecord = {
        record,
        normQuestion,
        questionTokens: new Set(qTokensArr),
        coreQuestionTokens: qTokensArr,
        keywordTokens: new Set(kwTokensArr),
        conceptTokens: new Set(cTokensArr),
        subcategoryTokens: new Set(subTokensArr),
        answerTokens: new Set(ansTokensArr),
        keywordsText: normalizeQuestionKey(kwText),
        conceptsText: normalizeQuestionKey(cText),
        normAnswer: normalizeQuestionKey(record.answer.slice(0, 1200)),
      };

      this.indexed.push(entry);
      if (!this.exactQuestionMap.has(normQuestion)) {
        this.exactQuestionMap.set(normQuestion, idx);
      }

      for (const tok of entry.questionTokens) this.addToInverted(tok, idx);
      for (const tok of entry.keywordTokens) this.addToInverted(tok, idx);
      for (const tok of entry.conceptTokens) this.addToInverted(tok, idx);
      for (const tok of entry.subcategoryTokens) this.addToInverted(tok, idx);
      for (const tok of entry.answerTokens) this.addToInverted(tok, idx);
    });

    this.built = true;
  }

  private expandQueryTokens(queryNorm: string): {
    coreTerms: string[];
    expandedTerms: Map<string, number>; // term -> weight multiplier
    fuzzyCorrections: Map<string, string>;
  } {
    const coreTerms = tokenizeContent(queryNorm);
    const expandedTerms = new Map<string, number>();
    const fuzzyCorrections = new Map<string, string>();

    for (const term of coreTerms) {
      expandedTerms.set(term, 1.0);
    }

    // Phrase-level synonym expansions
    for (const [phrase, syns] of SYNONYM_MAP.entries()) {
      if (queryNorm.includes(phrase) && (phrase.includes(" ") || coreTerms.includes(phrase))) {
        for (const syn of syns) {
          for (const st of tokenizeContent(syn)) {
            if (!expandedTerms.has(st)) {
              expandedTerms.set(st, 0.72);
            }
          }
        }
      }
    }

    // Single-token spelling-mistake recovery when token is missing from vocabulary
    for (const term of coreTerms) {
      if (term.length < 4 || /^\d+$/.test(term) || this.invertedIndex.has(term)) continue;
      const maxDist = term.length >= 7 ? 2 : 1;
      let bestCandidate: string | null = null;
      let bestDist = maxDist + 1;
      let bestFreq = 0;

      for (let len = term.length - maxDist; len <= term.length + maxDist; len++) {
        const candidates = this.vocabularyByLen.get(len);
        if (!candidates) continue;
        for (const cand of candidates) {
          if (cand[0] !== term[0] && cand[1] !== term[0]) continue;
          const dist = damerauLevenshtein(term, cand, maxDist);
          if (dist > maxDist) continue;
          if (dist < bestDist) {
            bestDist = dist;
            bestCandidate = cand;
            bestFreq = this.invertedIndex.get(cand)?.size ?? 0;
          } else if (dist === bestDist) {
            const freq = this.invertedIndex.get(cand)?.size ?? 0;
            if (freq > bestFreq) {
              bestCandidate = cand;
              bestFreq = freq;
            }
          }
        }
      }

      if (bestCandidate) {
        fuzzyCorrections.set(term, bestCandidate);
        if (!expandedTerms.has(bestCandidate)) {
          expandedTerms.set(bestCandidate, 0.85);
        }
      }
    }

    return { coreTerms, expandedTerms, fuzzyCorrections };
  }

  public search(
    rawQuery: string,
    options?: {
      category?: string;
      difficulty?: KnowledgeQaDifficulty;
      limit?: number;
    },
  ): KnowledgeQaSearchResponse {
    const start = Date.now();
    this.ensureIndex();

    const limit = Math.max(1, Math.min(25, options?.limit ?? 5));
    const queryNorm = normalizeQuestionKey(rawQuery);
    if (!queryNorm) {
      return {
        query: rawQuery,
        strength: "none",
        topMatch: null,
        matches: [],
        latencyMs: Date.now() - start,
        datasetVersion: this.datasetVersion,
        totalIndexed: this.indexed.length,
      };
    }

    const filterCat = options?.category?.trim().toLowerCase() || "";
    const filterDiff = options?.difficulty;

    const passesFilter = (rec: KnowledgeQaRecord): boolean => {
      if (filterCat && rec.category.toLowerCase() !== filterCat) return false;
      if (filterDiff && rec.difficulty !== filterDiff) return false;
      return true;
    };

    const { coreTerms, expandedTerms, fuzzyCorrections } = this.expandQueryTokens(queryNorm);

    // Gather candidate indices from inverted index (fast O(matched docs))
    const candidateIndices = new Set<number>();
    const exactIdx = this.exactQuestionMap.get(queryNorm);
    if (exactIdx !== undefined) candidateIndices.add(exactIdx);

    for (const term of expandedTerms.keys()) {
      const postings = this.invertedIndex.get(term);
      if (postings) {
        for (const docIdx of postings) candidateIndices.add(docIdx);
      }
    }

    // Substring match fallback if query is short/unusual
    if (candidateIndices.size === 0 && queryNorm.length >= 4) {
      this.indexed.forEach((entry, idx) => {
        if (entry.normQuestion.includes(queryNorm) || entry.keywordsText.includes(queryNorm)) {
          candidateIndices.add(idx);
        }
      });
    }

    const scored: KnowledgeQaMatch[] = [];
    const totalDocs = Math.max(1, this.indexed.length);

    for (const idx of candidateIndices) {
      const entry = this.indexed[idx];
      if (!passesFilter(entry.record)) continue;

      let score = 0;
      const matchReasons: string[] = [];
      const matchedTerms = new Set<string>();

      // 1. Exact question match
      if (entry.normQuestion === queryNorm) {
        score += 100;
        matchReasons.push("exact_question");
      } else if (
        queryNorm.length >= 8 &&
        (entry.normQuestion.includes(queryNorm) || queryNorm.includes(entry.normQuestion))
      ) {
        score += 42;
        matchReasons.push("phrase_match");
      } else if (queryNorm.length >= 5 && entry.keywordsText.includes(queryNorm)) {
        score += 28;
        matchReasons.push("exact_keyword_phrase");
      } else if (queryNorm.length >= 5 && entry.conceptsText.includes(queryNorm)) {
        score += 22;
        matchReasons.push("concept_phrase");
      }

      // 2. Token-level IDF-weighted scoring across question, keywords, concepts, subcategory, answer
      let coreMatched = 0;
      const coreSet = new Set(coreTerms);
      // Use fuzzy-corrected token when checking core coverage
      const effectiveCore = new Set<string>();
      for (const ct of coreSet) {
        effectiveCore.add(ct);
        const corr = fuzzyCorrections.get(ct);
        if (corr) effectiveCore.add(corr);
      }

      for (const [term, weight] of expandedTerms.entries()) {
        const df = this.invertedIndex.get(term)?.size ?? 1;
        const idf = Math.log(1 + totalDocs / df);
        let hit = false;
        let termScore = 0;

        if (entry.questionTokens.has(term)) {
          termScore += 4.8 * idf * weight;
          hit = true;
        }
        if (entry.keywordTokens.has(term)) {
          termScore += 4.0 * idf * weight;
          hit = true;
        }
        if (entry.conceptTokens.has(term)) {
          termScore += 2.8 * idf * weight;
          hit = true;
        }
        if (entry.subcategoryTokens.has(term)) {
          termScore += 1.6 * idf * weight;
          hit = true;
        }
        if (entry.answerTokens.has(term)) {
          termScore += 0.9 * idf * weight;
          hit = true;
        }

        if (hit) {
          score += termScore;
          matchedTerms.add(term);
          if (effectiveCore.has(term) || (term.length >= 3 && entry.questionTokens.has(term))) {
            coreMatched += 1;
          }
        }
      }

      if (score <= 0) continue;

      // Deduplicate core coverage calculation
      const uniqueCoreMatched = coreTerms.filter((t) => {
        const corr = fuzzyCorrections.get(t);
        return (
          matchedTerms.has(t) ||
          (corr ? matchedTerms.has(corr) : false)
        );
      }).length;
      const coverage = coreTerms.length > 0 ? uniqueCoreMatched / coreTerms.length : 0;

      // Boost high question-term coverage (paraphrase accuracy!)
      const savedQOverlap =
        entry.coreQuestionTokens.length > 0
          ? entry.coreQuestionTokens.filter((qt) => matchedTerms.has(qt)).length /
            entry.coreQuestionTokens.length
          : 0;

      if (savedQOverlap >= 0.75 && coverage >= 0.5) {
        score += 24 * savedQOverlap;
        matchReasons.push("high_question_overlap");
      }

      score *= 0.65 + coverage * 0.7 + savedQOverlap * 0.35;
      if (fuzzyCorrections.size > 0 && matchedTerms.size > 0) {
        matchReasons.push("typo_recovered");
      }
      if (entry.record.verified) {
        score *= 1.04;
      }

      const rounded = Math.round(score * 100) / 100;
      const normalizedScore = Math.min(1, Math.round((rounded / 65) * 1000) / 1000);

      const isStrong =
        entry.normQuestion === queryNorm ||
        (coverage >= 0.66 && savedQOverlap >= 0.65 && rounded >= 22) ||
        (rounded >= 40 && coverage >= 0.55) ||
        (matchReasons.includes("phrase_match") && savedQOverlap >= 0.6);

      const isPartial = !isStrong && (rounded >= 10 || (coverage >= 0.45 && uniqueCoreMatched >= 1 && rounded >= 6));

      const strength: KnowledgeMatchStrength = isStrong ? "strong" : isPartial ? "partial" : "none";
      if (strength === "none") continue;

      if (matchReasons.length === 0) {
        matchReasons.push(coreMatched > 0 ? "keyword_match" : "synonym_match");
      }

      scored.push({
        record: entry.record,
        score: rounded,
        normalizedScore,
        strength,
        matchedTerms: [...matchedTerms].slice(0, 12),
        matchReasons,
      });
    }

    scored.sort((a, b) => b.score - a.score);
    const matches = scored.slice(0, limit);
    const topMatch = matches[0] ?? null;

    return {
      query: rawQuery,
      strength: topMatch?.strength ?? "none",
      topMatch,
      matches,
      latencyMs: Date.now() - start,
      datasetVersion: this.datasetVersion,
      totalIndexed: this.indexed.length,
    };
  }
}

export const defaultSearchEngine = new LocalKnowledgeSearchEngine();
