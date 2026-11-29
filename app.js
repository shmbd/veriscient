/* ==========================================================================
   VeriScient — Open-Access Full-Text & Order-Independent Engine (v4.5)
   - Full-Text OA Discovery & Hydration (OpenAlex fulltext.search, PMC/BioC, Europe PMC XML, OA PDF/HTML Worker, Serper)
   - Independent Per-Paragraph Retrieval & Document-Level TF-IDF Scoring (Order-Invariant)
   - Granular Sentence, Sub-Clause & Sliding-Window Segmentation (Zero Truncation)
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
      .replace(/\((?:[A-Z][A-Za-z\u00C0-\u017F'-]+(?:\s+(?:et\s+al\.?|and\s+[A-Z][A-Za-z\u00C0-\u017F'-]+|&\s*[A-Z][A-Za-z\u00C0-\u017F'-]+))?,?\s*\d{4}[a-z]?(?:\s*[,;]\s*[^)]*)?)\)/g, " ")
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

    const p = clean
      .replace(/\b([A-Za-z])\.([A-Za-z])\.(?:([A-Za-z])\.)?/g, (m) => m.replace(/\./g, DOT))
      .replace(/\b([A-Za-z]{1,8}(?:\s+al)?)\.,?/g, (m, w) => (ABBR.has(w.toLowerCase()) ? m.replace(/\./g, DOT) : m))
      .replace(/\b([A-Z])\.(\s+[A-Z][a-z]{2,})/g, (_, g, sp) => g + DOT + sp)
      .replace(/\b([A-Z])\.(\s+[a-z]{3,})/g, (_, g, sp) => g + DOT + sp)
      .replace(/(\d)\.(\d)/g, (_, a, b) => a + DOT + b);

    const results = [];
    let last = 0;
    // Supports ASCII & curly quotes, trailing citations "[12]." / "(2024).", and lowercase scientific prefixes
    const boundaryRe = /([.!?]["'\u201d\u2019)\]]*(?:\s*\[\d+(?:[-–,]\d+)*\])?)\s+(?=[A-Z0-9"\u201c\u2018(\[\u03b1-\u03c9]|(?:mRNA|rRNA|tRNA|cDNA|gRNA|siRNA|miRNA|p53|iPSC|eGFP)\b)/g;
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

  // Symmetrically split normalized text into independent paragraphs whether separated by blank lines (\n\n)
  // or single newlines (\n), while still joining narrow hard-wrapped PDF column lines when present.
  function splitIntoParagraphBlocks(norm) {
    const rawBlocks = norm.split(/\n\s*\n+/);
    const out = [];

    for (let b = 0; b < rawBlocks.length; b++) {
      const lines = rawBlocks[b]
        .split(/\n+/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length === 0) continue;
      if (lines.length === 1) {
        out.push(lines[0]);
        continue;
      }

      let midWrapCount = 0;
      const nonFinal = lines.length - 1;
      for (let i = 0; i < nonFinal; i++) {
        if (lines[i].length <= 88 && !/[.!?:;]["'\u201d\u2019)\]]*$/.test(lines[i])) {
          midWrapCount++;
        }
      }
      const isHardWrappedColumnBlock = lines.length >= 3 && midWrapCount / nonFinal >= 0.5;

      if (!isHardWrappedColumnBlock) {
        for (let i = 0; i < lines.length; i++) {
          if (
            out.length > 0 &&
            i > 0 &&
            lines[i - 1].length <= 88 &&
            !/[.!?:;]["'\u201d\u2019)\]]*$/.test(lines[i - 1]) &&
            /^[a-z]/.test(lines[i])
          ) {
            out[out.length - 1] += ` ${lines[i]}`;
          } else {
            out.push(lines[i]);
          }
        }
      } else {
        let cur = lines[0];
        for (let i = 1; i < lines.length; i++) {
          const prev = lines[i - 1];
          const nxt = lines[i];
          const prevEndsSent = /[.!?]["'\u201d\u2019)\]]*$/.test(prev);
          if (prevEndsSent && prev.length < 68 && /^[A-Z"\u201c(\[]/.test(nxt)) {
            out.push(cur);
            cur = nxt;
          } else {
            cur += ` ${nxt}`;
          }
        }
        if (cur) out.push(cur);
      }
    }
    return out;
  }

  function isLikelyBibliographyEntry(paraText) {
    const t = paraText.trim();
    if (/^(?:\[\d+\]|\d+\.\s+[A-Z])/.test(t) && /\b(?:19|20)\d{2}[a-z]?\b/.test(t)) return true;
    if (/\b(?:doi\s*:|10\.\d{4,9}\/|https?:\/\/doi\.org\/|vol\.\s*\d+|pp\.\s*\d+|\d+\s*:\s*\d+[-–]\d+)/i.test(t)) return true;
    if (/^[A-Z][A-Za-z\u00C0-\u017F'-]+,\s*(?:[A-Z]\.\s*)+/.test(t) && /\b(?:19|20)\d{2}[a-z]?\b/.test(t)) return true;
    return false;
  }

  async function parseDocumentAsync(rawText, excludeRefs = true, excludeQuotes = false, onProgress = null) {
    const norm = normalizeText(rawText);
    const paras = splitIntoParagraphBlocks(norm);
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

      // Prevent sticky "references" state from swallowing a subsequent prose paragraph pasted below References
      if (sec === "references" && !isLikelyBibliographyEntry(t) && countWordsFast(t) >= 20) {
        sec = "body";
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
        if (arr.length < 32 && arr[arr.length - 1] !== j) arr.push(j);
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
    const distinctSourceDocs = new Set();
    const conceptDocSeen = new Map();

    for (let idx = 0; idx < expandedPool.length; idx++) {
      const c = prepareCandidate(expandedPool[idx]);
      pool[idx] = c;
      const docKey = `${c.db}::${c.title}`;
      if (!c.isWindow) distinctSourceDocs.add(docKey);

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
          let docSet = conceptDocSeen.get(cid);
          if (!docSet) {
            docSet = new Set();
            conceptDocSeen.set(cid, docSet);
          }
          docSet.add(docKey);
        }
      }
    }

    // Document-level IDF: prevents a 400-sentence full-text article from diluting its own topic concepts or exploding defaultIdf!
    const baseDocs = Math.max(distinctSourceDocs.size, 10);
    const idfMap = new Map();
    for (const [cid, docSet] of conceptDocSeen.entries()) {
      idfMap.set(cid, 1.0 + Math.log((baseDocs + 1) / (docSet.size + 1)));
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

    // 2. Rank ALL candidate terms across the entire sentence by scientific specificity
    // (fixes front-of-sentence generic words crowding out late-sentence taxa, enzymes, reagents & tools!)
    const GENERIC_FRAMING = new Set([
      "comparative","genomic","extraction","performed","followed","cultures","isolates","strains",
      "clustering","harbor","unique","absent","instruments","software","libraries","considered",
      "processed","consumed","people","referred","naturally","maintaining","overall","growing",
      "interest","abundance","sufficient","quantities","characteristics","ability","thrive",
      "production","compounds","capabilities","classified","species","identified","reported",
      "raising","concerns","susceptible","individuals","important","generally","appropriate",
      "reports","demonstrated","decreased","amount","recommends","exponentialphase","plantderived",
      "plantassociated","wholegenome","denovo"
    ]);

    const scoredTerms = [];
    const seen = new Set();

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const low = w.toLowerCase();
      const cleanW = low.replace(/-/g, "");
      if (STOP.has(low) || PARAPHRASE_VOLATILE.has(low) || PARAPHRASE_VOLATILE.has(cleanW)) continue;
      if (cleanW.length < 4 && !/[A-Z]{2,}/.test(w) && !/[A-Za-z]\d/.test(w)) continue;
      if (/^\d+$/.test(cleanW)) continue;
      if (seen.has(cleanW)) continue;
      seen.add(cleanW);

      const stripped = w.replace(/-(?:induced|based|mediated|derived|associated|related)$/i, "");
      let sc = Math.min(cleanW.length, 14) * 0.28;

      if (i > 0 && /^[A-Z]/.test(w)) sc += 6.0; // Mid-sentence taxon / tool / proper noun (Weissella, Illumina, NovaSeq, SPAdes, ATCC)
      if (/[A-Z]{2,}/.test(w) || (/[A-Za-z]/.test(w) && /\d/.test(w))) sc += 4.5; // Acronym or gene/strain token (DNA, SPAdes, Cas9, adeABC)
      if (/-/.test(stripped) && !GENERIC_FRAMING.has(cleanW)) sc += 3.2; // Specific biochemical compound (phenol-chloroform, pan-genome)
      if (/(?:ase|mycin|xylan|sacchar|cibaria|confusa|baumannii|monas|coccus|bacill|bacter|phage|operon|plasmid|biotic|phyt|mutanolys)/i.test(cleanW)) {
        sc += 4.0;
      }
      if (GENERIC_FRAMING.has(cleanW)) sc -= 3.8;

      scoredTerms.push({ word: stripped, score: sc, pos: i });
    }

    scoredTerms.sort((a, b) => b.score - a.score || a.pos - b.pos);
    const topAnchors = scoredTerms.slice(0, 5).map((t) => t.word);
    if (topAnchors.length < 2 && words.length < 8) return null;

    const anchorQuery =
      topAnchors.length >= 2
        ? topAnchors.join(" ")
        : words.filter((w) => !STOP.has(w.toLowerCase())).slice(0, 5).join(" ");

    const naturalWikiTerms = topAnchors.slice(0, 3);

    const specificity =
      scoredTerms.slice(0, 5).reduce((acc, t) => acc + Math.max(0.5, t.score), 0) +
      Math.min(words.length, 22) * 0.1;

    return {
      specificity,
      phrase: bestWin,
      anchorQuery,
      wikiQuery: naturalWikiTerms.length >= 2 ? naturalWikiTerms.join(" ") : anchorQuery,
      naturalQuery: clean.replace(/[^\w\s-]/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 24).join(" ")
    };
  }

  // Build an order-invariant search plan strictly for ONE paragraph's sentences (zero cross-paragraph slot stealing!)
  function buildParagraphSearchPlan(paraSentences, maxProbesPerPara = 10) {
    const probes = [];
    const seenKeys = new Set();

    for (let i = 0; i < paraSentences.length; i++) {
      const s = paraSentences[i];
      if (s.wordCount < 6 || s.boilerplate) continue;

      const units = s.clauses && s.clauses.length >= 2 ? [s.text, ...s.clauses.map((c) => c.text)] : [s.text];
      for (let u = 0; u < units.length; u++) {
        const p = buildSentenceProbe(units[u]);
        if (!p) continue;
        const dedupKey = `${p.anchorQuery.toLowerCase()}::${p.phrase.toLowerCase()}`;
        if (seenKeys.has(dedupKey)) continue;
        seenKeys.add(dedupKey);
        probes.push({ ...p, dedupKey });
      }
    }

    // Permutation-invariant deterministic ranking: probe selection depends ONLY on this paragraph's own sentence set,
    // NEVER on paragraph position or other paragraphs. Scaling with paraSentences.length also prevents probe starvation in 12+ sentence blocks.
    const effectiveMax = Math.max(maxProbesPerPara, Math.min(28, paraSentences.length * 2));
    const ranked = [...probes].sort(
      (a, b) => b.specificity - a.specificity || a.dedupKey.localeCompare(b.dedupKey)
    );
    const selected = ranked.slice(0, effectiveMax);

    return {
      openAlexProbes: selected,
      openAlexFulltextProbes: selected.slice(0, Math.min(selected.length, Math.max(6, Math.ceil(effectiveMax * 0.7)))),
      epmcProbes: selected,
      crossrefProbes: selected.slice(0, Math.min(selected.length, Math.max(6, Math.ceil(effectiveMax * 0.6)))),
      wikiProbes: selected.slice(0, Math.min(selected.length, Math.max(4, Math.ceil(effectiveMax * 0.4)))),
      pubmedProbes: selected,
      pmcProbes: selected.slice(0, Math.min(selected.length, Math.max(6, Math.ceil(effectiveMax * 0.65)))),
      serperProbes: selected.slice(0, Math.min(selected.length, Math.max(6, Math.ceil(effectiveMax * 0.6))))
    };
  }

  function stripHtml(s) {
    return String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }

  // Strip trailing References / Bibliography / Acknowledgments from full-text OA articles & PDFs so bibliography lines never trigger false matches
  function stripTrailingReferencesFromText(rawText) {
    const lines = String(rawText || "").split(/\n+/);
    const kept = [];
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i].trim();
      if (!ln) continue;
      if (
        kept.length >= 5 &&
        /^(?:\d+\.?\s*)?(?:references|bibliography|literature\s+cited|works\s+cited|supplementary\s+materials?)\s*$/i.test(ln)
      ) {
        break;
      }
      kept.push(ln);
    }
    return kept.join("\n");
  }

  // Extract clean body paragraphs from JATS / PMC / Europe PMC XML while skipping <ref-list>, <back>, <table-wrap> & empty publisher stubs
  function extractJatsBodyParagraphsClient(xmlStr) {
    if (!xmlStr || /does not allow downloading of the full text in XML form/i.test(xmlStr)) {
      return [];
    }
    const bodyMatch = xmlStr.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    let target = bodyMatch ? bodyMatch[1] : xmlStr;
    target = target
      .replace(/<ref-list\b[^>]*>[\s\S]*?<\/ref-list>/gi, " ")
      .replace(/<back\b[^>]*>[\s\S]*?<\/back>/gi, " ")
      .replace(/<fn-group\b[^>]*>[\s\S]*?<\/fn-group>/gi, " ")
      .replace(/<ack\b[^>]*>[\s\S]*?<\/ack>/gi, " ")
      .replace(/<table-wrap\b[^>]*>[\s\S]*?<\/table-wrap>/gi, " ")
      .replace(/<xref\b[^>]*>[\s\S]*?<\/xref>/gi, " ");

    const paras = [];
    const pRe = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
    let m;
    while ((m = pRe.exec(target)) !== null) {
      const txt = stripHtml(m[1]);
      if (countWordsFast(txt) >= 7) {
        paras.push(txt);
        if (paras.length >= 600) break;
      }
    }
    return paras;
  }

  function extractBioCParagraphsClient(biocData) {
    const wrappers = Array.isArray(biocData) ? biocData : biocData?.documents ? [biocData] : [];
    const skipSec = new Set(["REF", "ACK_FUND", "COMP_INT", "AUTH_CONT", "SUPPL", "ABBR"]);
    const paras = [];
    for (const w of wrappers) {
      for (const doc of w?.documents || []) {
        for (const psg of doc?.passages || []) {
          const sec = String(psg?.infons?.section_type || "").toUpperCase();
          const typ = String(psg?.infons?.type || "").toLowerCase();
          if (skipSec.has(sec) || typ.includes("ref") || typ.includes("footnote")) continue;
          const txt = String(psg?.text || "").replace(/\s+/g, " ").trim();
          if (countWordsFast(txt) >= 7) {
            paras.push(txt);
            if (paras.length >= 600) return paras;
          }
        }
      }
    }
    return paras;
  }

  async function extractOnlineOaPdf(arrayBuffer) {
    try {
      if (!arrayBuffer || typeof window === "undefined" || !window.pdfjsLib) return "";
      await ensurePdfWorker();
      const loadingTask = window.pdfjsLib.getDocument({
        data: new Uint8Array(arrayBuffer),
        disableFontFace: true,
        useSystemFonts: true,
        isEvalSupported: false,
        stopAtErrors: false
      });
      const pdf = await loadingTask.promise;
      const maxPages = Math.min(pdf.numPages, 28);
      const pages = [];
      try {
        for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
          const page = await pdf.getPage(pageNum);
          const content = await page.getTextContent({ normalizeWhitespace: true });
          const chunks = (content.items || []).slice(0, 4500).map((it) => it.str || "");
          const pageTxt = chunks.join(" ").replace(/\s+/g, " ").trim();
          if (pageTxt) pages.push(pageTxt);
          page.cleanup();
        }
      } finally {
        try { await pdf.destroy(); } catch (_) {}
      }
      return stripTrailingReferencesFromText(pages.join("\n"));
    } catch (_) {
      return "";
    }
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

  async function fetchBounded(url, userSignal, timeoutMs = 12000, fetchInit = null) {
    const ctrl = new AbortController();
    const onUserAbort = () => ctrl.abort();
    if (userSignal) {
      if (userSignal.aborted) ctrl.abort();
      else userSignal.addEventListener("abort", onUserAbort, { once: true });
    }
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, fetchInit ? { ...fetchInit, signal: ctrl.signal } : { signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
      if (userSignal) userSignal.removeEventListener("abort", onUserAbort);
    }
  }

  // Per-host rate-paced scheduler with automatic 429 / 503 backoff & URL response memoization
  // Guarantees later paragraphs are NEVER dropped due to sequential rate-limiting from earlier paragraphs.
  function createRateQueue(concurrency, minSpacingMs) {
    let active = 0;
    let nextAllowedAt = 0;
    const waiting = [];

    const pump = () => {
      while (active < concurrency && waiting.length > 0) {
        const job = waiting.shift();
        active++;
        (async () => {
          try {
            if (minSpacingMs > 0) {
              const now = performance.now();
              const waitMs = Math.max(0, nextAllowedAt - now);
              nextAllowedAt = Math.max(now, nextAllowedAt) + minSpacingMs;
              if (waitMs > 0) await sleep(waitMs);
            }
            const val = await job.fn();
            job.resolve(val);
          } catch (err) {
            job.reject(err);
          } finally {
            active--;
            pump();
          }
        })();
      }
    };

    return (fn) =>
      new Promise((resolve, reject) => {
        waiting.push({ fn, resolve, reject });
        pump();
      });
  }

  function createSharedOnlineSession(signal, openAlexKey = "", serperKey = "") {
    const queues = {
      openalex: createRateQueue(2, 210),
      epmc: createRateQueue(3, 110),
      crossref: createRateQueue(2, 500),
      ncbi: createRateQueue(1, 350),
      wiki: createRateQueue(3, 100),
      serper: createRateQueue(3, 120),
      worker: createRateQueue(3, 80)
    };

    const jsonMemo = new Map();
    const textMemo = new Map();
    const serperMemo = new Map();
    const workerMemo = new Map();

    let openAlexDailyExhausted = false;
    let openAlexNote = "";
    let serperExhausted = false;
    let serperNote = "";
    let workerUnavailable = false;

    const fetchResilient = async (hostKey, url, timeoutMs, asText = false, maxRetries = 2) => {
      const memo = asText ? textMemo : jsonMemo;
      if (memo.has(url)) return memo.get(url);

      const p = (async () => {
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          if (signal?.aborted) throw new Error("Scan cancelled.");
          if (hostKey === "openalex" && openAlexDailyExhausted) return null;

          try {
            const res = await queues[hostKey](() => fetchBounded(url, signal, timeoutMs));
            if (res.ok) {
              return asText ? await res.text() : await res.json();
            }

            if (hostKey === "openalex" && (res.status === 429 || res.status === 401 || res.status === 403)) {
              let errBody = null;
              try { errBody = await res.json(); } catch (_) {}
              if (res.status === 401 || res.status === 403 || errBody?.reason === "daily_budget") {
                openAlexDailyExhausted = true;
                openAlexNote =
                  res.status === 429 && !openAlexKey
                    ? "OpenAlex anonymous IP quota reached — add a free key from openalex.org/settings/api for 1,000+ daily searches"
                    : `OpenAlex HTTP ${res.status}`;
                return null;
              }
              if (attempt < maxRetries) {
                await sleep(1150 * (attempt + 1));
                continue;
              }
              return null;
            }

            if ((res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) && attempt < maxRetries) {
              await sleep(1100 * (attempt + 1));
              continue;
            }
            return null;
          } catch (_) {
            if (signal?.aborted) throw new Error("Scan cancelled.");
            if (attempt < maxRetries && hostKey === "ncbi") {
              await sleep(900 * (attempt + 1));
              continue;
            }
            return null;
          }
        }
        return null;
      })();

      memo.set(url, p);
      return p;
    };

    const postSerperJson = async (endpoint, payload, timeoutMs = 9500) => {
      if (!serperKey || serperExhausted) return null;
      const mKey = `${endpoint}::${JSON.stringify(payload)}`;
      if (serperMemo.has(mKey)) return serperMemo.get(mKey);

      const p = (async () => {
        for (let attempt = 0; attempt <= 1; attempt++) {
          if (signal?.aborted) throw new Error("Scan cancelled.");
          if (serperExhausted) return null;
          try {
            const res = await queues.serper(() =>
              fetchBounded(`https://google.serper.dev/${endpoint}`, signal, timeoutMs, {
                method: "POST",
                headers: {
                  "X-API-KEY": serperKey,
                  "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
              })
            );
            if (res.ok) return await res.json();
            if (res.status === 401 || res.status === 403) {
              serperExhausted = true;
              serperNote = `Serper API HTTP ${res.status} (check Serper key or quota)`;
              return null;
            }
            if (res.status === 429 && attempt === 0) {
              await sleep(900);
              continue;
            }
            return null;
          } catch (_) {
            if (signal?.aborted) throw new Error("Scan cancelled.");
            return null;
          }
        }
        return null;
      })();

      serperMemo.set(mKey, p);
      return p;
    };

    const hydrateViaWorker = async (payload, timeoutMs = 13500) => {
      if (workerUnavailable) return null;
      const mKey = JSON.stringify({
        pmcid: payload.pmcid || "",
        doi: payload.doi || "",
        arxivId: payload.arxivId || "",
        allowPdf: Boolean(payload.allowPdf),
        urls: [...(payload.urls || [])].sort()
      });
      if (workerMemo.has(mKey)) return workerMemo.get(mKey);

      const p = (async () => {
        if (signal?.aborted) throw new Error("Scan cancelled.");
        try {
          const res = await queues.worker(() =>
            fetchBounded("./api/oa-fulltext", signal, timeoutMs, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload)
            })
          );
          if (res.status === 404 || res.status === 405) {
            workerUnavailable = true;
            return null;
          }
          if (!res.ok) return null;
          const ctype = (res.headers.get("content-type") || "").toLowerCase();
          if (ctype.includes("application/pdf")) {
            const buf = await res.arrayBuffer();
            return {
              ok: true,
              kind: "pdf",
              sourceUrl: res.headers.get("x-oa-source") || "",
              arrayBuffer: buf
            };
          }
          return await res.json();
        } catch (_) {
          if (signal?.aborted) throw new Error("Scan cancelled.");
          return null;
        }
      })();

      workerMemo.set(mKey, p);
      return p;
    };

    return {
      signal,
      openAlexKey,
      serperKey,
      getOpenAlexNote: () => [openAlexNote, serperNote].filter(Boolean).join(" · "),
      fetchJson: (hostKey, url, timeoutMs = 10000) => fetchResilient(hostKey, url, timeoutMs, false, 2),
      fetchText: (hostKey, url, timeoutMs = 13000) => fetchResilient(hostKey, url, timeoutMs, true, 2),
      postSerperJson,
      hydrateViaWorker
    };
  }

  function extractIdentifiersFromUrlOrText(url, snippet = "") {
    const u = String(url || "");
    const combined = `${u} ${snippet}`;
    let doi = "";
    let pmcid = "";
    let arxivId = "";

    const doiMatch = combined.match(/\b(10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+)\b/);
    if (doiMatch) doi = doiMatch[1].replace(/[.,;)\]]+$/, "");

    const pmcMatch = combined.match(/\bPMC(\d{5,10})\b/i);
    if (pmcMatch) pmcid = pmcMatch[1];

    const arxMatch = u.match(/arxiv\.org\/(?:abs|pdf|html)\/(\d{4}\.\d{4,5}(?:v\d+)?)/i);
    if (arxMatch) arxivId = arxMatch[1];

    return { doi, pmcid, arxivId };
  }

  // Retrieve online candidate works & Open-Access full texts strictly for ONE paragraph independently
  async function retrieveParagraphOnlineWorks(paraSentences, session, maxProbesPerPara = 10) {
    const plan = buildParagraphSearchPlan(paraSentences, maxProbesPerPara);
    const paraWorks = [];
    const pmcHitScores = new Map(); // cleanPmc -> deterministic hit score
    const paraPmids = new Set();
    const paraWikiTitles = new Set();
    const oaCandidateMap = new Map(); // canonicalKey -> { key, title, authors, url, doi, pmcid, arxivId, urls: Set, hitCount, matchedViaFulltextSearch }
    const oaKeySuffix = session.openAlexKey ? `&api_key=${encodeURIComponent(session.openAlexKey)}` : "";

    const bumpPmc = (rawPmc, weight = 1) => {
      const clean = String(rawPmc || "").replace(/^.*PMC/i, "").replace(/[^0-9]/g, "");
      if (!clean) return "";
      pmcHitScores.set(clean, (pmcHitScores.get(clean) || 0) + weight);
      return clean;
    };

    const registerOaCandidate = (info) => {
      const key = (info.doi || info.pmcid || info.url || info.title || "").toLowerCase().trim();
      if (!key) return;
      if (!oaCandidateMap.has(key)) {
        oaCandidateMap.set(key, {
          key,
          title: info.title || "Open-Access Scholarly Article",
          authors: info.authors || "",
          url: info.url || "",
          doi: info.doi || "",
          pmcid: info.pmcid || "",
          arxivId: info.arxivId || "",
          urls: new Set(),
          hitCount: 0,
          matchedViaFulltextSearch: false
        });
      }
      const entry = oaCandidateMap.get(key);
      entry.hitCount += info.weight || 1;
      if (info.matchedViaFulltextSearch) entry.matchedViaFulltextSearch = true;
      if (!entry.pmcid && info.pmcid) entry.pmcid = info.pmcid;
      if (!entry.doi && info.doi) entry.doi = info.doi;
      if (!entry.arxivId && info.arxivId) entry.arxivId = info.arxivId;
      if (info.title && entry.title === "Open-Access Scholarly Article") entry.title = info.title;
      if (info.authors && !entry.authors) entry.authors = info.authors;
      if (info.url && !entry.url) entry.url = info.url;
      for (const u of info.urls || []) {
        if (u && /^https?:\/\//i.test(u)) entry.urls.add(u);
      }
    };

    const ingestOpenAlexItem = (it, isFulltextHit) => {
      const title = stripHtml(it.title || it.display_name || "");
      const abs = reconstructOpenAlexAbstract(it.abstract_inverted_index);
      const cleanPmc = it.ids?.pmcid ? bumpPmc(it.ids.pmcid, isFulltextHit ? 4 : 2) : "";
      if (it.ids?.pmid) {
        const cleanPmid = String(it.ids.pmid).replace(/[^0-9]/g, "");
        if (cleanPmid) paraPmids.add(cleanPmid);
      }

      const authors = (it.authorships || [])
        .slice(0, 4)
        .map((a) => a?.author?.display_name || "")
        .filter(Boolean)
        .join(", ");
      const rawDoi = String(it.doi || "").replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").trim();
      const primaryUrl = it.doi || it.open_access?.oa_url || it.best_oa_location?.landing_page_url || it.id || "";

      if (title || abs) {
        paraWorks.push({
          db: "OpenAlex",
          title: title || "OpenAlex Scholarly Record",
          authors,
          url: primaryUrl,
          text: `${title}. ${abs}`
        });
      }

      // Collect all Open-Access mirror URLs (repository copies first so ScienceDirect/publisher bot gates are bypassed via green OA mirrors!)
      const repoUrls = [];
      const pubUrls = [];
      const addLoc = (loc) => {
        if (!loc) return;
        const isRepo = loc.source?.type === "repository" || /pmc|arxiv|biorxiv|medrxiv|zenodo|hal\.|figshare|osf\.io|europepmc/i.test(loc.landing_page_url || loc.pdf_url || "");
        const bucket = isRepo ? repoUrls : pubUrls;
        if (loc.landing_page_url) bucket.push(loc.landing_page_url);
        if (loc.pdf_url) bucket.push(loc.pdf_url);
      };
      addLoc(it.best_oa_location);
      for (const loc of it.locations || []) {
        if (loc?.is_oa || loc?.pdf_url) addLoc(loc);
      }
      if (it.open_access?.oa_url) repoUrls.push(it.open_access.oa_url);

      // OpenAlex Content API direct OA PDF when user supplies an OpenAlex API key and OpenAlex hosts the PDF!
      const workShortId = String(it.id || "").replace(/^https?:\/\/openalex\.org\//i, "").trim();
      if (session.openAlexKey && workShortId && it.has_content?.pdf) {
        repoUrls.unshift(`https://content.openalex.org/works/${workShortId}.pdf?api_key=${encodeURIComponent(session.openAlexKey)}`);
      }

      const allOaUrls = [...repoUrls, ...pubUrls];
      const { arxivId } = extractIdentifiersFromUrlOrText(allOaUrls.join(" "), rawDoi);

      if (isFulltextHit || it.open_access?.is_oa || cleanPmc || allOaUrls.length > 0) {
        registerOaCandidate({
          title,
          authors,
          url: primaryUrl,
          doi: rawDoi,
          pmcid: cleanPmc,
          arxivId,
          urls: allOaUrls,
          weight: isFulltextHit ? 3 : 1,
          matchedViaFulltextSearch: isFulltextHit
        });
      }
    };

    // 1A. OpenAlex Title + Abstract search
    const openAlexPromise = Promise.all(
      plan.openAlexProbes.map(async (p) => {
        const qStr = p.naturalQuery || p.anchorQuery;
        const d = await session.fetchJson(
          "openalex",
          `https://api.openalex.org/works?search=${encodeURIComponent(qStr)}&per-page=5&select=id,doi,ids,title,authorships,abstract_inverted_index,open_access,best_oa_location,locations,has_content${oaKeySuffix}`,
          9500
        );
        for (const it of d?.results || []) ingestOpenAlexItem(it, false);
      })
    );

    // 1B. OpenAlex Full-Text Body Index search (60M+ Open-Access full-text articles across Elsevier OA, MDPI, Frontiers, Springer, PMC, arXiv!)
    const openAlexFulltextPromise = Promise.all(
      plan.openAlexFulltextProbes.map(async (p) => {
        const ftTerms = p.anchorQuery.replace(/[,:;()"']/g, " ").replace(/\s+/g, " ").trim();
        if (!ftTerms) return;
        const d = await session.fetchJson(
          "openalex",
          `https://api.openalex.org/works?filter=${encodeURIComponent("fulltext.search:" + ftTerms)}&per-page=4&select=id,doi,ids,title,authorships,abstract_inverted_index,open_access,best_oa_location,locations,has_content${oaKeySuffix}`,
          9500
        );
        const hits = d?.results || [];
        for (const it of hits) ingestOpenAlexItem(it, true);
        if (hits.length === 0 && p.phrase && p.phrase.split(/\s+/).length >= 5) {
          const dPhrase = await session.fetchJson(
            "openalex",
            `https://api.openalex.org/works?filter=${encodeURIComponent('fulltext.search:"' + p.phrase.replace(/[,:;()"']/g, " ").trim() + '"')}&per-page=3&select=id,doi,ids,title,authorships,abstract_inverted_index,open_access,best_oa_location,locations,has_content${oaKeySuffix}`,
            9500
          );
          for (const it of dPhrase?.results || []) ingestOpenAlexItem(it, true);
        }
      })
    );

    // 2. Europe PMC Abstract + Open-Access Full-Text Body search
    const epmcPromise = Promise.all(
      plan.epmcProbes.map(async (p, idx) => {
        const d = await session.fetchJson(
          "epmc",
          `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(p.anchorQuery)}&resultType=core&pageSize=4&format=json`,
          6500
        );
        const list = d?.resultList?.result || [];
        for (const it of list) {
          const title = stripHtml(it.title);
          const abs = stripHtml(it.abstractText);
          if (it.pmcid && (it.inEPMC === "Y" || it.inPMC === "Y" || it.isOpenAccess === "Y")) {
            bumpPmc(it.pmcid, 2);
          }
          if (title || abs) {
            const url = it.doi ? `https://doi.org/${it.doi}` : it.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${it.pmid}/` : "";
            paraWorks.push({ db: "Europe PMC", title, authors: it.authorString || "", url, text: `${title}. ${abs}` });
          }
        }
        // Always run exact phrase probe on top 5 probes (not just when list.length === 0!) because Europe PMC indexes full-text OA body!
        if ((list.length === 0 || idx < 5) && p.phrase && p.phrase.split(/\s+/).length >= 5) {
          const d2 = await session.fetchJson(
            "epmc",
            `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent('"' + p.phrase + '"')}&resultType=core&pageSize=3&format=json`,
            6500
          );
          for (const it of d2?.resultList?.result || []) {
            const title = stripHtml(it.title);
            const abs = stripHtml(it.abstractText);
            if (it.pmcid) bumpPmc(it.pmcid, 4);
            if (title || abs) {
              const url = it.doi ? `https://doi.org/${it.doi}` : it.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${it.pmid}/` : "";
              paraWorks.push({ db: "Europe PMC", title, authors: it.authorString || "", url, text: `${title}. ${abs}` });
            }
          }
        }
      })
    );

    // 3. CrossRef search
    const crossrefPromise = Promise.all(
      plan.crossrefProbes.map(async (p) => {
        const d = await session.fetchJson(
          "crossref",
          `https://api.crossref.org/works?query=${encodeURIComponent(p.naturalQuery)}&rows=4&select=DOI,title,abstract,author,URL,link`,
          10000
        );
        for (const it of d?.message?.items || []) {
          const title = stripHtml(it.title?.[0] || "");
          const abs = stripHtml(it.abstract);
          if (title) {
            const authors = (it.author || []).slice(0, 4).map((a) => a.family || "").filter(Boolean).join(", ");
            const url = it.DOI ? `https://doi.org/${it.DOI}` : it.URL || "";
            paraWorks.push({
              db: "CrossRef",
              title,
              authors,
              url,
              text: `${title}. ${abs}`
            });
          }
        }
      })
    );

    // 4. Wikipedia search
    const wikiPromise = Promise.all(
      plan.wikiProbes.map(async (p) => {
        const sd = await session.fetchJson(
          "wiki",
          `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(p.wikiQuery)}&srlimit=2&format=json&origin=*`,
          9000
        );
        (sd?.query?.search || []).slice(0, 2).forEach((h) => {
          if (h.title) paraWikiTitles.add(h.title);
        });
      })
    );

    // 5. PubMed search
    const pubmedSearchPromise = Promise.all(
      plan.pubmedProbes.map(async (p) => {
        const d = await session.fetchJson(
          "ncbi",
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&sort=relevance&term=${encodeURIComponent(p.anchorQuery)}&retmax=5&retmode=json`,
          10000
        );
        const ids = d?.esearchresult?.idlist || [];
        ids.forEach((id) => paraPmids.add(String(id)));
        if (ids.length === 0 && p.phrase && p.phrase.split(/\s+/).length >= 5) {
          const d2 = await session.fetchJson(
            "ncbi",
            `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&sort=relevance&term=${encodeURIComponent('"' + p.phrase + '"')}&retmax=4&retmode=json`,
            9500
          );
          (d2?.esearchresult?.idlist || []).forEach((id) => paraPmids.add(String(id)));
        }
      })
    );

    // 6. Dual NCBI PMC Full-Text Body search (quoted phrase for verbatim body + anchorQuery for paraphrased body!)
    const pmcSearchPromise = Promise.all(
      plan.pmcProbes.map(async (p) => {
        if (p.phrase && p.phrase.split(/\s+/).length >= 5) {
          const dPhrase = await session.fetchJson(
            "ncbi",
            `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pmc&sort=relevance&term=${encodeURIComponent('"' + p.phrase + '"')}&retmax=4&retmode=json`,
            10000
          );
          (dPhrase?.esearchresult?.idlist || []).forEach((id) => bumpPmc(id, 4));
        }
        const dAnchor = await session.fetchJson(
          "ncbi",
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pmc&sort=relevance&term=${encodeURIComponent(p.anchorQuery)}&retmax=4&retmode=json`,
          10000
        );
        (dAnchor?.esearchresult?.idlist || []).forEach((id) => bumpPmc(id, 2));
      })
    );

    // 7. Optional Serper Google Search & Google Scholar (catches publisher body snippets + discovers DOIs/PMCIDs/PDFs!)
    const serperPromise = session.serperKey
      ? Promise.all(
          plan.serperProbes.map(async (p) => {
            const qExactOrNatural = p.phrase && p.phrase.split(/\s+/).length >= 6 ? `"${p.phrase}"` : p.naturalQuery;
            const [webRes, schRes] = await Promise.all([
              session.postSerperJson("search", { q: p.naturalQuery, num: 5 }),
              session.postSerperJson("scholar", { q: qExactOrNatural, num: 5 })
            ]);

            for (const item of webRes?.organic || []) {
              const title = stripHtml(item.title || "");
              const snip = stripHtml(item.snippet || "");
              const link = item.link || "";
              if (title || snip) {
                paraWorks.push({
                  db: "Google Web (Serper)",
                  title: title || link,
                  authors: "",
                  url: link,
                  text: `${title}. ${snip}`
                });
              }
              const ids = extractIdentifiersFromUrlOrText(link, snip);
              if (ids.pmcid) bumpPmc(ids.pmcid, 4);
              if (link) {
                registerOaCandidate({
                  title,
                  authors: "",
                  url: link,
                  doi: ids.doi,
                  pmcid: ids.pmcid,
                  arxivId: ids.arxivId,
                  urls: [link],
                  weight: 2,
                  matchedViaFulltextSearch: false
                });
              }
            }

            for (const item of schRes?.organic || []) {
              const title = stripHtml(item.title || "");
              const snip = stripHtml(item.snippet || "");
              const link = item.link || "";
              const pdfUrl = item.pdfUrl || "";
              const pubInfo = stripHtml(item.publicationInfo || "");
              if (title || snip) {
                paraWorks.push({
                  db: "Google Scholar (Serper)",
                  title: title || link,
                  authors: pubInfo,
                  url: link || pdfUrl,
                  text: `${title}. ${snip}`
                });
              }
              const ids = extractIdentifiersFromUrlOrText(`${link} ${pdfUrl}`, snip);
              if (ids.pmcid) bumpPmc(ids.pmcid, 4);
              if (link || pdfUrl) {
                registerOaCandidate({
                  title,
                  authors: pubInfo,
                  url: link || pdfUrl,
                  doi: ids.doi,
                  pmcid: ids.pmcid,
                  arxivId: ids.arxivId,
                  urls: [pdfUrl, link].filter(Boolean),
                  weight: 3,
                  matchedViaFulltextSearch: false
                });
              }
            }
          })
        )
      : Promise.resolve();

    await Promise.all([
      openAlexPromise,
      openAlexFulltextPromise,
      epmcPromise,
      crossrefPromise,
      wikiPromise,
      pubmedSearchPromise,
      pmcSearchPromise,
      serperPromise
    ]);

    // Hydrate paragraph-local Wikipedia titles (deterministic sorted batches of 8)
    if (paraWikiTitles.size > 0) {
      const sortedTitles = Array.from(paraWikiTitles).sort();
      for (let i = 0; i < sortedTitles.length; i += 8) {
        const batch = sortedTitles.slice(i, i + 8);
        const ed = await session.fetchJson(
          "wiki",
          `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&titles=${encodeURIComponent(batch.join("|"))}&format=json&origin=*`,
          10000
        );
        Object.values(ed?.query?.pages || {}).forEach((pg) => {
          if (pg.title && pg.extract) {
            paraWorks.push({
              db: "Wikipedia",
              title: `Wikipedia — ${pg.title}`,
              authors: "Wikipedia Contributors",
              url: `https://en.wikipedia.org/wiki/${encodeURIComponent(pg.title.replace(/ /g, "_"))}`,
              text: pg.extract.slice(0, 42000)
            });
          }
        });
      }
    }

    // Hydrate paragraph-local PubMed IDs (deterministic sorted batches of 25)
    if (paraPmids.size > 0) {
      const sortedPmids = Array.from(paraPmids).sort();
      for (let i = 0; i < sortedPmids.length; i += 25) {
        const batch = sortedPmids.slice(i, i + 25);
        const xmlStr = await session.fetchText(
          "ncbi",
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${batch.join(",")}&retmode=xml`,
          13000
        );
        if (xmlStr) {
          const xml = new DOMParser().parseFromString(xmlStr, "text/xml");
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
              paraWorks.push({
                db: "PubMed",
                title,
                authors,
                url: pmid ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/` : "",
                text: `${title}. ${abs}`
              });
            }
          });
        }
      }
    }

    // Track which PMCIDs / DOIs obtained full body paragraphs so we know what still needs Worker hydration or restricted-hit reporting
    const hydratedPmcSet = new Set();
    const hydratedDoiSet = new Set();

    // Hydrate paragraph-local PMC Full-Text (ranked by deterministic hit score instead of alphabetical PMC10...!)
    if (pmcHitScores.size > 0) {
      const rankedPmc = Array.from(pmcHitScores.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 10)
        .map(([id]) => id);

      for (let i = 0; i < rankedPmc.length; i += 5) {
        const batch = rankedPmc.slice(i, i + 5);
        const xmlStr = await session.fetchText(
          "ncbi",
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=${batch.join(",")}&retmode=xml`,
          14000
        );
        if (xmlStr) {
          // Split per <article> block so we can strip <ref-list>/<back> cleanly and extract up to 600 body paragraphs!
          const artBlocks = xmlStr.match(/<article\b[\s\S]*?<\/article>/gi) || [];
          for (const rawArt of artBlocks) {
            const paras = extractJatsBodyParagraphsClient(rawArt);
            if (paras.length >= 3) {
              const doc = new DOMParser().parseFromString(rawArt, "text/xml");
              const title = doc.getElementsByTagName("article-title")[0]?.textContent?.replace(/\s+/g, " ").trim() || "PubMed Central Article";
              let pmc = "";
              let doi = "";
              Array.from(doc.getElementsByTagName("article-id")).forEach((aid) => {
                if (aid.getAttribute("pub-id-type") === "pmc") pmc = aid.textContent.replace(/^PMC/i, "").trim();
                if (aid.getAttribute("pub-id-type") === "doi") doi = aid.textContent.trim();
              });
              const authors = Array.from(doc.getElementsByTagName("surname"))
                .slice(0, 4)
                .map((n) => n.textContent.trim())
                .filter(Boolean)
                .join(", ");
              if (pmc) hydratedPmcSet.add(pmc);
              if (doi) hydratedDoiSet.add(doi.toLowerCase());
              paraWorks.push({
                db: "PMC Full-Text",
                title,
                authors,
                url: pmc ? `https://pmc.ncbi.nlm.nih.gov/articles/PMC${pmc}/` : doi ? `https://doi.org/${doi}` : "",
                text: paras.join("\n")
              });
            }
          }
        }
      }

      // Fallback for PMCIDs where NCBI efetch returned a publisher-restricted empty XML stub:
      // Try Europe PMC fullTextXML + NCBI BioC Open-Access JSON directly!
      const missingPmc = rankedPmc.filter((id) => !hydratedPmcSet.has(id)).slice(0, 6);
      await Promise.all(
        missingPmc.map(async (pmcid) => {
          const epmcXml = await session.fetchText(
            "epmc",
            `https://www.ebi.ac.uk/europepmc/webservices/rest/PMC${pmcid}/fullTextXML`,
            8500
          );
          let paras = extractJatsBodyParagraphsClient(epmcXml);
          if (paras.length < 3) {
            const biocJson = await session.fetchJson(
              "ncbi",
              `https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/pmcoa.cgi/BioC_json/PMC${pmcid}/unicode`,
              8500
            );
            if (biocJson) paras = extractBioCParagraphsClient(biocJson);
          }
          if (paras.length >= 3) {
            hydratedPmcSet.add(pmcid);
            paraWorks.push({
              db: "PMC / BioC Open-Access",
              title: paras[0].slice(0, 140),
              authors: "",
              url: `https://pmc.ncbi.nlm.nih.gov/articles/PMC${pmcid}/`,
              text: paras.join("\n")
            });
          }
        })
      );
    }

    // Balanced Smart Hydration via Cloudflare Worker (/api/oa-fulltext):
    // Unlimited structured XML/HTML across top 8 OA candidates + up to 4 Open-Access PDF parses per paragraph!
    const paraRestrictedHits = [];
    if (oaCandidateMap.size > 0) {
      const rankedOa = Array.from(oaCandidateMap.values())
        .sort(
          (a, b) =>
            b.hitCount - a.hitCount ||
            (b.matchedViaFulltextSearch ? 1 : 0) - (a.matchedViaFulltextSearch ? 1 : 0) ||
            a.key.localeCompare(b.key)
        )
        .slice(0, 8);

      let pdfParsedCount = 0;
      for (const cand of rankedOa) {
        if (cand.pmcid && hydratedPmcSet.has(cand.pmcid)) continue;
        if (cand.doi && hydratedDoiSet.has(cand.doi.toLowerCase())) continue;

        const wRes = await session.hydrateViaWorker({
          pmcid: cand.pmcid,
          doi: cand.doi,
          arxivId: cand.arxivId,
          urls: Array.from(cand.urls).sort(),
          allowPdf: pdfParsedCount < 4
        });

        if (wRes && wRes.ok && wRes.kind === "text" && Array.isArray(wRes.paragraphs) && wRes.paragraphs.length >= 3) {
          if (cand.pmcid) hydratedPmcSet.add(cand.pmcid);
          if (cand.doi) hydratedDoiSet.add(cand.doi.toLowerCase());
          paraWorks.push({
            db: "Open-Access Full-Text",
            title: cand.title,
            authors: cand.authors,
            url: cand.url || wRes.sourceUrl || "",
            text: wRes.paragraphs.join("\n")
          });
          continue;
        }

        if (wRes && wRes.ok && wRes.kind === "pdf" && wRes.arrayBuffer && pdfParsedCount < 4) {
          pdfParsedCount++;
          const pdfTxt = await extractOnlineOaPdf(wRes.arrayBuffer);
          if (countWordsFast(pdfTxt) >= 40) {
            if (cand.pmcid) hydratedPmcSet.add(cand.pmcid);
            if (cand.doi) hydratedDoiSet.add(cand.doi.toLowerCase());
            paraWorks.push({
              db: "Open-Access PDF",
              title: cand.title,
              authors: cand.authors,
              url: cand.url || wRes.sourceUrl || "",
              text: pdfTxt
            });
            continue;
          }
        }

        // Direct browser CORS fallback when running in static-only mode (without worker.js):
        // 1) Resolve DOI -> Europe PMC fullTextXML directly via CORS
        // 2) Fetch OpenAlex Content API PDF directly via CORS when OpenAlex API key is set
        if (!wRes) {
          if (cand.doi) {
            const epmcDoi = await session.fetchJson(
              "epmc",
              `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent('DOI:"' + cand.doi + '"')}&resultType=core&pageSize=1&format=json`,
              6500
            );
            const recPmc = String(epmcDoi?.resultList?.result?.[0]?.pmcid || "").replace(/^PMC/i, "").trim();
            if (recPmc && !hydratedPmcSet.has(recPmc)) {
              const epmcXml = await session.fetchText(
                "epmc",
                `https://www.ebi.ac.uk/europepmc/webservices/rest/PMC${recPmc}/fullTextXML`,
                8500
              );
              const paras = extractJatsBodyParagraphsClient(epmcXml);
              if (paras.length >= 3) {
                hydratedPmcSet.add(recPmc);
                hydratedDoiSet.add(cand.doi.toLowerCase());
                paraWorks.push({
                  db: "Europe PMC Full-Text",
                  title: cand.title,
                  authors: cand.authors,
                  url: cand.url || `https://pmc.ncbi.nlm.nih.gov/articles/PMC${recPmc}/`,
                  text: paras.join("\n")
                });
                continue;
              }
            }
          }

          const oaContentPdfUrl = Array.from(cand.urls).find((u) => u.includes("content.openalex.org/works/"));
          if (oaContentPdfUrl && pdfParsedCount < 4) {
            try {
              const pdfRes = await fetchBounded(oaContentPdfUrl, session.signal, 12000);
              if (pdfRes && pdfRes.ok) {
                pdfParsedCount++;
                const pdfTxt = await extractOnlineOaPdf(await pdfRes.arrayBuffer());
                if (countWordsFast(pdfTxt) >= 40) {
                  if (cand.doi) hydratedDoiSet.add(cand.doi.toLowerCase());
                  paraWorks.push({
                    db: "OpenAlex Full-Text PDF",
                    title: cand.title,
                    authors: cand.authors,
                    url: cand.url,
                    text: pdfTxt
                  });
                  continue;
                }
              }
            } catch (_) {}
          }
        }

        // If OpenAlex fulltext.search confirmed this free paper contains the paragraph's body terms,
        // but the publisher blocked automated body download, record a non-inflating Full-Text Index Hit notice!
        if (cand.matchedViaFulltextSearch && cand.hitCount >= 3) {
          paraRestrictedHits.push({
            key: cand.key,
            title: cand.title,
            authors: cand.authors,
            url: cand.url || (cand.doi ? `https://doi.org/${cand.doi}` : ""),
            hitCount: cand.hitCount
          });
        }
      }
    }

    // Sort deterministically before deduplicating so Promise.all network timing never changes candidate order!
    paraWorks.sort((a, b) => {
      const ka = `${a.db}::${(a.url || a.title).toLowerCase()}`;
      const kb = `${b.db}::${(b.url || b.title).toLowerCase()}`;
      return ka.localeCompare(kb) || b.text.length - a.text.length;
    });

    const deduped = [];
    const seen = new Set();
    for (const w of paraWorks) {
      const k = `${w.db}::${(w.url || w.title).toLowerCase()}`;
      if (seen.has(k)) continue;
      seen.add(k);
      deduped.push(w);
    }

    return { works: deduped, restrictedHits: paraRestrictedHits };
  }

  function worksToCandidateSentences(works) {
    const out = [];
    if (!works || !works.length) return out;
    for (let wIdx = 0; wIdx < works.length; wIdx++) {
      const w = works[wIdx];
      const paras = w.text.split(/\n+/);
      for (let pIdx = 0; pIdx < paras.length; pIdx++) {
        const sents = splitSentences(paras[pIdx]);
        for (let sIdx = 0; sIdx < sents.length; sIdx++) {
          const st = sents[sIdx];
          if (countWordsFast(st) >= 5) {
            out.push({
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
    return out;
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
    let bestTieKey = "";

    for (const cIdx of bigramCandSet) {
      const cand = pool[cIdx];
      if (cand.isWindow) continue;
      const al = alignPrepared(segText, segToks, cand, minW, charOffsetBase);
      if (al) {
        const rank = al.similarity + (al.matchType === "exact" ? 0.16 : 0.05);
        const tieKey = `${cand.db}::${cand.title}::${cand.text.length}`;
        if (rank > bestRank + 1e-9 || (Math.abs(rank - bestRank) <= 1e-9 && (!bestTieKey || tieKey < bestTieKey))) {
          bestRank = rank;
          bestTieKey = tieKey;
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
        const tieKey = `${cand.db}::${cand.title}::${cand.text.length}`;
        if (ps && (ps.similarity > bestRank + 1e-9 || (Math.abs(ps.similarity - bestRank) <= 1e-9 && (!bestTieKey || tieKey < bestTieKey)))) {
          bestRank = ps.similarity;
          bestTieKey = tieKey;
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
          const primary = [...clauseHits].sort(
            (a, b) =>
              b.matchedWords - a.matchedWords ||
              b.similarity - a.similarity ||
              `${a.db}::${a.title}`.localeCompare(`${b.db}::${b.title}`)
          )[0];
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

      const localCorpusPool = [];
      corpus.forEach((doc) => {
        doc.sents.forEach((st) => {
          localCorpusPool.push({
            db: `Local (${doc.category})`,
            cat: doc.category,
            title: doc.title,
            authors: doc.authors,
            url: "",
            text: st
          });
        });
      });

      // Group sentences by paragraph so every paragraph runs independent candidate retrieval & independent TF-IDF / alignment scoring!
      const paraMap = new Map();
      for (let i = 0; i < parsed.sentences.length; i++) {
        const s = parsed.sentences[i];
        if (!paraMap.has(s.paragraphIndex)) paraMap.set(s.paragraphIndex, []);
        paraMap.get(s.paragraphIndex).push(s);
      }
      const paraGroups = Array.from(paraMap.entries()).map(([paragraphIndex, sentences]) => ({
        paragraphIndex,
        sentences
      }));

      // Symmetric per-paragraph probe budget (identical = 10 for 1..8 paragraphs so P1, P2, P1+P2, and P2+P1 query identically!)
      const maxProbesPerPara = paraGroups.length <= 8 ? 10 : paraGroups.length <= 20 ? 5 : 3;
      const paraOnlineWorks = new Array(paraGroups.length).fill(null).map(() => []);
      const paraRestrictedLists = new Array(paraGroups.length).fill(null).map(() => []);

      let onlineWorksCount = 0;
      let dbSummary = {};
      let openAlexNote = "";

      if ($("chk-online").checked && paraGroups.length > 0) {
        const oaKey = $("openalex-key")?.value.trim() || "";
        const serperKey = $("serper-key")?.value.trim() || "";
        try {
          if (oaKey) localStorage.setItem("veriscient_openalex_key_v1", oaKey);
          if (serperKey) localStorage.setItem("veriscient_serper_key_v1", serperKey);
        } catch (_) {}
        const session = createSharedOnlineSession(signal, oaKey, serperKey);

        let completedParas = 0;
        let cursor = 0;
        const workerCount = Math.min(3, paraGroups.length);
        setStep(24, `Searching abstracts & Open-Access full texts independently across ${paraGroups.length} paragraph(s)...`);

        await Promise.all(
          Array.from({ length: workerCount }, async () => {
            while (cursor < paraGroups.length) {
              if (signal.aborted) throw new Error("Scan cancelled.");
              const gIdx = cursor++;
              const pg = paraGroups[gIdx];
              const resPara = await retrieveParagraphOnlineWorks(pg.sentences, session, maxProbesPerPara);
              paraOnlineWorks[gIdx] = resPara.works || [];
              paraRestrictedLists[gIdx] = resPara.restrictedHits || [];
              completedParas++;
              const pct = 24 + Math.round((completedParas / Math.max(paraGroups.length, 1)) * 56);
              setStep(
                pct,
                `Hydrated abstracts & Open-Access full text for ${completedParas} / ${paraGroups.length} paragraph(s)...`
              );
            }
          })
        );

        openAlexNote = session.getOpenAlexNote();
        const globalWorksSeen = new Set();
        const rawDbCounts = {};
        for (let gIdx = 0; gIdx < paraOnlineWorks.length; gIdx++) {
          for (const w of paraOnlineWorks[gIdx]) {
            const wk = `${w.db}::${(w.url || w.title).toLowerCase()}`;
            if (globalWorksSeen.has(wk)) continue;
            globalWorksSeen.add(wk);
            rawDbCounts[w.db] = (rawDbCounts[w.db] || 0) + 1;
          }
        }
        onlineWorksCount = globalWorksSeen.size;
        Object.keys(rawDbCounts)
          .sort()
          .forEach((k) => {
            dbSummary[k] = rawDbCounts[k];
          });
      }

      if (signal.aborted) throw new Error("Scan cancelled.");
      setStep(82, `Scoring ${paraGroups.length} paragraph(s) independently with document-level TF-IDF & alignment pools...`);
      await yieldToUI();

      const matches = {};
      const uniqueOnlineCandidateKeys = new Set();

      for (let gIdx = 0; gIdx < paraGroups.length; gIdx++) {
        if (signal.aborted) throw new Error("Scan cancelled.");
        const pg = paraGroups[gIdx];
        const paraCands = worksToCandidateSentences(paraOnlineWorks[gIdx]);
        for (let c = 0; c < paraCands.length; c++) {
          const pc = paraCands[c];
          uniqueOnlineCandidateKeys.add(`${pc.db}::${pc.title}::${pc.text}`);
        }

        const pgPool = localCorpusPool.length > 0 ? [...localCorpusPool, ...paraCands] : paraCands;
        const pct = 84 + Math.round(((gIdx + 1) / Math.max(paraGroups.length, 1)) * 13);
        setStep(
          pct,
          `Aligning paragraph ${gIdx + 1} / ${paraGroups.length} (${pgPool.length.toLocaleString()} isolated source sentences)...`
        );

        const { matches: pgMatches } = await alignDocumentSentences(
          pg.sentences,
          pgPool,
          minW,
          surname,
          signal,
          null
        );
        Object.assign(matches, pgMatches);
        if (gIdx % 3 === 2) await yieldToUI();
      }

      const totalIndexedCandidates = localCorpusPool.length + uniqueOnlineCandidateKeys.size;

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
        .sort((a, b) => b.words - a.words || b.sentenceHits - a.sentenceHits || a.key.localeCompare(b.key))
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

      // Deduplicate non-inflating Publisher-Restricted Full-Text Index Hits (excluding papers already matched in sources!)
      const matchedTitlesLower = new Set(sources.map((s) => s.title.toLowerCase()));
      const matchedUrlsLower = new Set(sources.map((s) => (s.url || "").toLowerCase()).filter(Boolean));
      const restrictedAgg = new Map();
      for (const rList of paraRestrictedLists) {
        for (const rh of rList) {
          const tl = (rh.title || "").toLowerCase();
          const ul = (rh.url || "").toLowerCase();
          if ((tl && matchedTitlesLower.has(tl)) || (ul && matchedUrlsLower.has(ul))) continue;
          if (!restrictedAgg.has(rh.key)) {
            restrictedAgg.set(rh.key, { ...rh });
          } else {
            restrictedAgg.get(rh.key).hitCount += rh.hitCount;
          }
        }
      }
      const restrictedFtHits = Array.from(restrictedAgg.values())
        .sort((a, b) => b.hitCount - a.hitCount || a.key.localeCompare(b.key))
        .slice(0, 6);

      const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
      const report = {
        id: Date.now().toString(36),
        title: $("doc-title").value.trim() || "Untitled Manuscript",
        createdAt: new Date().toISOString(),
        parsed,
        matches,
        sources,
        restrictedFtHits,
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

    const savedSerperKey = localStorage.getItem("veriscient_serper_key_v1") || "";
    if (savedSerperKey && $("serper-key")) $("serper-key").value = savedSerperKey;
    $("serper-key")?.addEventListener("input", () => {
      try { localStorage.setItem("veriscient_serper_key_v1", $("serper-key").value.trim()); } catch (_) {}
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
        <strong>Sentence-Level Coverage (v4.5 + Open-Access Full-Text):</strong> Evaluated <strong>${totalSents.toLocaleString()}</strong> sentences
        (<strong>${r.parsed.bodyWords.toLocaleString()}</strong> words) independently across <strong>${r.parsed.paragraphs.length.toLocaleString()}</strong> paragraph(s) against
        <strong>${r.totalCandidates.toLocaleString()}</strong> source sentences
        (${r.onlineWorksCount} online works${dbText ? " — " + esc(dbText) : ""}, ${corpus.length} local corpus docs)${onlineZeroWarning}${oaNotice}
      </span>
      <span class="mono-pill">${r.elapsed}s</span>
    `;

    const rftWrap = $("restricted-ft-wrap");
    if (rftWrap) {
      const rHits = r.restrictedFtHits || [];
      if (!rHits.length) {
        rftWrap.style.display = "none";
        rftWrap.innerHTML = "";
      } else {
        rftWrap.style.display = "block";
        rftWrap.innerHTML = `
          <div class="surface-card" style="border-left: 4px solid var(--tier-para-border); padding: 0.75rem 1rem; font-size: 0.81rem;">
            <div style="font-weight: 700; color: var(--ink-primary); margin-bottom: 0.25rem;">
              Full-Text Index Match Detected (Publisher Body Download Restricted — Not Counted in Similarity %)
            </div>
            <div style="color: var(--ink-secondary); margin-bottom: 0.45rem;">
              OpenAlex's full-text index matched your passage inside the body of the article(s) below, but the publisher blocked automated server downloads of the full body text. Add a Serper API key or drop the article's PDF into <strong>Reference Corpus</strong> for 100% sentence-by-sentence highlighting:
            </div>
            <div style="display: flex; flex-direction: column; gap: 0.28rem;">
              ${rHits
                .map((h) => {
                  const link = h.url
                    ? `<a href="${esc(h.url)}" target="_blank" rel="noopener" class="ext-link">${esc(h.title)} &nearr;</a>`
                    : `<strong>${esc(h.title)}</strong>`;
                  return `<div>&bull; ${link}${h.authors ? ` <span style="color: var(--ink-muted);">(${esc(h.authors)})</span>` : ""}</div>`;
                })
                .join("")}
            </div>
          </div>
        `;
      }
    }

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
        .slice(0, 500);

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
      out = out.replace(new RegExp(`\\b(${safe}\\w*)\\b`, "gi"), '<span class="term-hit">$1</span>');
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
