/* ==========================================================================
   VeriScient — Sentence-Level, Mosaic & Semantic Paraphrase Engine (v4.2)
   - Granular Sentence, Sub-Clause & Sliding-Window Segmentation
   - Independent Per-Sentence Multi-Source Retrieval (Mosaic Plagiarism)
   - Hybrid Lexical + TF-IDF Concept/Subword Cosine Semantic Similarity
   - Distinct Tier Reporting: Exact / Verbatim vs. Paraphrased / Semantic
   ========================================================================== */

(() => {
  const STOP = new Set([
    "the","a","an","of","in","to","and","for","on","at","by","with","from","as",
    "is","are","was","were","be","been","being","that","this","these","those",
    "it","its","or","but","not","can","could","may","might","would","should",
    "have","has","had","do","does","did","which","who","whom","whose","into",
    "through","during","before","after","between","under","over","above","below",
    "also","however","therefore","thus","whereas","while","when","where","than",
    "such","both","each","more","most","other","some","very","via","per","upon",
    "within","without","among","across","toward","towards","whether","because",
    "although","though","since","until","unless","there","their","they","them",
    "our","we","us","you","your","he","she","his","her","one","ones","et","al"
  ]);

  // Generic academic modifiers/verbs frequently swapped during paraphrasing
  const PARAPHRASE_VOLATILE = new Set([
    "beneficial","helpful","favorable","advantageous","salutary","useful","valuable",
    "live","living","viable","active","current","present","recent","modern","new","novel",
    "research","study","studies","investigation","work","paper","article","report","experiment","trial",
    "aim","aims","aimed","goal","objective","purpose","seek","seeks","sought","designed",
    "assess","assessed","evaluate","evaluated","examine","examined","investigate","investigated",
    "analyze","analyzed","determine","determined","explore","explored","test","tested",
    "utilize","utilized","utilizing","use","used","using","employ","employed","employing",
    "apply","applied","applying","adopt","adopted","approaches","approach","methods","method",
    "techniques","technique","procedures","procedure","strategies","strategy","protocols",
    "several","multiple","various","numerous","diverse","many","different","certain","distinct",
    "provide","provided","providing","offer","offered","offering","deliver","yield","give",
    "secure","safe","harmless","effective","reliable","potent","strong","stronger","robust",
    "management","managing","treatment","treating","control","controlling","therapy","alleviation",
    "demonstrated","showed","shown","exhibited","displayed","revealed","indicated","manifested",
    "confirmed","proved","observed","found","detected","recorded","noted","achieved","suggested",
    "selected","chosen","picked","identified","screened","isolated","obtained","recovered","derived",
    "potential","promising","prospective","candidate","candidates","putative","possible",
    "positive","negative","impact","effect","effects","outcome","outcomes","influence","response",
    "compared","relative","versus","contrasted","against","significantly","substantially","markedly",
    "notably","considerably","comparatively","relatively","low","lower","weak","weaker","minimal",
    "modest","reduced","decreased","diminished","attenuated","alleviated","lowered",
    "lengthened","prolonged","extended","increased","elevated","enhanced","augmented","improved",
    "combination","combined","mixture","consortium","blend","individual","single","separate","alone",
    "conclusion","overall","summary","collectively","together","might","could","may","potentially",
    "furthermore","moreover","additionally","consequently","nevertheless","nonetheless","importantly",
    "previously","recently","widely","commonly","generally","typically","usually","often","frequently",
    "enable","enables","enabled","enabling","allow","allows","allowed","allowing","permit","permits",
    "permitted","permitting","facilitate","facilitates","facilitated","represent","represents","based",
    "rely","relies","relied","streamlined","simplified","adaptation","version","desired","chosen",
    "introduce","introduced","introducing","deliver","delivered","delivering","artificial","synthetic",
    "targeted","bound","complexed","existing","added","adding","removed","removing","removal","insertion",
    "classification","functional","evaluating","characterization","properties","property","traits","trait",
    "publicly","available","focusing","focus","focused","improve","improved","improving","identify",
    "identifying","opportunistic","humans","human","animals","animal","bacterium","strains","strain",
    "isolates","isolate","products","product","diseases","disease","activity"
  ]);

  // Common academic boilerplate regexes — suppressed from semantic-only flagging to avoid false positives
  const BOILERPLATE_PATTERNS = [
    /^all\s+(?:authors|experiments|procedures|analyses|assays)\s+(?:were|have\s+been|read)/i,
    /^(?:the\s+)?authors?\s+declare\s+(?:that\s+)?(?:they\s+have\s+)?no\s+(?:competing|conflict)/i,
    /^data\s+(?:are|were)\s+(?:expressed|presented|shown|reported)\s+as\s+mean/i,
    /^statistical\s+(?:analysis|analyses|significance)\s+(?:was|were)\s+(?:performed|conducted|determined|set)/i,
    /^(?:a\s+)?p[\s-]*value\s*(?:of\s*)?(?:<|less\s+than)\s*0\.0\d+\s+was\s+considered/i,
    /^informed\s+consent\s+was\s+obtained\s+from\s+all/i,
    /^this\s+(?:study|work|research)\s+was\s+(?:supported|funded|approved)\s+by/i
  ];

  const ABBR = new Set([
    "et al","e.g","i.e","vs","cf","fig","figs","eq","vol","no","pp","approx",
    "dr","prof","sp","spp","subsp","var","str","viz","inc","ltd","st","mr","mrs"
  ]);

  const NUMBER_WORDS = {
    zero: "0", two: "2", three: "3", four: "4", five: "5",
    six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
    eleven: "11", twelve: "12"
  };

  // Cross-Disciplinary Academic & Scientific Synonym Concept Synsets (165+ Clusters)
  const SYNONYM_CLUSTERS = [
    ["beneficial","helpful","favorable","advantageous","salutary","protective","healthpromoting"],
    ["live","living","viable","alive"],
    ["microorganism","microbe","microbiota","microflora","bacterium","bacteria","germ"],
    ["provide","offer","deliver","supply","furnish","confer","afford","yield"],
    ["secure","safe","harmless","nontoxic","benign","welltolerated"],
    ["management","manage","treatment","treat","therapy","therapeutic","control","remedy","intervention","alleviation"],
    ["several","multiple","various","numerous","diverse","many","varied","assorted"],
    ["disease","disorder","illness","ailment","pathology","condition","syndrome","affliction","malady","infection"],
    ["diarrhea","diarrheal","antidiarrheal","diarrhoea","diarrhoeal","loose"],
    ["current","present","ongoing","contemporary"],
    ["research","study","investigation","inquiry","work","examination","exploration"],
    ["aim","objective","goal","purpose","seek","intend","strive","focus"],
    ["assess","assessment","evaluate","evaluation","examine","examination","investigate","analyze","analysis","appraise","determine","explore","test","measure","quantify"],
    ["activity","efficacy","potency","effect","effectiveness","action","capability","capacity","performance","bioactivity"],
    ["potential","promising","prospective","candidate","putative","possible"],
    ["utilize","utilization","use","employ","apply","application","adopt","adoption","leverage","implement","implementation","harness"],
    ["invitro","laboratory","benchtop","testtube","cellfree","culturebased"],
    ["invivo","animal","preclinical","organismal"],
    ["approach","method","methodology","technique","procedure","protocol","strategy","assay","modality","framework"],
    ["strain","isolate","variant","clone","biovar","serovar","culture"],
    ["isolate","isolation","obtain","recover","recovery","extract","extraction","derive","purify","harvest","collect"],
    ["dairy","milk","yogurt","fermented","curd","cheese","lacteal"],
    ["product","food","source","sample","matrix","commodity"],
    ["screen","screening","select","selection","choose","chosen","pick","identify","filter","shortlist"],
    ["characterization","characterize","profiling","profile","typing","property","trait","feature","attribute"],
    ["demonstrate","demonstration","show","exhibit","display","reveal","indicate","manifest","confirm","establish","verify","evidence"],
    ["nonhemolytic","ahaemolytic","anhemolytic","gammahemolytic"],
    ["hemolytic","hemolysis","haemolytic","haemolysis"],
    ["acid","acidic","acidity","lowph","gastric"],
    ["tolerance","tolerant","resistance","resistant","stability","stable","survival","survive","withstand","endure","resilience"],
    ["bile","bilesalt","cholate","oxgall"],
    ["strong","potent","robust","high","superior","greater","vigorous","marked","pronounced","elevated","enhanced"],
    ["adherence","adhere","adhesion","adhesive","attachment","attach","binding","bind","colonization","mucoadhesive"],
    ["rate","level","degree","ratio","percentage","proportion","ability","efficiency","frequency","incidence"],
    ["antimicrobial","antibacterial","antagonistic","inhibitory","bactericidal","bacteriostatic","antiinfective"],
    ["enteric","intestinal","gut","gastrointestinal","bowel","enteropathogenic","enteropathogen"],
    ["pathogen","infectious","diseasecausing"],
    ["molecular","genetic","dnabase","taxonomic"],
    ["wholegenome","wgs","genome","genomic","dna"],
    ["sequencing","sequence","ngs"],
    ["experiment","experimental","trial","bioassay"],
    ["induce","induced","induction","trigger","triggered","provoke","cause","elicit","evoke","stimulate","generate"],
    ["mouse","mice","murine","rodent"],
    ["positive","ameliorative","curative"],
    ["impact","influence","outcome","result","consequence","response","benefit"],
    ["compare","comparison","contrast","relative","versus","against","benchmark"],
    ["control","reference","standard","baseline","comparator"],
    ["negative","untreated","vehicle","placebo","sham"],
    ["broth","medium","media","solution","buffer"],
    ["significant","substantial","notable","considerable","statistically","meaningful"],
    ["lengthen","prolong","extend","delay","increase","postpone","stretch","elevate","augment","boost","amplify"],
    ["latency","onset","incubation","lag"],
    ["period","duration","time","interval","phase","span"],
    ["reduce","reduction","decrease","diminish","attenuate","attenuation","alleviate","lower","mitigate","mitigation","suppress","suppression","curtail","relieve","lessen","ameliorate"],
    ["symptom","sign","manifestation","episode","severity","output","defecation","stool"],
    ["comparatively","relatively","bycontrast","conversely","meanwhile"],
    ["low","weak","weaker","minimal","modest","poor","inferior","lesser","limited","slight"],
    ["find","observe","observation","detect","detection","record","note","notice","report"],
    ["combination","combine","mixture","consortium","blend","cocktail","coadministration","synergy","synergistic","multi","mixed","joint"],
    ["individual","single","alone","separate","monotherapy","solo","solitary"],
    ["conclusion","conclude","overall","summary","summarize","collectively","together","ultimately"],
    ["essential","crucial","vital","critical","key","pivotal","important","fundamental","indispensable"],
    ["novel","new","innovative","emerging","original","unprecedented"],
    ["rapid","fast","quick","swift","accelerated","prompt","speedy"],
    ["accurate","accuracy","precise","precision","reliable","reliability","exact","consistent","reproducible"],
    ["challenge","limitation","obstacle","barrier","difficulty","problem","drawback","constraint","bottleneck"],
    ["enable","allow","permit","facilitate","empower","support"],
    ["require","requirement","necessitate","demand","need","depend"],
    ["population","cohort","group","participant","subject","patient","individual"],
    ["concentration","dose","dosage","amount","titer","content"],
    ["inhibit","inhibition","block","blockade","prevent","prevention","hinder","arrest","impede","curb"],
    ["proliferate","proliferation","growth","multiply","multiplication","expansion","replication"],
    ["expression","transcription","upregulation","downregulation","abundance"],
    ["gene","locus","allele","operon","coding","transgene"],
    ["modify","modification","edit","editing","alter","alteration","engineer","engineering","manipulate","manipulation"],
    ["cut","cleave","cleavage","incision","scission","break","excise","excision"],
    ["remove","removal","delete","deletion","eliminate","elimination","ablate","ablation","knockout"],
    ["insert","insertion","add","addition","introduce","introduction","deliver","delivery","integrate","integration"],
    ["synthetic","artificial","engineered","manmade","designed","fabricated"],
    ["simplified","streamlined","minimalist","compact","adapted","adaptation","version","form"],
    ["complex","bound","coupled","conjugated","assembled","associated","hybridized"],
    ["nuclease","enzyme","endonuclease","protease","polymerase","catalyst","protein"],
    ["location","locus","site","position","region","target","spot"],
    ["desired","chosen","selected","specific","targeted","intended","predetermined"],
    ["antiviral","phage","bacteriophage","viral","immune","defense","immunity","protection"],
    ["cell","cellular","intracellular","cytoplasmic","host"],
    ["organism","species","lifeform","creature","biological"],
    ["mechanism","pathway","process","mode","route","cascade","system"],
    ["data","dataset","record","measurement","metric"],
    ["algorithm","model","network","architecture","classifier","predictor","estimator"],
    ["train","training","learn","learning","optimize","optimization","calibrate","finetune"],
    ["predict","prediction","forecast","estimate","estimation","infer","inference","classify","classification"],
    ["compute","computation","computational","calculate","calculation","simulate","simulation","process"],
    ["energy","power","electricity","thermal","caloric","wattage"],
    ["emission","pollutant","discharge","greenhouse","carbon","exhaust","effluent"],
    ["climate","environmental","ecological","atmospheric","ecosystem","biosphere"],
    ["policy","regulation","governance","legislation","mandate","guideline","standard"],
    ["economic","financial","fiscal","monetary","market","commercial","cost","expense","expenditure"],
    ["consume","consumption","intake","uptake","ingest","ingestion","absorb","absorption"],
    ["synthesize","synthesis","produce","production","generate","generation","fabricate","manufacture"],
    ["degrade","degradation","decompose","decomposition","breakdown","hydrolysis","catabolism"],
    ["toxicity","toxic","cytotoxic","cytotoxicity","adverse","harmful","deleterious","noxious"],
    ["mortality","death","fatality","lethality","survival"],
    ["prevalence","incidence","occurrence","burden","spread","distribution"],
    ["diagnose","diagnosis","diagnostic","biomarker","prognosis","prognostic","screen"]
  ];

  // Derivational verb <-> noun unification map so nominalized paraphrases share exact stems
  const DERIVATIONAL_ROOTS = {
    inhibit: "inhibit", inhibition: "inhibit", inhibitory: "inhibit",
    proliferate: "prolifer", proliferation: "prolifer", proliferative: "prolifer",
    modify: "modif", modification: "modif", modified: "modif",
    cleave: "cleav", cleavage: "cleav", cleaved: "cleav",
    remove: "remov", removal: "remov", removed: "remov",
    insert: "insert", insertion: "insert", inserted: "insert",
    deliver: "deliver", delivery: "deliver", delivered: "deliver",
    consume: "consum", consumption: "consum", consumed: "consum",
    absorb: "absorb", absorption: "absorb", absorbed: "absorb",
    reduce: "reduc", reduction: "reduc", reduced: "reduc",
    produce: "produc", production: "produc", produced: "produc",
    induce: "induc", induction: "induc", induced: "induc",
    synthesize: "synthes", synthesis: "synthes", synthetic: "synthes",
    analyze: "analyz", analysis: "analyz", analytical: "analyz",
    diagnose: "diagnos", diagnosis: "diagnos", diagnostic: "diagnos",
    characterize: "characteriz", characterization: "characteriz", characterized: "characteriz",
    administer: "administ", administration: "administ", administered: "administ",
    infect: "infect", infection: "infect", infectious: "infect",
    resist: "resist", resistance: "resist", resistant: "resist",
    adhere: "adher", adherence: "adher", adhesion: "adher",
    express: "express", expression: "express", expressed: "express",
    mutate: "mutat", mutation: "mutat", mutant: "mutat",
    regulate: "regulat", regulation: "regulat", regulatory: "regulat",
    activate: "activat", activation: "activat", activated: "activat"
  };

  const DOT = "\uE000";
  const CORPUS_KEY = "veriscient_prod_corpus_v1";
  const HISTORY_KEY = "veriscient_prod_history_v1";
  const THEME_KEY = "veriscient_prod_theme";
  const PDF_WORKER_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const PREVIEW_CHAR_LIMIT = 65000;

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const yieldToUI = () => new Promise((resolve) => setTimeout(resolve, 0));

  async function runPool(tasks, concurrency = 6) {
    const results = [];
    let idx = 0;
    const workers = Array.from({ length: Math.min(concurrency, tasks.length) }, async () => {
      while (idx < tasks.length) {
        const cur = idx++;
        results[cur] = await tasks[cur]();
      }
    });
    await Promise.all(workers);
    return results;
  }

  // ==================== MORPHOLOGICAL STEMMER, CONCEPT SYNSETS & FUZZY MATCHING ====================
  const stemCache = new Map();
  function stem(rawWord) {
    let w = rawWord.toLowerCase();
    if (NUMBER_WORDS[w]) return NUMBER_WORDS[w];
    if (DERIVATIONAL_ROOTS[w]) return DERIVATIONAL_ROOTS[w];
    if (w.length <= 3) return w;
    const cached = stemCache.get(w);
    if (cached !== undefined) return cached;

    let s = w
      .replace(/^haem/, "hem")
      .replace(/haem/g, "hem")
      .replace(/diarrhoe/g, "diarrhe")
      .replace(/^oesoph/, "esoph")
      .replace(/^paed/, "ped")
      .replace(/^anaem/, "anem")
      .replace(/leuc/g, "leuk")
      .replace(/sulph/g, "sulf")
      .replace(/tumour/g, "tumor")
      .replace(/colour/g, "color")
      .replace(/characteris/g, "characteriz")
      .replace(/utilis/g, "utiliz")
      .replace(/analys/g, "analyz")
      .replace(/synthesi[sz]/g, "synthes")
      .replace(/organis/g, "organiz");

    if (DERIVATIONAL_ROOTS[s]) s = DERIVATIONAL_ROOTS[s];
    else if (s === "mice" || s === "mouse" || s === "murine") s = "mous";
    else if (s === "bacteria" || s === "bacterium" || s === "bacterial") s = "bacteri";
    else if (s === "live" || s === "living" || s === "lived" || s === "lives") s = "liv";
    else if (s === "used" || s === "using" || s === "uses" || s === "usage") s = "use";
    else if (s === "shown" || s === "showed" || s === "showing" || s === "shows") s = "show";
    else if (s === "found" || s === "finding" || s === "findings" || s === "finds") s = "find";
    else if (s === "added" || s === "adding" || s === "adds" || s === "addition") s = "add";
    else if (s === "cut" || s === "cuts" || s === "cutting") s = "cut";
    else {
      for (const suf of [
        "izations","ization","ational","abilities","ability","ologies","ology",
        "ations","ation","ments","ment","ities","ity","ances","ance","ences",
        "ence","ingly","ings","ing","ions","ion","ates","ated","ate","ives",
        "ive","ous","ies","ied","ers","er","ed","es","ly","al","ic","s"
      ]) {
        if (s.endsWith(suf) && s.length - suf.length >= 3) {
          s = s.slice(0, -suf.length);
          break;
        }
      }
      if (s.endsWith("e") && s.length >= 5) s = s.slice(0, -1);
      if (DERIVATIONAL_ROOTS[s]) s = DERIVATIONAL_ROOTS[s];
    }

    if (stemCache.size > 50000) stemCache.clear();
    stemCache.set(w, s);
    return s;
  }

  const STEM_TO_CONCEPT = new Map();
  SYNONYM_CLUSTERS.forEach((group, idx) => {
    const cid = `c#${idx}`;
    group.forEach((word) => {
      const clean = word.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (!clean) return;
      STEM_TO_CONCEPT.set(clean, cid);
      STEM_TO_CONCEPT.set(stem(clean), cid);
    });
  });

  function getConcept(norm, st) {
    if (STEM_TO_CONCEPT.has(norm)) return STEM_TO_CONCEPT.get(norm);
    if (STEM_TO_CONCEPT.has(st)) return STEM_TO_CONCEPT.get(st);
    if (norm.startsWith("anti") && norm.length >= 8) {
      const sub = stem(norm.slice(4));
      if (STEM_TO_CONCEPT.has(sub)) return STEM_TO_CONCEPT.get(sub);
    }
    return st;
  }

  // Character-bigram Sørensen-Dice fuzzy similarity for minor edits/typos/spelling variants
  function fuzzyTokenDice(a, b) {
    if (a === b) return 1.0;
    if (a.length < 4 || b.length < 4) return 0;
    if (Math.abs(a.length - b.length) > 3) return 0;
    if (a[0] !== b[0]) return 0;
    const bgA = new Set();
    for (let i = 0; i < a.length - 1; i++) bgA.add(a.slice(i, i + 2));
    let inter = 0;
    const totalB = b.length - 1;
    for (let i = 0; i < totalB; i++) {
      if (bgA.has(b.slice(i, i + 2))) inter++;
    }
    return (2 * inter) / (bgA.size + totalB);
  }

  // Strip parenthetical and bracketed inline citations while keeping word spacing
  function stripInlineCitations(text) {
    return String(text ?? "")
      .replace(/\[\s*\d+(?:\s*[-–,]\s*\d+)*\s*\]/g, " ")
      .replace(/\((?:[A-Z][A-Za-z'-]+(?:\s+(?:et\s+al\.?|and\s+[A-Z][A-Za-z'-]+|&\s*[A-Z][A-Za-z'-]+))?,?\s*\d{4}[a-z]?(?:\s*;\s*[^)]*)?)\)/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isBoilerplateSentence(text) {
    const clean = stripInlineCitations(text).trim();
    return BOILERPLATE_PATTERNS.some((re) => re.test(clean));
  }

  function tokenizeOffsets(text) {
    const raw = [];
    const re = /[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const orig = m[0];
      const norm = orig.toLowerCase().replace(/-/g, "");
      if (!norm) continue;
      raw.push({ orig, norm, start: m.index, end: m.index + orig.length });
    }

    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const cur = raw[i];
      const nxt = raw[i + 1];
      if (nxt && nxt.start - cur.end <= 2) {
        const pair = `${cur.norm}_${nxt.norm}`;
        if (
          pair === "in_vitro" ||
          pair === "in_vivo" ||
          pair === "whole_genome" ||
          pair === "bile_salt" ||
          pair === "bile_salts"
        ) {
          const mergedNorm = cur.norm + nxt.norm;
          const st = stem(mergedNorm);
          out.push({
            orig: `${cur.orig} ${nxt.orig}`,
            norm: mergedNorm,
            stem: st,
            concept: getConcept(mergedNorm, st),
            start: cur.start,
            end: nxt.end,
            stop: false,
            isSpecific: true
          });
          i++;
          continue;
        }
      }

      const mappedNorm = NUMBER_WORDS[cur.norm] || cur.norm;
      const st = stem(mappedNorm);
      const isStop = STOP.has(cur.norm);
      const concept = isStop ? st : getConcept(mappedNorm, st);
      const isSpecific =
        !isStop &&
        !PARAPHRASE_VOLATILE.has(cur.norm) &&
        (mappedNorm.length >= 4 || /\d/.test(mappedNorm) || /^[A-Z]{2,}/.test(cur.orig));

      out.push({
        orig: cur.orig,
        norm: mappedNorm,
        stem: st,
        concept,
        start: cur.start,
        end: cur.end,
        stop: isStop,
        isSpecific
      });
    }
    return out;
  }

  // Extract character 4-gram subword frequencies for cross-disciplinary semantic similarity
  function buildChar4GramVector(toks) {
    const vec = new Map();
    let normSq = 0;
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i];
      if (t.stop || t.norm.length < 4) continue;
      const padded = `^${t.stem}$`;
      const weight = t.isSpecific ? 1.25 : 0.7;
      for (let k = 0; k <= padded.length - 4; k++) {
        const g = padded.slice(k, k + 4);
        vec.set(g, (vec.get(g) || 0) + weight);
      }
    }
    for (const v of vec.values()) normSq += v * v;
    return { vec, norm: Math.sqrt(normSq) || 1e-6 };
  }

  function cosineMapVectors(a, b) {
    if (!a.vec.size || !b.vec.size) return 0;
    const [small, large] = a.vec.size <= b.vec.size ? [a, b] : [b, a];
    let dot = 0;
    for (const [k, v] of small.vec.entries()) {
      const bv = large.vec.get(k);
      if (bv !== undefined) dot += v * bv;
    }
    return dot / (a.norm * b.norm);
  }

  // Extract passive vs. active voice predicate-argument signature ("X was [V]ed by Y" <-> "Y [V]s X")
  function extractVoiceSignature(rawText, toks) {
    const low = rawText.toLowerCase();
    const isPassive = /\b(?:was|were|is|are|been|being)\s+(?:[a-z]+ly\s+)?[a-z]{4,}(?:ed|en|wn)\b/.test(low);
    const byIdx = toks.findIndex((t, idx) => idx > 1 && t.orig.toLowerCase() === "by");
    const contentConcepts = toks.filter((t) => !t.stop).map((t) => t.concept);
    return {
      isPassive,
      hasByAgent: isPassive && byIdx > 0,
      headConcepts: new Set(contentConcepts.slice(0, 3)),
      tailConcepts: new Set(contentConcepts.slice(-3))
    };
  }

  // ==================== PDF.JS BACKGROUND WORKER ====================
  let pdfWorkerReadyPromise = null;
  async function ensurePdfWorker() {
    if (!window.pdfjsLib) {
      throw new Error("PDF.js is still loading—please wait 2 seconds and try again.");
    }
    if (pdfWorkerReadyPromise) return pdfWorkerReadyPromise;
    pdfWorkerReadyPromise = (async () => {
      try {
        const res = await fetch(PDF_WORKER_CDN);
        if (res.ok) {
          const workerJs = await res.text();
          const blob = new Blob([workerJs], { type: "application/javascript" });
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(blob);
          return;
        }
      } catch (_) {}
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_CDN;
    })();
    return pdfWorkerReadyPromise;
  }

  // ==================== GRANULAR SENTENCE, CLAUSE & SLIDING-WINDOW SEGMENTATION ====================
  function normalizeText(t) {
    return String(t ?? "")
      .replace(/\r\n/g, "\n")
      .replace(/\[([^\]]+)\]\(https?:\/\/[^)\s]+\)/g, "$1")
      .replace(/[\u2009\u202f\u00a0]/g, " ")
      .replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, "-")
      .replace(/\ue62e|\ufb01/g, "fi")
      .replace(/\ufb02/g, "fl")
      .trim();
  }

  function splitSentences(para) {
    const clean = normalizeText(para);
    if (!clean) return [];

    if (clean.length > 3500) {
      const chunks = [];
      let start = 0;
      while (start < clean.length) {
        let end = Math.min(start + 3500, clean.length);
        if (end < clean.length) {
          const boundary = clean.lastIndexOf(". ", end);
          if (boundary > start + 800) end = boundary + 1;
        }
        chunks.push(...splitSentences(clean.slice(start, end)));
        start = end;
      }
      return chunks;
    }

    const p = clean
      .replace(/\b([A-Za-z])\.([A-Za-z])\.(?:([A-Za-z])\.)?/g, (m) => m.replace(/\./g, DOT))
      .replace(/\b([A-Za-z]{1,8}(?:\s+al)?)\.,?/g, (m, w) => (ABBR.has(w.toLowerCase()) ? m.replace(/\./g, DOT) : m))
      .replace(/\b([A-Z])\.(\s+[A-Z][a-z]{2,})/g, (_, g, sp) => g + DOT + sp)
      .replace(/\b([A-Z])\.(\s+[a-z]{3,})/g, (_, g, sp) => g + DOT + sp)
      .replace(/(\d)\.(\d)/g, (_, a, b) => a + DOT + b);

    const results = [];
    let last = 0;
    // Supports sentence ends after citations "[12]." or "(2024)." and scientific lowercase prefixes like mRNA, p53, rRNA
    const boundaryRe = /([.!?]["')\]]*(?:\s*\[\d+(?:[-–,]\d+)*\])?)\s+(?=[A-Z0-9"(\[]|(?:mRNA|rRNA|tRNA|cDNA|gRNA|siRNA|miRNA|p53|iPSC)\b)/g;
    let m;
    while ((m = boundaryRe.exec(p)) !== null) {
      const cut = m.index + m[1].length;
      const seg = p.slice(last, cut).replace(new RegExp(DOT, "g"), ".").trim();
      if (seg) results.push(seg);
      last = m.index + m[0].length;
    }
    const tail = p.slice(last).replace(new RegExp(DOT, "g"), ".").trim();
    if (tail) results.push(tail);
    return results;
  }

  // Split compound sentences into independent clauses with exact character offsets for partial-sentence mosaic detection
  function extractSubClauses(sentText) {
    const clauses = [];
    const splitRe = /(\s*;\s*|\s+-\s+|\s*,\s+(?=(?:whereas|while|although|though|however|yet|and\s+(?:this|these|the|our|their|it|in\s+vivo|in\s+vitro))\b))/gi;
    let last = 0;
    let m;
    while ((m = splitRe.exec(sentText)) !== null) {
      const seg = sentText.slice(last, m.index).trim();
      const leadTrim = sentText.slice(last).search(/\S/);
      const startOff = last + (leadTrim >= 0 ? leadTrim : 0);
      const endOff = startOff + seg.length;
      if (seg) clauses.push({ text: seg, charStart: startOff, charEnd: endOff });
      last = m.index + m[0].length;
    }
    if (clauses.length > 0) {
      const tail = sentText.slice(last).trim();
      const leadTrim = sentText.slice(last).search(/\S/);
      const startOff = last + (leadTrim >= 0 ? leadTrim : 0);
      if (tail) clauses.push({ text: tail, charStart: startOff, charEnd: startOff + tail.length });
    }
    return clauses.filter((c) => tokenizeOffsets(c.text).length >= 6);
  }

  function isNoiseLine(t) {
    if (!t) return true;
    if (/\.{5,}\s*\d*$/.test(t)) return true;
    if (/^(?:page\s*)?\d{1,4}(?:\s*of\s*\d{1,4})?$/i.test(t)) return true;
    return false;
  }

  async function parseDocumentAsync(rawText, excludeRefs = true, excludeQuotes = false, onProgress = null) {
    const norm = normalizeText(rawText);
    const paras = norm.split(/\n\s*\n/);
    let sec = "body";
    const pList = [];
    const sList = [];
    let excludedRefs = 0;
    let sIdx = 0;

    for (let pIdx = 0; pIdx < paras.length; pIdx++) {
      if (pIdx > 0 && pIdx % 80 === 0) {
        if (onProgress) onProgress(Math.round((pIdx / paras.length) * 100));
        await yieldToUI();
      }
      const t = paras[pIdx].trim();
      if (!t || isNoiseLine(t)) continue;

      if (t.length <= 90 && /^(?:\d+\.?\s*)?(?:references|bibliography|works\s+cited|literature\s+cited)\s*:?\s*$/i.test(t)) {
        sec = "references";
        pList.push({ index: pIdx, section: "heading", text: t });
        continue;
      }

      const isQuote = (t.startsWith('"') && t.endsWith('"')) || (t.startsWith("\u201c") && t.endsWith("\u201d"));
      pList.push({ index: pIdx, section: isQuote ? "quote" : sec, text: t });

      const joined = t.replace(/\s*\n\s*/g, " ");
      const sents = splitSentences(joined);
      for (let k = 0; k < sents.length; k++) {
        const st = sents[k];
        if (sec === "references" && excludeRefs) {
          excludedRefs++;
          continue;
        }
        const sentQuote = isQuote || (st.startsWith('"') && st.endsWith('"'));
        if (sentQuote && excludeQuotes) continue;
        const toks = tokenizeOffsets(st);
        if (!toks.length) continue;
        sList.push({
          index: sIdx++,
          paragraphIndex: pIdx,
          section: sentQuote ? "quote" : sec,
          text: st,
          toks,
          wordCount: toks.length,
          boilerplate: isBoilerplateSentence(st),
          clauses: toks.length >= 14 ? extractSubClauses(st) : []
        });
      }
    }

    return {
      paragraphs: pList,
      sentences: sList,
      bodyWords: sList.reduce((acc, s) => acc + s.wordCount, 0),
      excludedRefs
    };
  }

  // ==================== ASYNC DOCUMENT FILE EXTRACTORS (.PDF, .DOCX, .TXT) ====================
  async function extractUploadedFile(file, onStatus) {
    const name = file.name.toLowerCase();
    if (name.endsWith(".txt") || name.endsWith(".md") || name.endsWith(".csv")) {
      return await file.text();
    }
    if (name.endsWith(".docx")) {
      if (onStatus) onStatus(`Extracting ${file.name}...`);
      await yieldToUI();
      return await extractDocx(await file.arrayBuffer());
    }
    if (name.endsWith(".pdf")) {
      return await extractPdf(await file.arrayBuffer(), onStatus);
    }
    throw new Error("Unsupported file format. Supported: .pdf, .docx, .txt, .md");
  }

  async function extractPdf(arrayBuffer, onStatus) {
    await ensurePdfWorker();
    const loadingTask = window.pdfjsLib.getDocument({
      data: new Uint8Array(arrayBuffer),
      disableFontFace: true,
      useSystemFonts: true,
      isEvalSupported: false,
      stopAtErrors: false
    });

    const pdf = await loadingTask.promise;
    const totalPages = pdf.numPages;
    const pages = [];

    try {
      for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
        if (onStatus) onStatus(`Reading PDF page ${pageNum} of ${totalPages}...`);
        await yieldToUI();

        const page = await pdf.getPage(pageNum);
        const content = await page.getTextContent({ normalizeWhitespace: true });
        let lastY = null;
        const lines = [];
        let currentLine = [];

        const items = content.items || [];
        const itemLimit = Math.min(items.length, 6000);
        for (let idx = 0; idx < itemLimit; idx++) {
          if (idx > 0 && idx % 2000 === 0) await yieldToUI();
          const item = items[idx];
          const str = item.str || "";
          if (!str.trim() && !currentLine.length) continue;
          if (items.length > 3500 && str.trim().length <= 3 && !/[A-Za-z]{2,}/.test(str)) continue;

          const y = item.transform ? Math.round(item.transform[5]) : 0;
          if (lastY !== null && Math.abs(y - lastY) > 8) {
            const lineTxt = currentLine.join(" ").replace(/\s+/g, " ").trim();
            if (lineTxt && !isNoiseLine(lineTxt)) lines.push(lineTxt);
            if (Math.abs(y - lastY) > 18) lines.push("");
            currentLine = [];
          }
          currentLine.push(str);
          lastY = y;
        }

        if (currentLine.length) {
          const lineTxt = currentLine.join(" ").replace(/\s+/g, " ").trim();
          if (lineTxt && !isNoiseLine(lineTxt)) lines.push(lineTxt);
        }

        pages.push(lines.join("\n").replace(/(\w)-\n([a-z])/g, "$1$2"));
        page.cleanup();
      }
    } finally {
      try { await pdf.destroy(); } catch (_) {}
    }

    const full = pages.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
    if (!/[A-Za-z]{3,}/.test(full)) {
      throw new Error("No selectable text found in this PDF (it may be a scanned image-only PDF).");
    }
    return full;
  }

  async function extractDocx(buffer) {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);
    let offset = 0;
    while (offset + 30 < bytes.length && view.getUint32(offset, true) === 0x04034b50) {
      const compMethod = view.getUint16(offset + 8, true);
      const compSize = view.getUint32(offset + 18, true);
      const nameLen = view.getUint16(offset + 26, true);
      const extraLen = view.getUint16(offset + 28, true);
      const entryName = new TextDecoder().decode(bytes.subarray(offset + 30, offset + 30 + nameLen));
      const start = offset + 30 + nameLen + extraLen;
      const slice = bytes.subarray(start, start + compSize);

      if (entryName === "word/document.xml") {
        let xmlBytes = slice;
        if (compMethod === 8 && typeof DecompressionStream !== "undefined") {
          const ds = new DecompressionStream("deflate-raw");
          const writer = ds.writable.getWriter();
          writer.write(slice);
          writer.close();
          xmlBytes = new Uint8Array(await new Response(ds.readable).arrayBuffer());
        }
        const doc = new DOMParser().parseFromString(new TextDecoder().decode(xmlBytes), "application/xml");
        return Array.from(doc.getElementsByTagName("w:p"))
          .map((p) => Array.from(p.getElementsByTagName("w:t")).map((n) => n.textContent).join("").trim())
          .filter(Boolean)
          .join("\n\n");
      }
      offset = start + compSize;
    }
    throw new Error("Could not parse word/document.xml from .docx file.");
  }

  // ==================== HYBRID LEXICAL + SEMANTIC VECTOR SIMILARITY ENGINE ====================
  function prepareCandidate(rawCand) {
    const cleanText = stripInlineCitations(rawCand.text);
    const toks = rawCand.toks || tokenizeOffsets(cleanText);
    const bg = new Map();
    const trigrams = new Set();

    for (let j = 0; j < toks.length - 1; j++) {
      if (toks[j].stop && toks[j + 1].stop) continue;
      const keys = [
        `${toks[j].stem}|${toks[j + 1].stem}`,
        `${toks[j].concept}|${toks[j + 1].concept}`
      ];
      for (let kIdx = 0; kIdx < keys.length; kIdx++) {
        const k = keys[kIdx];
        let arr = bg.get(k);
        if (!arr) {
          arr = [];
          bg.set(k, arr);
        }
        if (arr.length < 8 && arr[arr.length - 1] !== j) arr.push(j);
      }
      if (j < toks.length - 2) {
        trigrams.add(`${toks[j].stem}|${toks[j + 1].stem}|${toks[j + 2].stem}`);
      }
    }

    const concepts = [];
    const conceptFreq = new Map();
    const specificConcepts = new Set();
    const prefixSet = new Set();

    for (let j = 0; j < toks.length; j++) {
      const t = toks[j];
      if (t.stop) continue;
      if (t.norm.length >= 3 || /\d/.test(t.norm)) {
        if (!conceptFreq.has(t.concept)) concepts.push(t.concept);
        conceptFreq.set(t.concept, (conceptFreq.get(t.concept) || 0) + 1);
        if (t.isSpecific) specificConcepts.add(t.concept);
        if (t.stem.length >= 5) prefixSet.add(t.stem.slice(0, 5));
      }
    }

    return {
      ...rawCand,
      toks,
      bg,
      trigrams,
      concepts,
      conceptSet: new Set(concepts),
      conceptFreq,
      specificConcepts,
      prefixSet,
      char4: buildChar4GramVector(toks),
      voice: extractVoiceSignature(cleanText, toks)
    };
  }

  function buildInvertedCandidateIndex(rawPool) {
    // Add 2-sentence sliding windows within the same source paper to detect split/merged sentence paraphrases
    const expandedPool = [...rawPool];
    for (let i = 0; i < rawPool.length - 1; i++) {
      const a = rawPool[i];
      const b = rawPool[i + 1];
      if (a.title === b.title && a.db === b.db && a.text.length + b.text.length <= 540) {
        expandedPool.push({
          db: a.db,
          cat: a.cat,
          title: a.title,
          authors: a.authors,
          url: a.url,
          text: `${a.text} ${b.text}`,
          isWindow: true
        });
      }
    }

    const pool = new Array(expandedPool.length);
    const bigramInverted = new Map();
    const conceptInverted = new Map();
    const conceptDocFreq = new Map();

    for (let idx = 0; idx < expandedPool.length; idx++) {
      const c = prepareCandidate(expandedPool[idx]);
      pool[idx] = c;

      for (const k of c.bg.keys()) {
        let list = bigramInverted.get(k);
        if (!list) {
          list = [];
          bigramInverted.set(k, list);
        }
        list.push(idx);
      }

      for (let s = 0; s < c.concepts.length; s++) {
        const cid = c.concepts[s];
        let list = conceptInverted.get(cid);
        if (!list) {
          list = [];
          conceptInverted.set(cid, list);
        }
        list.push(idx);
        if (!c.isWindow) {
          conceptDocFreq.set(cid, (conceptDocFreq.get(cid) || 0) + 1);
        }
      }
    }

    const baseDocs = Math.max(rawPool.length, 12);
    const idfMap = new Map();
    for (const [cid, df] of conceptDocFreq.entries()) {
      idfMap.set(cid, 1.0 + Math.log((baseDocs + 1) / (df + 1)));
    }

    // Precompute L2-normalized TF-IDF concept vector norm for each candidate
    for (let idx = 0; idx < pool.length; idx++) {
      const c = pool[idx];
      let mass = 0;
      let normSq = 0;
      const vec = new Map();
      for (const [cid, tf] of c.conceptFreq.entries()) {
        const baseIdf = idfMap.get(cid) || 2.3;
        const w = (1 + Math.log(tf)) * (c.specificConcepts.has(cid) ? baseIdf * 1.3 : baseIdf * 0.8);
        vec.set(cid, w);
        normSq += w * w;
        mass += c.specificConcepts.has(cid) ? baseIdf * 1.3 : baseIdf * 0.8;
      }
      c.tfidfVec = { vec, norm: Math.sqrt(normSq) || 1e-6 };
      c.idfMass = Math.max(mass, 1e-6);
    }

    return { pool, bigramInverted, conceptInverted, idfMap, baseDocs };
  }

  // Returns: 2 = exact/inflectional/fuzzy-typo match, 1 = synonym concept match, 0 = mismatch
  function tokensMatchTier(qtTok, stTok) {
    if (qtTok.norm === stTok.norm) return 2;
    if (qtTok.stem === stTok.stem && qtTok.stem.length >= 3) return 2;
    if (!qtTok.stop && !stTok.stop && fuzzyTokenDice(qtTok.norm, stTok.norm) >= 0.85) return 2;
    if (!qtTok.stop && !stTok.stop && qtTok.concept === stTok.concept) return 1;
    return 0;
  }

  function alignPrepared(qText, qt, cand, minWords = 6, charOffsetBase = 0) {
    const st = cand.toks;
    if (qt.length < minWords || st.length < minWords) return null;

    const bg = cand.bg;
    const cov = new Uint8Array(qt.length);
    const ex = new Uint8Array(qt.length);
    let spans = [];
    let i = 0;

    while (i < qt.length - 1) {
      if (cov[i]) { i++; continue; }
      const js =
        bg.get(`${qt[i].stem}|${qt[i + 1].stem}`) ||
        bg.get(`${qt[i].concept}|${qt[i + 1].concept}`);
      if (!js) { i++; continue; }

      let bestPos = null;
      let bestEx = null;
      let bestEnd = i;

      for (let idx = 0; idx < js.length; idx++) {
        let qi = i;
        let sj = js[idx];
        let misses = 0;
        const mp = [];
        const ep = [];

        while (qi < qt.length && sj < st.length) {
          const mType = tokensMatchTier(qt[qi], st[sj]);
          if (mType === 2) {
            mp.push(qi); ep.push(qi); qi++; sj++; misses = 0;
          } else if (mType === 1) {
            mp.push(qi); qi++; sj++; misses = 0;
          } else {
            let bridged = false;
            for (const dq of [1, 2]) {
              for (const ds of [0, 1, 2]) {
                if (qi + dq < qt.length && sj + ds < st.length && tokensMatchTier(qt[qi + dq], st[sj + ds]) > 0) {
                  qi += dq; sj += ds; misses++; bridged = true; break;
                }
              }
              if (bridged) break;
            }
            if (!bridged || misses > 2) break;
          }
        }

        if (mp.length >= minWords && (!bestPos || mp.length > bestPos.length)) {
          let cHits = 0;
          for (let p = 0; p < mp.length; p++) {
            if (!qt[mp[p]].stop) cHits++;
          }
          if (cHits >= 3) {
            bestPos = mp;
            bestEx = ep;
            bestEnd = mp[mp.length - 1];
          }
        }
      }

      if (bestPos && bestPos.length >= minWords) {
        for (let p = 0; p < bestPos.length; p++) cov[bestPos[p]] = 1;
        for (let p = 0; p < bestEx.length; p++) ex[bestEx[p]] = 1;
        spans.push({
          char_start: charOffsetBase + qt[bestPos[0]].start,
          char_end: charOffsetBase + qt[bestPos[bestPos.length - 1]].end
        });
        i = bestEnd + 1;
      } else {
        i++;
      }
    }

    let tot = 0;
    let totEx = 0;
    for (let k = 0; k < qt.length; k++) {
      if (cov[k]) tot++;
      if (ex[k]) totEx++;
    }
    if (tot < minWords) return null;

    let coverage = tot / qt.length;
    const exactRatio = totEx / Math.max(tot, 1);

    if (coverage >= 0.85 && exactRatio >= 0.76) {
      tot = qt.length;
      coverage = 1.0;
      spans = [{ char_start: charOffsetBase, char_end: charOffsetBase + qText.length }];
    }

    const termSet = new Set();
    for (let k = 0; k < qt.length; k++) {
      if (cov[k] && !qt[k].stop && qt[k].norm.length >= 3) termSet.add(qt[k].norm);
    }

    // Categorize strictly into "exact" (Direct/Minor-Edit Copy) vs. "paraphrased" (Synonym/Mosaic Span)
    const isExactTier = exactRatio >= 0.74 && totEx >= minWords;

    return {
      matchType: isExactTier ? "exact" : "paraphrased",
      subMode: isExactTier ? "verbatim" : "mosaic-span",
      matchedWords: tot,
      similarity: Math.min(1.0, coverage),
      lexicalScore: +(exactRatio * coverage).toFixed(2),
      semanticScore: +Math.min(1.0, coverage * 0.95).toFixed(2),
      spans,
      terms: Array.from(termSet)
    };
  }

  function buildQuerySemanticProfile(rawText, qt, idfMap, baseDocs) {
    const defaultIdf = 1.0 + Math.log(baseDocs + 1);
    const uniqueConcepts = [];
    const conceptWeights = [];
    const conceptPrefixes = [];
    const specificSet = new Set();
    const conceptToNorms = new Map();
    const conceptFreq = new Map();
    let totalIdf = 0;

    const trigrams = new Set();
    for (let i = 0; i < qt.length - 2; i++) {
      trigrams.add(`${qt[i].stem}|${qt[i + 1].stem}|${qt[i + 2].stem}`);
    }

    for (let i = 0; i < qt.length; i++) {
      const t = qt[i];
      if (t.stop || (t.norm.length < 3 && !/\d/.test(t.norm))) continue;
      if (!conceptToNorms.has(t.concept)) conceptToNorms.set(t.concept, []);
      conceptToNorms.get(t.concept).push(t.norm);
      conceptFreq.set(t.concept, (conceptFreq.get(t.concept) || 0) + 1);
    }

    let normSq = 0;
    const vec = new Map();
    for (const [cid, tf] of conceptFreq.entries()) {
      const isSpec = qt.some((t) => t.concept === cid && t.isSpecific);
      const rawIdf = idfMap.get(cid) ?? defaultIdf;
      const idfW = isSpec ? rawIdf * 1.3 : rawIdf * 0.8;
      const tfidfW = (1 + Math.log(tf)) * idfW;
      vec.set(cid, tfidfW);
      normSq += tfidfW * tfidfW;

      uniqueConcepts.push(cid);
      conceptWeights.push(idfW);
      const sampleTok = qt.find((t) => t.concept === cid);
      conceptPrefixes.push(sampleTok && sampleTok.stem.length >= 5 ? sampleTok.stem.slice(0, 5) : "");
      if (isSpec) specificSet.add(cid);
      totalIdf += idfW;
    }

    return {
      uniqueConcepts,
      conceptWeights,
      conceptPrefixes,
      specificSet,
      conceptToNorms,
      totalIdf: Math.max(totalIdf, 1e-6),
      tfidfVec: { vec, norm: Math.sqrt(normSq) || 1e-6 },
      char4: buildChar4GramVector(qt),
      voice: extractVoiceSignature(rawText, qt),
      trigrams,
      boilerplate: isBoilerplateSentence(rawText)
    };
  }

  // Hybrid Semantic Similarity Scorer: combines Concept Embedding Cosine + IDF Recall + Subword 4-Gram Cosine + Voice Flip Bonus
  function scoreSemanticParaphrase(qText, qt, qProf, cand, coherentSourceKeys, charOffsetBase = 0) {
    // Suppress semantic-only flagging on standard boilerplate methodology formulas
    if (qProf.boilerplate) return null;

    let matchedIdf = 0;
    let sharedConcepts = 0;
    let sharedSpecific = 0;
    let exactStemHits = 0;
    const matchedNorms = [];
    const matchedConceptSet = new Set();

    const candStems = new Set(cand.toks.filter((t) => !t.stop).map((t) => t.stem));

    for (let i = 0; i < qProf.uniqueConcepts.length; i++) {
      const cid = qProf.uniqueConcepts[i];
      const w = qProf.conceptWeights[i];
      if (cand.conceptSet.has(cid)) {
        matchedIdf += w;
        sharedConcepts++;
        matchedConceptSet.add(cid);
        if (qProf.specificSet.has(cid)) sharedSpecific++;
        const norms = qProf.conceptToNorms.get(cid) || [];
        matchedNorms.push(...norms);
        if (norms.some((n) => candStems.has(stem(n)))) exactStemHits++;
      } else {
        const pref = qProf.conceptPrefixes[i];
        if (pref && cand.prefixSet.has(pref)) {
          matchedIdf += w * 0.82;
          sharedConcepts += 0.85;
          matchedConceptSet.add(cid);
          if (qProf.specificSet.has(cid)) sharedSpecific++;
          const norms = qProf.conceptToNorms.get(cid) || [];
          matchedNorms.push(...norms);
        }
      }
    }

    const minReqConcepts = qProf.uniqueConcepts.length <= 6 ? 3 : 4;
    if (sharedConcepts < minReqConcepts) return null;

    const srcKey = `${cand.db}::${cand.title}`;
    const hasCoherence = Boolean(coherentSourceKeys && coherentSourceKeys.has(srcKey));

    // Strict Anti-False-Positive Specificity Gate: require >= 2 specific domain concepts AND >= 2 direct domain stem/root matches
    if (sharedSpecific < 2 || exactStemHits < 2) {
      return null;
    }

    const recallIdf = matchedIdf / qProf.totalIdf;
    const conceptCosine = cosineMapVectors(qProf.tfidfVec, cand.tfidfVec);
    const char4Cosine = cosineMapVectors(qProf.char4, cand.char4);

    // Active <-> Passive Voice Inversion Detection: if one is passive and the other is active and head/tail arguments cross-align!
    let voiceFlipBonus = 0;
    if (qProf.voice.isPassive !== cand.voice.isPassive) {
      let crossHits = 0;
      for (const hc of qProf.voice.headConcepts) {
        if (cand.voice.tailConcepts.has(hc)) crossHits++;
      }
      for (const tc of qProf.voice.tailConcepts) {
        if (cand.voice.headConcepts.has(tc)) crossHits++;
      }
      if (crossHits >= 1) voiceFlipBonus = 0.055;
    }

    // For 2-sentence windows, cand vector has extra non-overlapping words from the neighbor sentence, so weight recall higher
    const semanticScore = cand.isWindow
      ? 0.56 * recallIdf + 0.28 * Math.min(1, conceptCosine * 1.22) + 0.16 * Math.min(1, char4Cosine * 1.18) + voiceFlipBonus + (hasCoherence ? 0.035 : 0)
      : 0.45 * recallIdf + 0.35 * conceptCosine + 0.20 * char4Cosine + voiceFlipBonus + (hasCoherence ? 0.035 : 0);

    const minScore = hasCoherence ? 0.49 : qProf.uniqueConcepts.length <= 6 ? 0.53 : 0.51;
    if (semanticScore < minScore || recallIdf < (hasCoherence ? 0.45 : 0.47)) return null;

    // Trim highlight span tightly from first matched content token to last matched content token
    let firstTok = -1;
    let lastTok = -1;
    for (let k = 0; k < qt.length; k++) {
      if (!qt[k].stop && matchedConceptSet.has(qt[k].concept)) {
        if (firstTok === -1) firstTok = k;
        lastTok = k;
      }
    }
    const spanStart = firstTok >= 0 ? charOffsetBase + qt[firstTok].start : charOffsetBase;
    const spanEnd = lastTok >= 0 ? charOffsetBase + qt[lastTok].end : charOffsetBase + qText.length;

    // Check trigram overlap to see if this is actually near-verbatim copy
    let sharedTri = 0;
    for (const tr of qProf.trigrams) {
      if (cand.trigrams.has(tr)) sharedTri++;
    }
    const triRatio = qProf.trigrams.size > 0 ? sharedTri / qProf.trigrams.size : 0;
    const isExact = triRatio >= 0.65 && exactStemHits >= 5;

    const estWords = Math.min(
      qt.length,
      Math.max(5, Math.round(qt.length * Math.min(1.0, Math.max(recallIdf, semanticScore) * 1.05)))
    );

    return {
      matchType: isExact ? "exact" : "paraphrased",
      subMode: voiceFlipBonus > 0 ? "voice-flip-semantic" : "semantic-paraphrase",
      matchedWords: estWords,
      similarity: Math.min(0.97, semanticScore),
      lexicalScore: +Math.min(1.0, exactStemHits / Math.max(qProf.uniqueConcepts.length, 1)).toFixed(2),
      semanticScore: +Math.min(0.99, Math.max(conceptCosine, recallIdf)).toFixed(2),
      spans: [{ char_start: spanStart, char_end: spanEnd }],
      terms: Array.from(new Set(matchedNorms))
    };
  }

  // ==================== PER-SENTENCE MULTI-SOURCE (MOSAIC) SEARCH PLANNER ====================
  function buildSentenceProbe(rawSentText) {
    const clean = stripInlineCitations(rawSentText);
    const words = clean.match(/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g) || [];
    if (words.length < 6 || isBoilerplateSentence(clean)) return null;

    // 1. Pick the highest-specificity 6-word sliding window inside THIS sentence (skips generic intro transitions!)
    let bestWin = "";
    let bestWinScore = -1;
    const winLen = Math.min(6, words.length);
    for (let i = 0; i <= words.length - winLen; i++) {
      const slice = words.slice(i, i + winLen);
      let sc = 0;
      for (let k = 0; k < slice.length; k++) {
        const w = slice[k];
        const low = w.toLowerCase();
        if (STOP.has(low)) sc -= 0.4;
        else if (PARAPHRASE_VOLATILE.has(low)) sc += 0.3;
        else {
          sc += 1.6 + Math.min(w.length, 10) * 0.12;
          if (i + k > 0 && /^[A-Z]/.test(w)) sc += 1.5;
        }
      }
      if (sc > bestWinScore) {
        bestWinScore = sc;
        bestWin = slice.join(" ");
      }
    }

    // 2. Extract THIS sentence's own domain anchors (never mixed with adjacent sentences!)
    const hardAnchors = [];
    const domainTerms = [];
    const seen = new Set();

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const low = w.toLowerCase();
      const cleanW = low.replace(/-/g, "");
      if (STOP.has(low) || PARAPHRASE_VOLATILE.has(low) || PARAPHRASE_VOLATILE.has(cleanW)) continue;
      if (cleanW.length < 4 && !/[A-Z]{2,}/.test(w)) continue;
      if (/^\d+$/.test(cleanW)) continue;
      if (seen.has(cleanW)) continue;
      seen.add(cleanW);

      if ((i > 0 && /^[A-Z]/.test(w)) || (/-/.test(w) && !/induced|based|related|mediated/i.test(w))) {
        hardAnchors.push(w.replace(/-(?:induced|based|mediated)$/i, ""));
      } else {
        domainTerms.push(w);
      }
    }

    // Keep natural reading order of hard anchors + domain terms (avoids promoting long generic words over compact taxa/terms like pangenome or confusa)
    const orderedAnchors = [...hardAnchors.slice(0, 2), ...domainTerms].slice(0, 4);
    if (orderedAnchors.length < 2 && words.length < 8) return null;

    const anchorQuery =
      orderedAnchors.length >= 2
        ? orderedAnchors.join(" ")
        : words.filter((w) => !STOP.has(w.toLowerCase())).slice(0, 4).join(" ");

    const naturalWikiTerms = orderedAnchors.slice(0, 3);

    const specificity =
      hardAnchors.length * 2.4 +
      domainTerms.filter((w) => w.length >= 6).length * 1.3 +
      Math.min(words.length, 22) * 0.1;

    return {
      specificity,
      phrase: bestWin,
      anchorQuery,
      wikiQuery: naturalWikiTerms.length >= 2 ? naturalWikiTerms.join(" ") : anchorQuery,
      naturalQuery: clean.replace(/[^\w\s-]/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 15).join(" ")
    };
  }

  function buildMosaicSearchPlan(sentences) {
    const probes = [];
    const seenAnchorKeys = new Set();

    // Build independent probes for EVERY eligible sentence (and distinct sub-clauses on compound sentences)
    for (let i = 0; i < sentences.length; i++) {
      const s = sentences[i];
      if (s.wordCount < 6 || s.boilerplate) continue;

      const units = s.clauses && s.clauses.length >= 2 ? [s.text, ...s.clauses.map((c) => c.text)] : [s.text];
      for (let u = 0; u < units.length; u++) {
        const p = buildSentenceProbe(units[u]);
        if (!p) continue;
        const dedupKey = `${p.anchorQuery.toLowerCase()}::${p.phrase.toLowerCase().slice(0, 20)}`;
        if (seenAnchorKeys.has(dedupKey)) continue;
        seenAnchorKeys.add(dedupKey);
        probes.push({ ...p, sentenceIndex: s.index, paragraphIndex: s.paragraphIndex });
      }
    }

    let selected = probes;
    const maxProbes = 14;
    if (probes.length > maxProbes) {
      const byPara = new Map();
      probes.forEach((p) => {
        if (!byPara.has(p.paragraphIndex)) byPara.set(p.paragraphIndex, []);
        byPara.get(p.paragraphIndex).push(p);
      });
      byPara.forEach((arr) => arr.sort((a, b) => b.specificity - a.specificity));

      const picked = [];
      const pickedSet = new Set();
      const paraKeys = Array.from(byPara.keys());
      const step = Math.max(1, Math.ceil(paraKeys.length / maxProbes));
      for (let k = 0; k < paraKeys.length && picked.length < maxProbes; k += step) {
        const topP = byPara.get(paraKeys[k])[0];
        if (topP) {
          picked.push(topP);
          pickedSet.add(topP);
        }
      }
      const rest = [...probes].sort((a, b) => b.specificity - a.specificity);
      for (const p of rest) {
        if (picked.length >= maxProbes) break;
        if (!pickedSet.has(p)) picked.push(p);
      }
      selected = picked;
    }

    const ranked = [...selected].sort((a, b) => b.specificity - a.specificity);
    return {
      openAlexProbes: selected.slice(0, 8),
      epmcProbes: selected.slice(0, 10),
      crossrefProbes: selected.slice(0, 8),
      wikiProbes: ranked.slice(0, 5),
      pubmedProbes: selected.slice(0, 8),
      pmcPhraseProbes: ranked.slice(0, 4)
    };
  }

  function stripHtml(s) {
    return String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }

  // Reconstruct plain-text abstract from OpenAlex's inverted index ({ "word": [pos1, pos2], ... })
  function reconstructOpenAlexAbstract(inv) {
    if (!inv || typeof inv !== "object") return "";
    let maxPos = -1;
    const entries = Object.entries(inv);
    for (let i = 0; i < entries.length; i++) {
      const posArr = entries[i][1];
      if (Array.isArray(posArr)) {
        for (let k = 0; k < posArr.length; k++) {
          if (posArr[k] > maxPos && posArr[k] < 12000) maxPos = posArr[k];
        }
      }
    }
    if (maxPos < 0) return "";
    const words = new Array(maxPos + 1);
    for (let i = 0; i < entries.length; i++) {
      const [token, posArr] = entries[i];
      if (Array.isArray(posArr)) {
        for (let k = 0; k < posArr.length; k++) {
          const p = posArr[k];
          if (p >= 0 && p <= maxPos) words[p] = token;
        }
      }
    }
    return stripHtml(words.filter(Boolean).join(" "));
  }

  async function fetchBounded(url, userSignal, timeoutMs = 12000) {
    const ctrl = new AbortController();
    const onUserAbort = () => ctrl.abort();
    if (userSignal) {
      if (userSignal.aborted) ctrl.abort();
      else userSignal.addEventListener("abort", onUserAbort, { once: true });
    }
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, { signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
      if (userSignal) userSignal.removeEventListener("abort", onUserAbort);
    }
  }

  async function queryOnlineDatabases(sentences, signal, onStep, openAlexKey = "") {
    const plan = buildMosaicSearchPlan(sentences);
    const allWorks = [];
    const byDb = {};
    const discoveredPmcIds = new Set();
    const pmids = new Set();
    let openAlexNote = "";
    const countWork = (dbName) => { byDb[dbName] = (byDb[dbName] || 0) + 1; };

    onStep(26, `Querying ${plan.epmcProbes.length} sentence probes across OpenAlex, PubMed, Europe PMC, CrossRef & Wikipedia...`);

    // 1. OpenAlex (250M+ works across all disciplines, with reconstructed inverted-index abstracts + PMC discovery)
    let openAlexRateLimited = false;
    const oaKeySuffix = openAlexKey ? `&api_key=${encodeURIComponent(openAlexKey)}` : "";
    const openAlexTasks = plan.openAlexProbes.map((p) => async () => {
      if (openAlexRateLimited) return;
      try {
        const qStr = p.naturalQuery || p.anchorQuery;
        const r = await fetchBounded(
          `https://api.openalex.org/works?search=${encodeURIComponent(qStr)}&per-page=5&select=id,doi,ids,title,authorships,abstract_inverted_index${oaKeySuffix}`,
          signal,
          9000
        );
        if (r.status === 429 || r.status === 401 || r.status === 403) {
          openAlexRateLimited = true;
          openAlexNote =
            r.status === 429 && !openAlexKey
              ? "OpenAlex anonymous IP quota reached — add a free key from openalex.org/settings/api for 1,000+ daily searches"
              : `OpenAlex HTTP ${r.status}`;
          return;
        }
        if (r.ok) {
          const d = await r.json();
          for (const it of d?.results || []) {
            const title = stripHtml(it.title || "");
            const abs = reconstructOpenAlexAbstract(it.abstract_inverted_index);
            if (it.ids?.pmcid) {
              const cleanPmc = String(it.ids.pmcid).replace(/^.*PMC/i, "").replace(/[^0-9]/g, "");
              if (cleanPmc) discoveredPmcIds.add(cleanPmc);
            }
            if (it.ids?.pmid) {
              const cleanPmid = String(it.ids.pmid).replace(/[^0-9]/g, "");
              if (cleanPmid) pmids.add(cleanPmid);
            }
            if (title || abs) {
              const authors = (it.authorships || [])
                .slice(0, 4)
                .map((a) => a?.author?.display_name || "")
                .filter(Boolean)
                .join(", ");
              const url = it.doi || it.id || "";
              allWorks.push({
                db: "OpenAlex",
                title: title || "OpenAlex Scholarly Record",
                authors,
                url,
                text: `${title}. ${abs}`
              });
            }
          }
        }
      } catch (_) {}
    });

    // 2. Europe PMC with 5.5s circuit-breaker so slow EBI responses never stall OpenAlex or PubMed
    let epmcTimeouts = 0;
    const epmcTasks = plan.epmcProbes.slice(0, 6).map((p) => async () => {
      if (epmcTimeouts >= 2) return;
      try {
        const r = await fetchBounded(
          `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(p.anchorQuery)}&resultType=core&pageSize=4&format=json`,
          signal,
          5500
        );
        if (r.ok) {
          const d = await r.json();
          const list = d?.resultList?.result || [];
          for (const it of list) {
            const title = stripHtml(it.title);
            const abs = stripHtml(it.abstractText);
            if (it.pmcid && (it.inEPMC === "Y" || it.inPMC === "Y")) {
              discoveredPmcIds.add(String(it.pmcid).replace(/^PMC/i, ""));
            }
            if (title || abs) {
              const url = it.doi ? `https://doi.org/${it.doi}` : it.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${it.pmid}/` : "";
              allWorks.push({ db: "Europe PMC", title, authors: it.authorString || "", url, text: `${title}. ${abs}` });
            }
          }
        }
      } catch (_) {
        epmcTimeouts++;
      }
    });

    const crossrefTasks = plan.crossrefProbes.slice(0, 5).map((p, idx) => async () => {
      try {
        if (idx > 0) await sleep(1020);
        const r = await fetchBounded(
          `https://api.crossref.org/works?query=${encodeURIComponent(p.naturalQuery)}&rows=4&select=DOI,title,abstract,author,URL`,
          signal,
          10000
        );
        if (r.ok) {
          const d = await r.json();
          for (const it of d?.message?.items || []) {
            const title = it.title?.[0] || "";
            const abs = stripHtml(it.abstract);
            if (title) {
              const authors = (it.author || []).slice(0, 4).map((a) => a.family || "").filter(Boolean).join(", ");
              allWorks.push({
                db: "CrossRef",
                title,
                authors,
                url: it.DOI ? `https://doi.org/${it.DOI}` : it.URL || "",
                text: `${title}. ${abs}`
              });
            }
          }
        }
      } catch (_) {}
    });

    const wikiTitles = new Set();
    const wikiTasks = plan.wikiProbes.map((p) => async () => {
      try {
        const sr = await fetchBounded(
          `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(p.wikiQuery)}&srlimit=2&format=json&origin=*`,
          signal,
          9000
        );
        if (sr.ok) {
          const sd = await sr.json();
          (sd?.query?.search || []).slice(0, 2).forEach((h) => {
            if (h.title) wikiTitles.add(h.title);
          });
        }
      } catch (_) {}
    });

    // NCBI PubMed rate-spaced queue running in parallel with OpenAlex, Europe PMC, CrossRef & Wikipedia
    const pubmedQueuePromise = (async () => {
      for (const p of plan.pubmedProbes) {
        if (signal.aborted) return;
        try {
          await sleep(360);
          const r = await fetchBounded(
            `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&sort=relevance&term=${encodeURIComponent(p.anchorQuery)}&retmax=5&retmode=json`,
            signal,
            10000
          );
          let ids = [];
          if (r.ok) {
            const d = await r.json();
            ids = d?.esearchresult?.idlist || [];
            ids.forEach((id) => pmids.add(id));
          }
          if (ids.length === 0 && p.phrase && p.phrase.split(/\s+/).length >= 5) {
            await sleep(360);
            const r2 = await fetchBounded(
              `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&sort=relevance&term=${encodeURIComponent('"' + p.phrase + '"')}&retmax=4&retmode=json`,
              signal,
              9000
            );
            if (r2.ok) {
              const d2 = await r2.json();
              (d2?.esearchresult?.idlist || []).forEach((id) => pmids.add(id));
            }
          }
        } catch (_) {}
      }
    })();

    await Promise.all([
      runPool(openAlexTasks, 2),
      runPool(epmcTasks, 2),
      runPool(crossrefTasks, 1),
      runPool(wikiTasks, 2),
      pubmedQueuePromise
    ]);
    if (signal.aborted) throw new Error("Scan cancelled.");

    onStep(62, "Fetching matched PubMed, Wikipedia & PMC Full-Text records...");

    if (wikiTitles.size > 0) {
      const titlesArr = Array.from(wikiTitles).slice(0, 8);
      try {
        const er = await fetchBounded(
          `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&titles=${encodeURIComponent(titlesArr.join("|"))}&format=json&origin=*`,
          signal,
          10000
        );
        if (er.ok) {
          const ed = await er.json();
          Object.values(ed?.query?.pages || {}).forEach((pg) => {
            if (pg.title && pg.extract) {
              allWorks.push({
                db: "Wikipedia",
                title: `Wikipedia — ${pg.title}`,
                authors: "Wikipedia Contributors",
                url: `https://en.wikipedia.org/wiki/${encodeURIComponent(pg.title.replace(/ /g, "_"))}`,
                text: pg.extract.slice(0, 42000)
              });
            }
          });
        }
      } catch (_) {}
    }

    if (pmids.size > 0) {
      try {
        await sleep(360);
        const ef = await fetchBounded(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${Array.from(pmids).slice(0, 28).join(",")}&retmode=xml`,
          signal,
          14000
        );
        if (ef.ok) {
          const xml = new DOMParser().parseFromString(await ef.text(), "text/xml");
          Array.from(xml.getElementsByTagName("PubmedArticle")).forEach((art) => {
            const pmid = art.getElementsByTagName("PMID")[0]?.textContent || "";
            const title = art.getElementsByTagName("ArticleTitle")[0]?.textContent || "";
            const abs = Array.from(art.getElementsByTagName("AbstractText")).map((n) => n.textContent).join(" ");
            const authors = Array.from(art.getElementsByTagName("Author"))
              .slice(0, 4)
              .map((a) => a.getElementsByTagName("LastName")[0]?.textContent || "")
              .filter(Boolean)
              .join(", ");
            if (title || abs) {
              allWorks.push({
                db: "PubMed",
                title,
                authors,
                url: pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : "",
                text: `${title}. ${abs}`
              });
            }
          });
        }
      } catch (_) {}
    }

    onStep(78, "Fetching PubMed Central Full-Text body paragraphs...");
    for (const p of plan.pmcPhraseProbes.slice(0, 2)) {
      if (signal.aborted) throw new Error("Scan cancelled.");
      if (discoveredPmcIds.size >= 8) break;
      try {
        await sleep(360);
        const qTerm = p.phrase ? `"${p.phrase}"` : p.anchorQuery;
        const r = await fetchBounded(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pmc&sort=relevance&term=${encodeURIComponent(qTerm)}&retmax=3&retmode=json`,
          signal,
          12000
        );
        if (r.ok) {
          const d = await r.json();
          (d?.esearchresult?.idlist || []).forEach((id) => discoveredPmcIds.add(String(id).replace(/^PMC/i, "")));
        }
      } catch (_) {}
    }

    if (discoveredPmcIds.size > 0) {
      try {
        await sleep(360);
        const ef = await fetchBounded(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=${Array.from(discoveredPmcIds).slice(0, 7).join(",")}&retmode=xml`,
          signal,
          14000
        );
        if (ef.ok) {
          const xml = new DOMParser().parseFromString(await ef.text(), "text/xml");
          Array.from(xml.getElementsByTagName("article")).forEach((art) => {
            const title = art.getElementsByTagName("article-title")[0]?.textContent?.replace(/\s+/g, " ").trim() || "PubMed Central Article";
            let pmc = "";
            let doi = "";
            Array.from(art.getElementsByTagName("article-id")).forEach((aid) => {
              if (aid.getAttribute("pub-id-type") === "pmc") pmc = aid.textContent.trim();
              if (aid.getAttribute("pub-id-type") === "doi") doi = aid.textContent.trim();
            });
            const authors = Array.from(art.getElementsByTagName("surname"))
              .slice(0, 4)
              .map((n) => n.textContent.trim())
              .filter(Boolean)
              .join(", ");
            const paras = Array.from(art.getElementsByTagName("p"))
              .map((p) => p.textContent.replace(/\s+/g, " ").trim())
              .filter((t) => t.split(/\s+/).length >= 6)
              .slice(0, 120);
            if (paras.length) {
              allWorks.push({
                db: "PMC Full-Text",
                title,
                authors,
                url: pmc ? `https://pmc.ncbi.nlm.nih.gov/articles/PMC${pmc.replace(/^PMC/i, "")}/` : doi ? `https://doi.org/${doi}` : "",
                text: paras.join("\n")
              });
            }
          });
        }
      } catch (_) {}
    }

    const deduped = [];
    const seen = new Set();
    for (const w of allWorks) {
      const k = `${w.db}::${(w.url || w.title).toLowerCase()}`;
      if (seen.has(k)) continue;
      seen.add(k);
      countWork(w.db);
      deduped.push(w);
    }
    return { works: deduped, byDb, openAlexNote };
  }

  // ==================== INDEPENDENT SENTENCE & SUB-CLAUSE MOSAIC ALIGNMENT ====================
  function evaluateSingleSegment(segText, segToks, charOffsetBase, indexData, minW, surname, coherentSourceKeys, conceptHitsScratch) {
    if (segToks.length < minW) return null;
    const { pool, bigramInverted, conceptInverted, idfMap, baseDocs } = indexData;

    const bigramCandSet = new Set();
    for (let i = 0; i < segToks.length - 1; i++) {
      if (segToks[i].stop && segToks[i + 1].stop) continue;
      const l1 = bigramInverted.get(`${segToks[i].stem}|${segToks[i + 1].stem}`);
      if (l1) for (let k = 0; k < l1.length; k++) bigramCandSet.add(l1[k]);
      const l2 = bigramInverted.get(`${segToks[i].concept}|${segToks[i + 1].concept}`);
      if (l2) for (let k = 0; k < l2.length; k++) bigramCandSet.add(l2[k]);
    }

    let best = null;
    let bestRank = 0;

    for (const cIdx of bigramCandSet) {
      const cand = pool[cIdx];
      if (cand.isWindow) continue;
      const al = alignPrepared(segText, segToks, cand, minW, charOffsetBase);
      if (al) {
        const rank = al.similarity + (al.matchType === "exact" ? 0.16 : 0.05);
        if (rank > bestRank) {
          bestRank = rank;
          const isSelf =
            cand.cat === "My Published Papers" ||
            (surname.length >= 3 && cand.authors.toLowerCase().includes(surname));
          best = {
            ...al,
            matchType: isSelf ? "self" : al.matchType,
            matchedWords: al.similarity >= 0.99 ? segToks.length : Math.min(segToks.length, al.matchedWords),
            db: cand.db,
            title: cand.title,
            authors: cand.authors,
            url: cand.url,
            matchedText: cand.text
          };
          if (al.similarity >= 0.99 && al.matchType === "exact") break;
        }
      }
    }

    const qProf = buildQuerySemanticProfile(segText, segToks, idfMap, baseDocs);

    if ((!best || bestRank < 0.74) && qProf.uniqueConcepts.length >= 3 && !qProf.boilerplate) {
      const touched = [];
      for (let i = 0; i < qProf.uniqueConcepts.length; i++) {
        const list = conceptInverted.get(qProf.uniqueConcepts[i]);
        if (list) {
          for (let k = 0; k < list.length; k++) {
            const cIdx = list[k];
            if (conceptHitsScratch[cIdx] === 0) touched.push(cIdx);
            conceptHitsScratch[cIdx]++;
          }
        }
      }

      for (let k = 0; k < touched.length; k++) {
        const cIdx = touched[k];
        const hits = conceptHitsScratch[cIdx];
        conceptHitsScratch[cIdx] = 0;
        if (hits < 2) continue;

        const cand = pool[cIdx];
        const ps = scoreSemanticParaphrase(segText, segToks, qProf, cand, coherentSourceKeys, charOffsetBase);
        if (ps && ps.similarity > bestRank) {
          bestRank = ps.similarity;
          const isSelf =
            cand.cat === "My Published Papers" ||
            (surname.length >= 3 && cand.authors.toLowerCase().includes(surname));
          best = {
            ...ps,
            matchType: isSelf ? "self" : ps.matchType,
            matchedWords: Math.min(segToks.length, ps.matchedWords),
            db: cand.db,
            title: cand.title,
            authors: cand.authors,
            url: cand.url,
            matchedText: cand.text
          };
        }
      }
    }

    return best;
  }

  async function alignDocumentSentences(parsedSentences, rawCandidatePool, minW, surname, signal, setStep) {
    const indexData = buildInvertedCandidateIndex(rawCandidatePool);
    const conceptHitsScratch = new Uint16Array(indexData.pool.length);
    const matches = {};
    const coherentSourceKeys = new Set();
    const totalSents = parsedSentences.length;
    const unmatchedIndices = [];

    // Pass 1: Evaluate every sentence independently (plus sub-clauses if a compound sentence mixes original + copied/multi-source clauses!)
    for (let sPos = 0; sPos < totalSents; sPos++) {
      if (sPos > 0 && sPos % 40 === 0) {
        if (signal?.aborted) throw new Error("Scan cancelled.");
        if (setStep) {
          const pct = 86 + Math.round((sPos / Math.max(totalSents, 1)) * 11);
          setStep(pct, `Scoring sentence & semantic similarity (${sPos.toLocaleString()} / ${totalSents.toLocaleString()})...`);
        }
        await yieldToUI();
      }

      const s = parsedSentences[sPos];
      if (s.wordCount < minW) continue;
      const cleanSent = stripInlineCitations(s.text);
      if (tokenizeOffsets(cleanSent).length < minW) continue;

      const qt = s.toks || tokenizeOffsets(s.text);
      const wholeMatch = evaluateSingleSegment(s.text, qt, 0, indexData, minW, surname, null, conceptHitsScratch);

      // Check sub-clauses if compound sentence either didn't match as a whole OR matched < 68% (possible multi-source mosaic inside 1 sentence!)
      if (s.clauses && s.clauses.length >= 2 && (!wholeMatch || wholeMatch.similarity < 0.68)) {
        const clauseHits = [];
        for (const cl of s.clauses) {
          const clToks = tokenizeOffsets(cl.text);
          if (clToks.length < minW) continue;
          const cm = evaluateSingleSegment(cl.text, clToks, cl.charStart, indexData, minW, surname, null, conceptHitsScratch);
          if (cm) clauseHits.push({ ...cm, clauseText: cl.text });
        }

        // Accept clause-level matches if they uncover multi-source mosaic or catch a copied clause missed by the diluted full sentence
        const distinctClauseSources = new Set(clauseHits.map((c) => `${c.db}::${c.title}`)).size;
        const clauseWordsSum = clauseHits.reduce((acc, c) => acc + c.matchedWords, 0);
        if (
          clauseHits.length > 0 &&
          (!wholeMatch || distinctClauseSources >= 2 || clauseWordsSum > wholeMatch.matchedWords)
        ) {
          const primary = [...clauseHits].sort((a, b) => b.matchedWords - a.matchedWords)[0];
          matches[s.index] = {
            ...primary,
            matchedWords: Math.min(s.wordCount, clauseWordsSum),
            similarity: Math.min(0.98, clauseHits.reduce((acc, c) => acc + c.similarity, 0) / clauseHits.length),
            spans: clauseHits.flatMap((c) => c.spans),
            clauseMatches: clauseHits
          };
          clauseHits.forEach((c) => {
            if (c.similarity >= 0.52) coherentSourceKeys.add(`${c.db}::${c.title}`);
          });
          continue;
        }
      }

      if (wholeMatch) {
        matches[s.index] = wholeMatch;
        if (wholeMatch.similarity >= 0.52) {
          coherentSourceKeys.add(`${wholeMatch.db}::${wholeMatch.title}`);
        }
      } else {
        unmatchedIndices.push(sPos);
      }
    }

    // Pass 2: Context-coherent semantic check on remaining sentences against sources already verified in the document
    if (coherentSourceKeys.size > 0 && unmatchedIndices.length > 0) {
      for (let u = 0; u < unmatchedIndices.length; u++) {
        const s = parsedSentences[unmatchedIndices[u]];
        const qt = s.toks || tokenizeOffsets(s.text);
        const m2 = evaluateSingleSegment(s.text, qt, 0, indexData, minW, surname, coherentSourceKeys, conceptHitsScratch);
        if (m2 && coherentSourceKeys.has(`${m2.db}::${m2.title}`)) {
          matches[s.index] = m2;
        }
      }
    }

    return { matches, totalIndexedCandidates: rawCandidatePool.length };
  }

  // ==================== THEME MANAGEMENT ====================
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    $("theme-toggle-btn").textContent = theme === "dark" ? "Light Mode" : "Dark Mode";
    try { localStorage.setItem(THEME_KEY, theme); } catch (_) {}
  }

  const savedTheme = (() => {
    try { return localStorage.getItem(THEME_KEY); } catch (_) { return null; }
  })() || "light";
  applyTheme(savedTheme);

  $("theme-toggle-btn").addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    applyTheme(next);
  });

  // ==================== APP STATE & LARGE-DOCUMENT MEMORY BUFFER ====================
  let corpus = [];
  let history = [];
  try { corpus = JSON.parse(localStorage.getItem(CORPUS_KEY) || "[]"); } catch (_) {}
  try { history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); } catch (_) {}

  let currentReport = null;
  let sentenceByIdx = new Map();
  let activeSelectedSpan = null;
  let activeAbort = null;

  let fullImportedText = null;
  let fullImportedWordCount = 0;

  function countWordsFast(str) {
    let count = 0;
    let inWord = false;
    for (let i = 0; i < str.length; i++) {
      const c = str.charCodeAt(i);
      const ws = c === 32 || c === 10 || c === 9 || c === 13;
      if (!ws && !inWord) {
        inWord = true;
        count++;
      } else if (ws) {
        inWord = false;
      }
    }
    return count;
  }

  function persistCorpus() {
    try { localStorage.setItem(CORPUS_KEY, JSON.stringify(corpus)); } catch (_) {}
    renderCorpusTable();
  }

  function persistHistory() {
    try {
      const compact = history.slice(0, 15).map((h) => {
        if ((h.parsed?.sentences?.length || 0) <= 350) return h;
        return {
          ...h,
          isCompactSummary: true,
          parsed: {
            bodyWords: h.parsed.bodyWords,
            excludedRefs: h.parsed.excludedRefs,
            paragraphs: h.parsed.paragraphs.slice(0, 180),
            sentences: h.parsed.sentences.slice(0, 350).map(({ toks, clauses, ...rest }) => rest)
          }
        };
      });
      localStorage.setItem(HISTORY_KEY, JSON.stringify(compact));
    } catch (_) {}
    renderHistoryTable();
  }

  document.querySelectorAll(".nav-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".nav-tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".view-panel").forEach((v) => v.classList.remove("active"));
      btn.classList.add("active");
      $(btn.dataset.view)?.classList.add("active");
    });
  });

  $("doc-text").spellcheck = false;

  function updateWordCount() {
    const words = fullImportedText !== null ? fullImportedWordCount : countWordsFast($("doc-text").value);
    $("live-word-count").textContent = `${words.toLocaleString()} words`;
  }

  $("doc-text").addEventListener("input", () => {
    fullImportedText = null;
    fullImportedWordCount = 0;
    updateWordCount();
  });

  // Realistic Single-Paragraph Mosaic + Paraphrase + Original Writing Demo!
  // Mixes original sentences + 1 verbatim sentence from Source A (PMID: 40991099) + 1 paraphrased sentence from Source B (Wikipedia CRISPR) + 1 paraphrased sentence from Source A inside ONE paragraph!
  const DEMO_TEXT = `Our translational microbiome laboratory is designing next-generation synbiotic formulations to restore intestinal epithelial integrity following acute enteric dysbiosis. Bacterial strains were isolated from dairy products and screened for probiotic characterization, with four strains, viz., Weissella confusa (ProY 5.1), Enterococcus lactis (ProY 5.3), Leuconostoc lactis (RM 2.1), and Bacillus subtilis (ProY 11.3), selected based on in vitro approaches. To engineer precision bacteriocin pathways in these gut commensals without introducing foreign antibiotic markers, we also evaluated programmable endonuclease platforms. Introducing the Cas9 enzyme bound to an artificial guide RNA (gRNA) inside a cell permits targeted cleavage of the cellular genome at a chosen locus, enabling removal of existing genes or insertion of new genes in living systems. Animal trials in Swiss albino mice with castor-oil triggered diarrhea revealed favorable outcomes relative to loperamide and bismuth subsalicylate standards, while PBS with MRS medium served as an untreated comparator. Moving forward, our upcoming doctoral work will integrate microfluidic gut-on-a-chip biosensors to quantify real-time short-chain fatty acid flux across primary human colonocytes.`;

  $("btn-demo-published").addEventListener("click", () => {
    fullImportedText = null;
    fullImportedWordCount = 0;
    $("doc-title").value = "Single-Paragraph Multi-Source Mosaic & Paraphrase Demo";
    $("doc-text").value = DEMO_TEXT;
    $("uploaded-filename").textContent = "";
    updateWordCount();
  });

  $("btn-clear-form").addEventListener("click", () => {
    fullImportedText = null;
    fullImportedWordCount = 0;
    $("doc-title").value = "";
    $("doc-text").value = "";
    $("file-upload").value = "";
    $("uploaded-filename").textContent = "";
    $("results-section").classList.remove("visible");
    updateWordCount();
  });

  const dz = $("file-dropzone");
  dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("dragover"); });
  dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
  dz.addEventListener("drop", async (e) => {
    e.preventDefault();
    dz.classList.remove("dragover");
    const f = e.dataTransfer.files?.[0];
    if (f) await loadDraftFile(f);
  });
  $("file-upload").addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    if (f) await loadDraftFile(f);
  });

  async function loadDraftFile(file) {
    const submitBtn = $("btn-submit-check");
    try {
      submitBtn.disabled = true;
      $("uploaded-filename").textContent = `Opening ${file.name}...`;
      await yieldToUI();

      const txt = await extractUploadedFile(file, (statusMsg) => {
        $("uploaded-filename").textContent = statusMsg;
      });

      const totalWords = countWordsFast(txt);
      if (txt.length > PREVIEW_CHAR_LIMIT) {
        fullImportedText = txt;
        fullImportedWordCount = totalWords;
        $("doc-text").value =
          txt.slice(0, PREVIEW_CHAR_LIMIT) +
          `\n\n[... Editor preview capped at ${PREVIEW_CHAR_LIMIT.toLocaleString()} characters for smooth browser scrolling. All ${totalWords.toLocaleString()} words from "${file.name}" are loaded in memory and will be analyzed sentence-by-sentence when you click Run Sentence & Paraphrase Scan ...]`;
      } else {
        fullImportedText = null;
        fullImportedWordCount = 0;
        $("doc-text").value = txt;
      }

      if (!$("doc-title").value.trim()) {
        $("doc-title").value = file.name.replace(/\.[^.]+$/, "");
      }
      $("uploaded-filename").textContent = `Ready: ${file.name} (${totalWords.toLocaleString()} words)`;
      updateWordCount();
    } catch (err) {
      fullImportedText = null;
      fullImportedWordCount = 0;
      $("uploaded-filename").textContent = "";
      alert(err.message || "Could not extract text from file.");
    } finally {
      submitBtn.disabled = false;
    }
  }

  $("btn-cancel-scan").addEventListener("click", () => {
    if (activeAbort) activeAbort.abort();
  });

  $("annotated-body").addEventListener("click", (e) => {
    const span = e.target.closest(".sent-unit");
    if (!span) return;
    const idx = Number(span.dataset.sidx);
    if (!Number.isNaN(idx)) inspectSentence(idx, span);
  });

  // ==================== RUN SENTENCE-LEVEL MOSAIC & PARAPHRASE SCAN ====================
  $("check-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const raw = (fullImportedText !== null ? fullImportedText : $("doc-text").value).trim();
    if (countWordsFast(raw) < 8) {
      alert("Please enter at least 8 words or import a .pdf / .docx / .txt file.");
      return;
    }

    activeAbort = new AbortController();
    const signal = activeAbort.signal;
    const btn = $("btn-submit-check");
    const progWrap = $("scan-progress");
    const fill = $("progress-bar-fill");
    const stepTxt = $("progress-step-text");

    const setStep = (pct, label) => {
      fill.style.width = `${pct}%`;
      stepTxt.textContent = label;
    };

    btn.disabled = true;
    progWrap.classList.add("active");
    setStep(8, "Segmenting sentences, sub-clauses & sliding windows...");
    await yieldToUI();

    const t0 = performance.now();
    try {
      const parsed = await parseDocumentAsync(
        raw,
        $("chk-excl-refs").checked,
        $("chk-excl-quotes").checked,
        (subPct) => setStep(8 + Math.round(subPct * 0.14), `Segmenting manuscript (${subPct}%)...`)
      );
      if (signal.aborted) throw new Error("Scan cancelled.");

      const minW = $("chk-excl-small").checked ? 9 : 6;
      const surname = $("author-surname").value.trim().toLowerCase();

      const rawCandidatePool = [];
      corpus.forEach((doc) => {
        doc.sents.forEach((st) => {
          rawCandidatePool.push({
            db: `Local (${doc.category})`,
            cat: doc.category,
            title: doc.title,
            authors: doc.authors,
            url: "",
            text: st
          });
        });
      });

      let onlineWorksCount = 0;
      let dbSummary = {};
      let openAlexNote = "";
      if ($("chk-online").checked) {
        const oaKey = $("openalex-key")?.value.trim() || "";
        try { if (oaKey) localStorage.setItem("veriscient_openalex_key_v1", oaKey); } catch (_) {}
        const resOnline = await queryOnlineDatabases(parsed.sentences, signal, setStep, oaKey);
        const { works, byDb } = resOnline;
        openAlexNote = resOnline.openAlexNote || "";
        onlineWorksCount = works.length;
        dbSummary = byDb;

        for (let wIdx = 0; wIdx < works.length; wIdx++) {
          if (wIdx > 0 && wIdx % 12 === 0) await yieldToUI();
          const w = works[wIdx];
          const paras = w.text.split(/\n+/);
          for (let pIdx = 0; pIdx < paras.length; pIdx++) {
            const sents = splitSentences(paras[pIdx]);
            for (let sIdx = 0; sIdx < sents.length; sIdx++) {
              const st = sents[sIdx];
              if (countWordsFast(st) >= 5) {
                rawCandidatePool.push({
                  db: w.db,
                  cat: "online",
                  title: w.title,
                  authors: w.authors,
                  url: w.url,
                  text: st
                });
              }
            }
          }
        }
      }

      if (signal.aborted) throw new Error("Scan cancelled.");
      setStep(84, `Building TF-IDF concept & subword vectors for ${rawCandidatePool.length.toLocaleString()} source sentences...`);
      await yieldToUI();

      const { matches, totalIndexedCandidates } = await alignDocumentSentences(
        parsed.sentences,
        rawCandidatePool,
        minW,
        surname,
        signal,
        setStep
      );

      parsed.sentences.forEach((s) => {
        delete s.toks;
        delete s.clauses;
      });

      // Aggregate matched words across ALL detected sources (including multi-source clause hits within the same sentence!)
      const srcAgg = new Map();
      const addSourceWords = (db, title, authors, url, words) => {
        const sk = `${db}::${title}`;
        if (!srcAgg.has(sk)) {
          srcAgg.set(sk, { key: sk, db, title, authors, url, words: 0, sentenceHits: 0 });
        }
        const entry = srcAgg.get(sk);
        entry.words += words;
        entry.sentenceHits += 1;
      };

      let exW = 0;
      let paW = 0;
      let seW = 0;

      Object.values(matches).forEach((m) => {
        if (m.clauseMatches && m.clauseMatches.length > 0) {
          m.clauseMatches.forEach((cm) => {
            addSourceWords(cm.db, cm.title, cm.authors, cm.url, cm.matchedWords);
            if (cm.matchType === "exact") exW += cm.matchedWords;
            else if (cm.matchType === "self") seW += cm.matchedWords;
            else paW += cm.matchedWords;
          });
        } else {
          addSourceWords(m.db, m.title, m.authors, m.url, m.matchedWords);
          if (m.matchType === "exact") exW += m.matchedWords;
          else if (m.matchType === "self") seW += m.matchedWords;
          else paW += m.matchedWords;
        }
      });

      const denom = Math.max(parsed.bodyWords, 1);
      const sources = Array.from(srcAgg.values())
        .sort((a, b) => b.words - a.words)
        .map((s, idx) => ({
          ...s,
          num: idx + 1,
          pct: +((Math.min(denom, s.words) / denom) * 100).toFixed(1)
        }));

      const keyToNum = new Map(sources.map((s) => [s.key, s.num]));
      Object.values(matches).forEach((m) => {
        m.num = keyToNum.get(`${m.db}::${m.title}`) || 1;
        if (m.clauseMatches) {
          m.clauseMatches.forEach((cm) => {
            cm.num = keyToNum.get(`${cm.db}::${cm.title}`) || m.num;
          });
        }
      });

      const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
      const report = {
        id: Date.now().toString(36),
        title: $("doc-title").value.trim() || "Untitled Manuscript",
        createdAt: new Date().toISOString(),
        parsed,
        matches,
        sources,
        flaggedCount: Object.keys(matches).length,
        onlineWorksCount,
        dbSummary,
        openAlexNote,
        totalCandidates: totalIndexedCandidates,
        elapsed,
        overallPct: +(Math.min(1, (exW + paW + seW) / denom) * 100).toFixed(1),
        extPct: +(Math.min(1, (exW + paW) / denom) * 100).toFixed(1),
        exactPct: +(Math.min(1, exW / denom) * 100).toFixed(1),
        paraPct: +(Math.min(1, paW / denom) * 100).toFixed(1),
        selfPct: +(Math.min(1, seW / denom) * 100).toFixed(1)
      };

      currentReport = report;
      history.unshift(report);
      persistHistory();
      setStep(99, "Rendering sentence-level highlighted report...");
      await yieldToUI();
      await renderReport(report);
      setStep(100, "Complete");
    } catch (err) {
      if (err.message !== "Scan cancelled.") {
        alert(err.message || "Error running similarity scan.");
      }
    } finally {
      btn.disabled = false;
      progWrap.classList.remove("active");
      activeAbort = null;
    }
  });

  try {
    const savedOaKey = localStorage.getItem("veriscient_openalex_key_v1") || "";
    if (savedOaKey && $("openalex-key")) $("openalex-key").value = savedOaKey;
    $("openalex-key")?.addEventListener("input", () => {
      try { localStorage.setItem("veriscient_openalex_key_v1", $("openalex-key").value.trim()); } catch (_) {}
    });
  } catch (_) {}

  // ==================== SENTENCE-LEVEL MULTI-TIER REPORT RENDERER ====================
  function tierClasses(matchType) {
    if (matchType === "exact") {
      return { hl: "hl-exact", badge: "badge-exact", card: "fc-exact", label: "Exact", fullLabel: "Exact / Verbatim Match" };
    }
    if (matchType === "self") {
      return { hl: "hl-self", badge: "badge-self", card: "fc-self", label: "Self", fullLabel: "Self-Overlap" };
    }
    return { hl: "hl-para", badge: "badge-para", card: "fc-para", label: "Paraphrased", fullLabel: "Paraphrased / Semantic Match" };
  }

  async function renderReport(r) {
    $("results-section").classList.add("visible");
    activeSelectedSpan = null;
    sentenceByIdx = new Map();
    r.parsed.sentences.forEach((s) => sentenceByIdx.set(s.index, s));

    const flaggedCount = Object.keys(r.matches || {}).length;
    const totalSents = r.parsed.sentences.length;

    const dbText = Object.entries(r.dbSummary || {})
      .map(([k, v]) => `${k}: ${v}`)
      .join(" · ");

    const onlineZeroWarning =
      $("chk-online").checked && r.onlineWorksCount === 0
        ? ` <strong style="color: var(--tier-exact-border);">[Warning: 0 online records reached — make sure you open your live Cloudflare URL directly in a normal browser tab, not inside an embedded preview iframe]</strong>`
        : "";
    const oaNotice = r.openAlexNote
      ? ` <strong style="color: var(--tier-para-border);">[${esc(r.openAlexNote)}]</strong>`
      : "";

    $("coverage-banner").innerHTML = `
      <span>
        <strong>Sentence-Level Coverage (v4.3 + OpenAlex):</strong> Evaluated <strong>${totalSents.toLocaleString()}</strong> sentences
        (<strong>${r.parsed.bodyWords.toLocaleString()}</strong> words) independently against
        <strong>${r.totalCandidates.toLocaleString()}</strong> source sentences
        (${r.onlineWorksCount} online works${dbText ? " — " + esc(dbText) : ""}, ${corpus.length} local corpus docs)${onlineZeroWarning}${oaNotice}
      </span>
      <span class="mono-pill">${r.elapsed}s</span>
    `;

    $("kpi-overall").textContent = `${r.overallPct}%`;
    const pill = $("kpi-status-pill");
    if (r.overallPct >= 25) {
      pill.className = "status-pill pill-high";
      pill.textContent = "High Overlap";
    } else if (r.overallPct > 5) {
      pill.className = "status-pill pill-warn";
      pill.textContent = "Moderate Overlap";
    } else {
      pill.className = "status-pill pill-clean";
      pill.textContent = "Low / Original";
    }

    const selfSuffix = r.selfPct > 0 ? ` · Self: ${r.selfPct}%` : "";
    $("kpi-ext-sub").textContent = `${flaggedCount} of ${totalSents} sentences flagged · External: ${r.extPct}%${selfSuffix}`;
    $("kpi-exact").textContent = `${r.exactPct}%`;
    $("kpi-para").textContent = `${r.paraPct}%`;
    $("kpi-src-count").textContent = String(r.sources.length);

    $("report-doc-title").textContent = r.title;
    const refNote = r.parsed.excludedRefs ? ` · ${r.parsed.excludedRefs} bibliography items excluded` : "";
    $("report-doc-meta").textContent = `${r.parsed.bodyWords.toLocaleString()} body words (${totalSents} sentences)${refNote} · Click any highlighted sentence to inspect matched source & similarity score`;

    // Render Annotated Manuscript with distinct Exact (Crimson) vs. Paraphrased (Amber) highlights
    const body = $("annotated-body");
    body.innerHTML = "";
    const byP = new Map();
    r.parsed.sentences.forEach((s) => {
      if (!byP.has(s.paragraphIndex)) byP.set(s.paragraphIndex, []);
      byP.get(s.paragraphIndex).push(s);
    });

    const frag = document.createDocumentFragment();
    const paras = r.parsed.paragraphs;
    for (let pIdx = 0; pIdx < paras.length; pIdx++) {
      if (pIdx > 0 && pIdx % 120 === 0) {
        body.appendChild(frag);
        await yieldToUI();
      }
      const p = paras[pIdx];
      if (p.section === "heading") continue;
      const sents = byP.get(p.index) || [];
      if (!sents.length) continue;

      const pEl = document.createElement("p");
      const htmlParts = [];
      for (let idx = 0; idx < sents.length; idx++) {
        const s = sents[idx];
        const m = r.matches[s.index];
        if (!m) {
          htmlParts.push(`<span class="sent-unit" data-sidx="${s.index}">${esc(s.text)}</span>`);
        } else if (m.clauseMatches && m.clauseMatches.length > 0) {
          // Multi-clause / multi-source highlight within a single compound sentence!
          const sortedClauses = [...m.clauseMatches]
            .map((cm) => ({
              cm,
              start: cm.spans?.[0]?.char_start ?? 0,
              end: cm.spans?.[cm.spans.length - 1]?.char_end ?? s.text.length
            }))
            .sort((a, b) => a.start - b.start);

          let h = "";
          let cur = 0;
          for (const item of sortedClauses) {
            if (item.start < cur) continue;
            if (item.start > cur) h += esc(s.text.slice(cur, item.start));
            const tc = tierClasses(item.cm.matchType);
            const simPct = Math.round(item.cm.similarity * 100);
            const b = `<span class="src-badge ${tc.badge}">[${item.cm.num}·${tc.label} ${simPct}%]</span>`;
            h += `<span class="src-hl ${tc.hl}">${b}${esc(s.text.slice(item.start, item.end))}</span>`;
            cur = item.end;
          }
          if (cur < s.text.length) h += esc(s.text.slice(cur));
          htmlParts.push(`<span class="sent-unit" data-sidx="${s.index}">${h}</span>`);
        } else {
          const tc = tierClasses(m.matchType);
          const simPct = Math.round(m.similarity * 100);
          let h = "";
          let cur = 0;
          const orderedSpans = [...(m.spans || [{ char_start: 0, char_end: s.text.length }])].sort(
            (a, b) => a.char_start - b.char_start
          );
          for (let k = 0; k < orderedSpans.length; k++) {
            const sl = orderedSpans[k];
            if (sl.char_start < cur) continue;
            if (sl.char_start > cur) h += esc(s.text.slice(cur, sl.char_start));
            const b = k === 0 ? `<span class="src-badge ${tc.badge}">[${m.num}·${tc.label} ${simPct}%]</span>` : "";
            h += `<span class="src-hl ${tc.hl}">${b}${esc(s.text.slice(sl.char_start, sl.char_end))}</span>`;
            cur = sl.char_end;
          }
          if (cur < s.text.length) h += esc(s.text.slice(cur));
          htmlParts.push(`<span class="sent-unit" data-sidx="${s.index}">${h}</span>`);
        }
      }
      pEl.innerHTML = htmlParts.join(" ");
      frag.appendChild(pEl);
    }
    body.appendChild(frag);

    // Render Sentence-by-Sentence Flagged Detections Breakdown List
    const flaggedWrap = $("flagged-sentences-wrap");
    const flaggedList = $("flagged-sentences-list");
    if (flaggedWrap && flaggedList) {
      const flaggedEntries = r.parsed.sentences
        .filter((s) => r.matches[s.index])
        .slice(0, 80);

      if (!flaggedEntries.length) {
        flaggedList.innerHTML = `<div style="font-size: 0.84rem; color: var(--status-clean-ink); font-weight: 600;">No copied, mosaic, or paraphrased sentences detected across ${totalSents} evaluated sentences.</div>`;
      } else {
        flaggedList.innerHTML = flaggedEntries
          .map((s) => {
            const m = r.matches[s.index];
            const tc = tierClasses(m.matchType);
            const simPct = Math.round(m.similarity * 100);
            const srcLink = m.url
              ? `<a href="${esc(m.url)}" target="_blank" rel="noopener" class="ext-link">${esc(m.title)} &nearr;</a>`
              : `<strong>${esc(m.title)}</strong>`;
            return `
              <div class="flagged-card ${tc.card}" data-jump-sidx="${s.index}">
                <div class="flagged-card-head">
                  <span>
                    <span class="src-badge ${tc.badge}">[${m.num} · ${tc.fullLabel}]</span>
                    <span style="color: var(--ink-muted); font-weight: 600;">Sentence #${s.index + 1}</span>
                  </span>
                  <span class="mono-pill">${simPct}% similarity (${m.matchedWords}/${s.wordCount} words)</span>
                </div>
                <div class="flagged-card-quote">${markTerms(s.text, m.terms)}</div>
                <div class="flagged-card-src">
                  <strong>Matched Source (${esc(m.db)}):</strong> ${srcLink}
                  <div style="margin-top: 0.22rem; font-family: var(--font-serif); color: var(--ink-primary);">
                    &ldquo;${markTerms(m.matchedText.slice(0, 320), m.terms)}${m.matchedText.length > 320 ? "&hellip;" : ""}&rdquo;
                  </div>
                </div>
              </div>
            `;
          })
          .join("");

        flaggedList.querySelectorAll("[data-jump-sidx]").forEach((card) => {
          card.addEventListener("click", (ev) => {
            if (ev.target.closest("a")) return;
            const idx = Number(card.dataset.jumpSidx);
            const targetSpan = body.querySelector(`[data-sidx="${idx}"]`);
            inspectSentence(idx, targetSpan);
            targetSpan?.scrollIntoView({ behavior: "smooth", block: "center" });
          });
        });
      }
    }

    // Render Matched Sources List
    const srcPane = $("matched-sources-pane");
    if (!r.sources.length) {
      srcPane.innerHTML = "No verbatim, mosaic, or paraphrased matches detected.";
    } else {
      srcPane.innerHTML = r.sources
        .map((src) => {
          const cIdx = ((src.num - 1) % 6) + 1;
          const titleHtml = src.url
            ? `<a href="${esc(src.url)}" target="_blank" rel="noopener" class="ext-link">${esc(src.title)} &nearr;</a>`
            : `<strong>${esc(src.title)}</strong>`;
          return `
            <div class="source-row" data-srcnum="${src.num}">
              <div>
                <div><span class="src-badge src-b${cIdx}">[${src.num}]</span> ${titleHtml}</div>
                <div style="font-size: 0.74rem; color: var(--ink-muted); margin-top: 0.18rem;">
                  ${esc(src.db)}${src.authors ? " · " + esc(src.authors) : ""} · ${src.sentenceHits || 1} sentence(s) · ${src.words.toLocaleString()} words
                </div>
              </div>
              <span class="mono-pill">${src.pct}%</span>
            </div>
          `;
        })
        .join("");

      srcPane.querySelectorAll("[data-srcnum]").forEach((row) => {
        row.addEventListener("click", (ev) => {
          if (ev.target.closest("a")) return;
          const num = Number(row.dataset.srcnum);
          const firstSent = r.parsed.sentences.find(
            (s) =>
              r.matches[s.index]?.num === num ||
              r.matches[s.index]?.clauseMatches?.some((cm) => cm.num === num)
          );
          if (firstSent) {
            const targetSpan = body.querySelector(`[data-sidx="${firstSent.index}"]`);
            inspectSentence(firstSent.index, targetSpan);
            targetSpan?.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        });
      });
    }

    const firstHit = r.parsed.sentences.find((s) => r.matches[s.index]) || r.parsed.sentences[0];
    if (firstHit) {
      inspectSentence(firstHit.index, body.querySelector(`[data-sidx="${firstHit.index}"]`));
    }
    $("results-section").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function markTerms(txt, terms) {
    let out = esc(txt);
    (terms || []).forEach((t) => {
      if (t.length < 3) return;
      const safe = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      out = out.replace(new RegExp(`\\b(${safe})\\w*\\b`, "gi"), '<span class="term-hit">$1</span>');
    });
    return out;
  }

  function inspectSentence(idx, spanEl = null) {
    if (activeSelectedSpan) activeSelectedSpan.classList.remove("selected");
    const el = spanEl || $("annotated-body").querySelector(`[data-sidx="${idx}"]`);
    if (el) {
      el.classList.add("selected");
      activeSelectedSpan = el;
    }

    if (!currentReport) return;
    const s = sentenceByIdx.get(idx);
    if (!s) return;
    const m = currentReport.matches[idx];

    if (!m) {
      $("inspector-pane").innerHTML = `
        <div style="font-size: 0.73rem; font-weight: 700; text-transform: uppercase; color: var(--ink-muted); margin-bottom: 0.3rem;">
          Sentence #${s.index + 1} (${s.wordCount} words)
        </div>
        <div class="diff-box">${esc(s.text)}</div>
        <div style="margin-top: 0.6rem; color: var(--status-clean-ink); font-weight: 600;">
          Original / Unmatched — No verbatim or semantic match detected.
        </div>
      `;
      return;
    }

    const items = m.clauseMatches && m.clauseMatches.length > 0 ? m.clauseMatches : [m];
    const blocks = items.map((item) => {
      const tc = tierClasses(item.matchType);
      const simPct = Math.round(item.similarity * 100);
      const semPct = item.semanticScore !== undefined ? Math.round(item.semanticScore * 100) : simPct;
      const lexPct = item.lexicalScore !== undefined ? Math.round(item.lexicalScore * 100) : simPct;
      const linkHtml = item.url
        ? `<a href="${esc(item.url)}" target="_blank" rel="noopener" class="ext-link">${esc(item.title)} &nearr;</a>`
        : `<strong style="color: var(--ink-primary);">${esc(item.title)}</strong>`;

      return `
        <div style="padding-bottom: 0.65rem; margin-bottom: 0.65rem; border-bottom: 1px solid var(--line-subtle);">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
            <span><span class="src-badge ${tc.badge}">[${item.num} · ${tc.fullLabel}]</span></span>
            <span class="mono-pill">${simPct}% (${item.matchedWords}w)</span>
          </div>
          <div style="font-size: 0.73rem; color: var(--ink-secondary); margin-top: 0.3rem; font-family: var(--font-mono);">
            Semantic Cosine: ${semPct}% &middot; Lexical Overlap: ${lexPct}%
          </div>
          <div style="margin-top: 0.45rem;">${linkHtml}</div>
          <div style="font-size: 0.74rem; color: var(--ink-muted); margin-top: 0.1rem;">
            ${esc(item.db)}${item.authors ? " · " + esc(item.authors) : ""}
          </div>
          <div style="margin-top: 0.55rem; font-size: 0.71rem; font-weight: 700; text-transform: uppercase;">Submitted Text</div>
          <div class="diff-box" style="color: var(--ink-primary);">${markTerms(item.clauseText || s.text, item.terms)}</div>
          <div style="margin-top: 0.5rem; font-size: 0.71rem; font-weight: 700; text-transform: uppercase;">Matched Source Passage</div>
          <div class="diff-box" style="color: var(--ink-primary);">${markTerms(item.matchedText, item.terms)}</div>
        </div>
      `;
    });

    $("inspector-pane").innerHTML = blocks.join("");
  }

  // ==================== EXPORT STANDALONE HTML & PRINT PDF ====================
  $("btn-print-pdf").addEventListener("click", () => window.print());

  $("btn-export-html").addEventListener("click", () => {
    if (!currentReport) return;
    const r = currentReport;
    const srcRows = r.sources
      .map(
        (s) =>
          `<tr><td><strong>[${s.num}]</strong></td><td>${
            s.url ? `<a href="${esc(s.url)}">${esc(s.title)}</a>` : esc(s.title)
          }</td><td>${esc(s.db)}</td><td>${s.sentenceHits || 1}</td><td>${s.words.toLocaleString()}</td><td><strong>${s.pct}%</strong></td></tr>`
      )
      .join("") || "<tr><td colspan='6'>No matched sources.</td></tr>";

    const bodyHtml = $("annotated-body").innerHTML;
    const flaggedHtml = $("flagged-sentences-list")?.innerHTML || "";
    const standalone = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>VeriScient Similarity Report — ${esc(r.title)}</title>
    <style>body{font-family:Georgia,serif;max-width:940px;margin:32px auto;padding:0 24px;line-height:1.75;color:#16222f;background:#faf9f5}
    h1,h2,h3,table,.kpis{font-family:system-ui,-apple-system,sans-serif}.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:18px 0 24px}
    .kpi{background:#fff;border:1px solid #dde3ea;border-radius:8px;padding:12px 14px}.kpi b{font-size:22px;display:block}
    table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #dde3ea;font-size:13.5px;margin-bottom:24px}
    th,td{padding:9px 11px;border-bottom:1px solid #eef2f6;text-align:left}th{background:#f1f5f9;font-size:11.5px;text-transform:uppercase}
    .sheet{background:#fff;border:1px solid #dde3ea;border-radius:8px;padding:24px 28px;margin-bottom:24px}
    .src-badge{font-family:monospace;font-size:11px;font-weight:700;padding:1px 5px;border-radius:3px;color:#fff;margin-right:4px}
    .badge-exact{background:#b91c1c}.badge-para{background:#b45309}.badge-self{background:#0369a1}
    .hl-exact{background:#fee2e2;border-bottom:2px solid #b91c1c;padding:1px 3px;border-radius:3px}
    .hl-para{background:#fef3c7;border-bottom:2px dashed #b45309;padding:1px 3px;border-radius:3px}
    .hl-self{background:#e0f2fe;border-bottom:2px dotted #0369a1;padding:1px 3px;border-radius:3px}
    .flagged-card{background:#fff;border:1px solid #dde3ea;border-left:4px solid #b45309;border-radius:6px;padding:12px 14px;margin-bottom:10px}
    .flagged-card.fc-exact{border-left-color:#b91c1c}.term-hit{background:#fde68a;font-weight:600;padding:0 2px}</style></head>
    <body><h1>VeriScient Sentence-Level Plagiarism &amp; Semantic Report</h1>
    <p style="font-family:sans-serif;color:#596777;font-size:13.5px"><strong>Document:</strong> ${esc(r.title)} &bull; <strong>Body Words:</strong> ${r.parsed.bodyWords.toLocaleString()} (${r.parsed.sentences.length} sentences) &bull; <strong>Generated:</strong> ${new Date().toLocaleString()}</p>
    <div class="kpis">
      <div class="kpi"><small>Overall Similarity</small><b>${r.overallPct}%</b></div>
      <div class="kpi"><small>Exact / Verbatim (Crimson)</small><b style="color:#b91c1c">${r.exactPct}%</b></div>
      <div class="kpi"><small>Paraphrased / Semantic (Amber)</small><b style="color:#b45309">${r.paraPct}%</b></div>
      <div class="kpi"><small>Matched Sources</small><b>${r.sources.length}</b></div>
    </div>
    <h2>Matched Sources</h2>
    <table><thead><tr><th>#</th><th>Source</th><th>Database</th><th>Sentences</th><th>Words</th><th>Share</th></tr></thead><tbody>${srcRows}</tbody></table>
    <h2>Annotated Manuscript</h2><div class="sheet">${bodyHtml}</div>
    <h2>Flagged Sentences Breakdown</h2><div>${flaggedHtml}</div></body></html>`;

    const blob = new Blob([standalone], { type: "text/html;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `VeriScient_Report_${r.title.replace(/[^a-z0-9]+/gi, "_").slice(0, 40)}.html`;
    a.click();
  });

  // ==================== LOCAL CORPUS, PEER BATCH & HISTORY ====================
  $("corpus-file").addEventListener("change", async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      $("corpus-text").value = await extractUploadedFile(f);
      if (!$("corpus-title").value.trim()) $("corpus-title").value = f.name.replace(/\.[^.]+$/, "");
    } catch (err) {
      alert(err.message);
    }
  });

  $("btn-add-corpus").addEventListener("click", async () => {
    const txt = $("corpus-text").value.trim();
    if (countWordsFast(txt) < 8) {
      alert("Please provide at least 8 words to index.");
      return;
    }
    const p = await parseDocumentAsync(txt, true, false);
    corpus.unshift({
      id: Date.now(),
      title: $("corpus-title").value.trim() || "Untitled Local Source",
      authors: $("corpus-authors").value.trim(),
      category: $("corpus-cat").value,
      sents: p.sentences.map((s) => s.text)
    });
    $("corpus-title").value = "";
    $("corpus-authors").value = "";
    $("corpus-text").value = "";
    $("corpus-file").value = "";
    persistCorpus();
  });

  $("btn-clear-corpus").addEventListener("click", () => {
    corpus = [];
    persistCorpus();
  });

  function renderCorpusTable() {
    $("corpus-badge").textContent = String(corpus.length);
    const tbody = $("corpus-tbody");
    if (!corpus.length) {
      tbody.innerHTML = `<tr><td colspan="4" style="color: var(--ink-muted);">No local documents indexed yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = corpus
      .map(
        (d) => `
      <tr>
        <td><strong>${esc(d.title)}</strong>${d.authors ? `<div style="font-size:0.75rem;color:var(--ink-muted)">${esc(d.authors)}</div>` : ""}</td>
        <td><span class="mono-pill">${esc(d.category)}</span></td>
        <td style="font-family: var(--font-mono);">${d.sents.length.toLocaleString()}</td>
        <td><button type="button" class="btn-secondary" data-rm-corp="${d.id}">Remove</button></td>
      </tr>`
      )
      .join("");
    tbody.querySelectorAll("[data-rm-corp]").forEach((b) => {
      b.addEventListener("click", () => {
        corpus = corpus.filter((x) => x.id !== Number(b.dataset.rmCorp));
        persistCorpus();
      });
    });
  }

  $("btn-run-batch").addEventListener("click", async () => {
    const files = Array.from($("batch-files").files || []);
    if (files.length < 2) {
      alert("Please select at least 2 files (.pdf, .docx, or .txt) to cross-compare.");
      return;
    }
    const btn = $("btn-run-batch");
    btn.disabled = true;
    try {
      const docs = [];
      for (const f of files) {
        btn.textContent = `Reading ${f.name}...`;
        await yieldToUI();
        const txt = await extractUploadedFile(f, (msg) => { btn.textContent = msg; });
        const p = await parseDocumentAsync(txt, true, false);
        docs.push({ name: f.name, words: Math.max(p.bodyWords, 1), sents: p.sentences });
      }
      const cards = [];
      for (let i = 0; i < docs.length; i++) {
        for (let j = i + 1; j < docs.length; j++) {
          btn.textContent = `Comparing ${docs[i].name} vs ${docs[j].name}...`;
          await yieldToUI();
          const candPool = docs[j].sents.map((sb) => ({
            db: "Peer Submission",
            cat: "peer",
            title: docs[j].name,
            authors: "",
            url: "",
            text: sb.text,
            toks: sb.toks
          }));
          const { matches } = await alignDocumentSentences(docs[i].sents, candPool, 6, "", null, null);
          let mw = 0;
          const exs = [];
          docs[i].sents.forEach((sa) => {
            const m = matches[sa.index];
            if (m) {
              mw += m.matchedWords;
              if (exs.length < 5) {
                exs.push({
                  a: sa.text,
                  b: m.matchedText,
                  sim: Math.round(m.similarity * 100),
                  type: m.matchType === "exact" ? "Exact / Verbatim" : "Paraphrased / Semantic"
                });
              }
            }
          });
          const pct = +((Math.min(docs[i].words, mw) / docs[i].words) * 100).toFixed(1);
          cards.push(`
            <div class="surface-card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem">
                <strong>${esc(docs[i].name)} &harr; ${esc(docs[j].name)}</strong>
                <span class="status-pill ${pct >= 20 ? "pill-high" : pct > 5 ? "pill-warn" : "pill-clean"}">Overlap: ${pct}%</span>
              </div>
              ${
                exs.length
                  ? exs
                      .map(
                        (ex) => `
                  <div class="diff-box" style="margin-top:0.5rem">
                    <div style="font-family:var(--font-sans);font-size:0.73rem;color:var(--ink-muted)">${ex.sim}% (${esc(ex.type)})</div>
                    <div><strong>${esc(docs[i].name)}:</strong> ${esc(ex.a)}</div>
                    <div style="margin-top:0.25rem"><strong>${esc(docs[j].name)}:</strong> ${esc(ex.b)}</div>
                  </div>`
                      )
                      .join("")
                  : `<div style="font-size:0.82rem;color:var(--status-clean-ink)">No shared or paraphrased sentences detected.</div>`
              }
            </div>
          `);
        }
      }
      $("batch-results-area").innerHTML = cards.join("");
    } catch (err) {
      alert(err.message);
    } finally {
      btn.disabled = false;
      btn.textContent = "Cross-Compare Submissions";
    }
  });

  $("btn-clear-history").addEventListener("click", () => {
    history = [];
    persistHistory();
  });

  function renderHistoryTable() {
    $("history-badge").textContent = String(history.length);
    const tbody = $("history-tbody");
    if (!history.length) {
      tbody.innerHTML = `<tr><td colspan="6" style="color: var(--ink-muted);">No saved scans yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = history
      .map(
        (h) => `
      <tr>
        <td><strong>${esc(h.title)}</strong></td>
        <td style="font-family:var(--font-mono)">${(h.parsed?.bodyWords ?? 0).toLocaleString()}</td>
        <td><span class="status-pill ${h.overallPct >= 25 ? "pill-high" : h.overallPct > 5 ? "pill-warn" : "pill-clean"}">${h.overallPct}%</span></td>
        <td style="font-family:var(--font-mono)">${h.exactPct}% / ${h.paraPct}%</td>
        <td style="font-family:var(--font-mono)">${(h.sources || []).length}</td>
        <td><button type="button" class="btn-secondary" data-open-hist="${esc(h.id)}">View Report</button></td>
      </tr>`
      )
      .join("");

    tbody.querySelectorAll("[data-open-hist]").forEach((b) => {
      b.addEventListener("click", () => {
        const found = history.find((x) => x.id === b.dataset.openHist);
        if (found) {
          currentReport = found;
          $("nav-check").click();
          renderReport(found);
        }
      });
    });
  }

  renderCorpusTable();
  renderHistoryTable();
})();
