/* ==========================================================================
   VeriScient — 8-Stage Sentence, Neural Embedding & Optional LLM Pipeline (v5.4)
   Stage 1: Split submitted document into sentences (and compound sub-clauses)
   Stage 2: Normalize each sentence (lowercase, strip punctuation/spacing, optional lemmatization)
   Stage 3: Search reference database + live web corpus for candidate passages
   Stage 4: Compare & pair each submitted sentence with retrieved candidates
   Stage 5: Exact/String similarity for Direct Copying + 384-d MiniLM Neural Embeddings for Paraphrasing
   Stage 6: Optional LLM final semantic judgment (Gemini / OpenAI / Groq / OpenRouter)
   Stage 7: Return matching sentence, source sentence, source URL/doc, similarity score & plagiarism type
   Stage 8: Combine sentence results into an overall plagiarism percentage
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
    "isolates","isolate","products","product","diseases","disease","activity","known","including"
  ]);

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

  // Dictionary of Irregular English & Scientific Lemmas (Stage 2 Lemmatizer)
  const IRREGULAR_LEMMAS = {
    am: "be", is: "be", are: "be", was: "be", were: "be", been: "be", being: "be",
    has: "have", had: "have", having: "have",
    does: "do", did: "do", done: "do", doing: "do",
    mice: "mouse", murine: "mouse",
    bacteria: "bacterium", bacterial: "bacterium",
    fungi: "fungus", fungal: "fungus",
    analyses: "analysis", analyzed: "analyze", analysing: "analyze", analyzing: "analyze",
    hypotheses: "hypothesis",
    phenomena: "phenomenon",
    criteria: "criterion",
    indices: "index", indexes: "index",
    matrices: "matrix",
    media: "medium",
    spectra: "spectrum",
    data: "datum",
    loci: "locus",
    genera: "genus",
    species: "species",
    series: "series",
    children: "child",
    men: "man", women: "woman",
    went: "go", gone: "go", goes: "go",
    wrote: "write", written: "write", writing: "write",
    took: "take", taken: "take", taking: "take",
    gave: "give", given: "give", giving: "give",
    made: "make", making: "make",
    found: "find", finding: "find", findings: "find",
    showed: "show", shown: "show", showing: "show",
    saw: "see", seen: "see", seeing: "see",
    knew: "know", known: "know", knowing: "know",
    came: "come", coming: "come",
    arose: "arise", arisen: "arise", arising: "arise",
    led: "lead", leading: "lead",
    held: "hold", holding: "hold",
    kept: "keep", keeping: "keep",
    built: "build", building: "build",
    sent: "send", sending: "send",
    spent: "spend", spending: "spend",
    lost: "lose", losing: "lose",
    cut: "cut", cuts: "cut", cutting: "cut",
    set: "set", sets: "set", setting: "set",
    put: "put", puts: "put", putting: "put",
    run: "run", ran: "run", running: "run",
    bound: "bind", binding: "bind",
    fed: "feed", feeding: "feed",
    bred: "breed", breeding: "breed",
    grown: "grow", grew: "grow", growing: "grow",
    drawn: "draw", drew: "draw", drawing: "draw",
    chosen: "choose", chose: "choose", choosing: "choose",
    driven: "drive", drove: "drive", driving: "drive",
    broken: "break", broke: "break", breaking: "break",
    spoken: "speak", spoke: "speak",
    hidden: "hide", hid: "hide",
    fallen: "fall", fell: "fall",
    risen: "rise", rose: "rise", rising: "rise",
    living: "live", lived: "live", lives: "live",
    using: "use", used: "use", uses: "use", usage: "use",
    utilizing: "utilize", utilized: "utilize", utilizes: "utilize", utilisation: "utilize", utilization: "utilize",
    evaluating: "evaluate", evaluated: "evaluate", evaluates: "evaluate", evaluation: "evaluate",
    characterizing: "characterize", characterized: "characterize", characterization: "characterize",
    isolating: "isolate", isolated: "isolate", isolates: "isolate", isolation: "isolate",
    screening: "screen", screened: "screen", screens: "screen",
    demonstrating: "demonstrate", demonstrated: "demonstrate", demonstrates: "demonstrate", demonstration: "demonstrate",
    inhibiting: "inhibit", inhibited: "inhibit", inhibition: "inhibit", inhibitory: "inhibit",
    proliferating: "proliferate", proliferation: "proliferate", proliferative: "proliferate",
    modifying: "modify", modified: "modify", modification: "modify",
    cleaving: "cleave", cleaved: "cleave", cleavage: "cleave",
    removing: "remove", removed: "remove", removal: "remove",
    inserting: "insert", inserted: "insert", insertion: "insert",
    delivering: "deliver", delivered: "deliver", delivery: "deliver",
    reducing: "reduce", reduced: "reduce", reduction: "reduce",
    producing: "produce", produced: "produce", production: "produce",
    inducing: "induce", induced: "induce", induction: "induce",
    synthesizing: "synthesize", synthesized: "synthesize", synthesis: "synthesize",
    diagnosing: "diagnose", diagnosed: "diagnose", diagnosis: "diagnose", diagnostic: "diagnose",
    infecting: "infect", infected: "infect", infection: "infect", infectious: "infect",
    resisting: "resist", resisted: "resist", resistance: "resist", resistant: "resist",
    adhering: "adhere", adhered: "adhere", adherence: "adhere", adhesion: "adhere",
    expressing: "express", expressed: "express", expression: "express",
    mutating: "mutate", mutated: "mutate", mutation: "mutate",
    regulating: "regulate", regulated: "regulate", regulation: "regulate",
    activating: "activate", activated: "activate", activation: "activate",
    harboring: "harbor", harbored: "harbor", harbors: "harbor", harbouring: "harbor", harbours: "harbor",
    focusing: "focus", focused: "focus", focuses: "focus", focussing: "focus", focussed: "focus",
    studies: "study", studied: "study", studying: "study",
    properties: "property",
    activities: "activity",
    approaches: "approach",
    diseases: "disease",
    pathogens: "pathogen",
    strains: "strain",
    genomes: "genome",
    humans: "human",
    animals: "animal",
    products: "product",
    traits: "trait",
    microorganisms: "microorganism",
    microbes: "microbe",
    disorders: "disorder",
    stools: "stool"
  };

  // Cross-Disciplinary Synonym Concept Synsets (first element is canonical search keyword)
  const SYNONYM_CLUSTERS = [
    ["beneficial","helpful","favorable","advantageous","salutary","protective","healthpromoting"],
    ["live","living","viable","alive"],
    ["microorganism","microbe","microbiota","microflora","bacterium","bacteria","germ"],
    ["provide","offer","deliver","supply","furnish","confer","afford","yield"],
    ["secure","safe","harmless","nontoxic","benign","welltolerated"],
    ["management","manage","treatment","treat","therapy","therapeutic","control","remedy","intervention","alleviation"],
    ["several","multiple","various","numerous","diverse","many","varied","assorted"],
    ["disease","disorder","illness","ailment","pathology","condition","syndrome","affliction","malady","infection"],
    ["diarrhea","diarrheal","antidiarrheal","diarrhoea","diarrhoeal","loose","stool"],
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
    ["symptom","sign","manifestation","episode","severity","output","defecation"],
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
    ["population","cohort","group","participant","subject","patient"],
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
    ["location","site","position","region","target","spot"],
    ["desired","chosen","selected","specific","targeted","intended","predetermined"],
    ["antiviral","phage","bacteriophage","viral","immune","defense","immunity","protection"],
    ["cell","cellular","intracellular","cytoplasmic","host"],
    ["organism","species","lifeform","creature","biological"],
    ["mechanism","pathway","process","mode","route","cascade","system"],
    ["algorithm","model","network","architecture","classifier","predictor","estimator"],
    ["train","training","learn","learning","optimize","optimization","calibrate","finetune"],
    ["predict","prediction","forecast","estimate","estimation","infer","inference","classify","classification"],
    ["compute","computation","computational","calculate","calculation","simulate","simulation"],
    ["energy","power","electricity","thermal","caloric","wattage"],
    ["emission","pollutant","discharge","greenhouse","carbon","exhaust","effluent"],
    ["climate","environmental","ecological","atmospheric","ecosystem","biosphere"],
    ["policy","regulation","governance","legislation","mandate","guideline","standard"],
    ["economic","financial","fiscal","monetary","market","commercial","cost","expense","expenditure"],
    ["consume","consumption","intake","uptake","ingest","ingestion","absorb","absorption"],
    ["synthesize","synthesis","produce","production","generate","generation","fabricate","manufacture"],
    ["relationship","relationships","connection","connections","correlation","association","linkage"],
    ["degrade","degradation","decompose","decomposition","breakdown","hydrolysis","catabolism"],
    ["toxicity","toxic","cytotoxic","cytotoxicity","adverse","harmful","deleterious","noxious"],
    ["mortality","death","fatality","lethality"],
    ["prevalence","incidence","occurrence","burden","spread","distribution"],
    ["diagnose","diagnosis","diagnostic","biomarker","prognosis","prognostic"]
  ];

  const DOT = "\uE000";
  const CORPUS_KEY = "veriscient_prod_corpus_v1";
  const HISTORY_KEY = "veriscient_prod_history_v1";
  const THEME_KEY = "veriscient_prod_theme";
  const LLM_SESSION_KEY = "veriscient_llm_session_v1";
  const PDF_WORKER_CDN = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  const TRANSFORMERS_CDN = "https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2";
  const MINILM_MODEL_ID = "Xenova/all-MiniLM-L6-v2";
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

  // ==================== STAGE 2: SENTENCE NORMALIZATION & OPTIONAL LEMMATIZATION ====================
  const lemmaCache = new Map();

  function normalizeBritishSpelling(w) {
    return w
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
      .replace(/harbour/g, "harbor")
      .replace(/characteris/g, "characteriz")
      .replace(/utilis/g, "utiliz")
      .replace(/analys/g, "analyz")
      .replace(/organis/g, "organiz");
  }

  // Returns clean dictionary-form lemma (e.g., "microorganisms" -> "microorganism", "isolated" -> "isolate", "mice" -> "mouse")
  function lemmatizeWord(rawWord) {
    const lower = rawWord.toLowerCase();
    if (NUMBER_WORDS[lower]) return NUMBER_WORDS[lower];
    if (IRREGULAR_LEMMAS[lower]) return IRREGULAR_LEMMAS[lower];
    if (lower.length <= 3) return lower;

    const cached = lemmaCache.get(lower);
    if (cached !== undefined) return cached;

    let w = normalizeBritishSpelling(lower);
    if (IRREGULAR_LEMMAS[w]) {
      lemmaCache.set(lower, IRREGULAR_LEMMAS[w]);
      return IRREGULAR_LEMMAS[w];
    }

    let out = w;
    if (w.endsWith("ies") && w.length >= 5) {
      out = w.slice(0, -3) + "y";
    } else if (w.endsWith("ves") && w.length >= 5) {
      out = w.slice(0, -3) + "f";
    } else if (w.endsWith("ing") && w.length >= 6) {
      const base = w.slice(0, -3);
      if (base.length >= 4 && base[base.length - 1] === base[base.length - 2] && !"lsz".includes(base[base.length - 1])) {
        out = base.slice(0, -1);
      } else if (/(?:at|iz|is|ut|uc|iv|id|ov|er|or|it|en)$/.test(base) && !/(?:visit|limit|edit|exhibit|inhibit|develop|consider|deliver|harbor)$/.test(base)) {
        out = base + "e";
      } else {
        out = base;
      }
    } else if (w.endsWith("ed") && w.length >= 5 && !w.endsWith("eed")) {
      if (w.endsWith("ied") && w.length >= 5) {
        out = w.slice(0, -3) + "y";
      } else {
        const base = w.slice(0, -2);
        if (base.length >= 4 && base[base.length - 1] === base[base.length - 2] && !"lsz".includes(base[base.length - 1])) {
          out = base.slice(0, -1);
        } else if (/(?:at|iz|is|ut|uc|iv|id|ov|ur|it)$/.test(base) && !/(?:visit|limit|edit|exhibit|inhibit)$/.test(base)) {
          out = base + "e";
        } else {
          out = base;
        }
      }
    } else if (/(?:ches|shes|xes|zes|sses)$/.test(w) && w.length >= 5) {
      out = w.slice(0, -2);
    } else if (w.endsWith("s") && !/(?:ss|us|is|os|as|ics|sis)$/.test(w) && w.length >= 4) {
      out = w.slice(0, -1);
    }

    if (IRREGULAR_LEMMAS[out]) out = IRREGULAR_LEMMAS[out];
    if (lemmaCache.size > 50000) lemmaCache.clear();
    lemmaCache.set(lower, out);
    return out;
  }

  // Deeper morphological stemmer used for concept synset lookup
  const stemCache = new Map();
  function stemForConcept(rawWord) {
    const lem = lemmatizeWord(rawWord);
    if (lem.length <= 4) return lem;
    const cached = stemCache.get(lem);
    if (cached !== undefined) return cached;
    let s = lem;
    for (const suf of [
      "izations","ization","ational","abilities","ability","ologies","ology",
      "ations","ation","ments","ment","ities","ity","ances","ance","ences",
      "ence","ingly","ions","ion","ates","ate","ives","ive","ous","al","ic","ly"
    ]) {
      if (s.endsWith(suf) && s.length - suf.length >= 3) {
        s = s.slice(0, -suf.length);
        break;
      }
    }
    if (s.endsWith("e") && s.length >= 5) s = s.slice(0, -1);
    if (stemCache.size > 50000) stemCache.clear();
    stemCache.set(lem, s);
    return s;
  }

  const STEM_TO_CONCEPT = new Map();
  const CONCEPT_CANONICAL = new Map();
  SYNONYM_CLUSTERS.forEach((group, idx) => {
    const cid = `c#${idx}`;
    CONCEPT_CANONICAL.set(cid, group[0]);
    group.forEach((word) => {
      const clean = word.toLowerCase().replace(/[^a-z0-9]/g, "");
      if (!clean) return;
      STEM_TO_CONCEPT.set(clean, cid);
      STEM_TO_CONCEPT.set(lemmatizeWord(clean), cid);
      STEM_TO_CONCEPT.set(stemForConcept(clean), cid);
    });
  });

  function getConcept(norm, lemma) {
    if (STEM_TO_CONCEPT.has(norm)) return STEM_TO_CONCEPT.get(norm);
    if (STEM_TO_CONCEPT.has(lemma)) return STEM_TO_CONCEPT.get(lemma);
    const st = stemForConcept(lemma);
    if (STEM_TO_CONCEPT.has(st)) return STEM_TO_CONCEPT.get(st);
    if (norm.startsWith("anti") && norm.length >= 8) {
      const sub = stemForConcept(norm.slice(4));
      if (STEM_TO_CONCEPT.has(sub)) return STEM_TO_CONCEPT.get(sub);
    }
    return st;
  }

  function stripInlineCitations(text) {
    return String(text ?? "")
      .replace(/\[([^\]]+)\]\(https?:\/\/[^)\s]+\)/g, "$1")
      .replace(/https?:\/\/\S+/g, " ")
      .replace(/\[\s*\d+(?:\s*[-–,]\s*\d+)*\s*\]/g, " ")
      .replace(/\((?:[A-Z][A-Za-z\u00C0-\u017F'-]+(?:\s+(?:et\s+al\.?|and\s+[A-Z][A-Za-z\u00C0-\u017F'-]+|&\s*[A-Z][A-Za-z\u00C0-\u017F'-]+))?,?\s*\d{4}[a-z]?(?:\s*[,;]\s*)?)+\)/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function isBoilerplateSentence(text) {
    const clean = stripInlineCitations(text).trim();
    return BOILERPLATE_PATTERNS.some((re) => re.test(clean));
  }

  /**
   * Stage 2: Normalize each sentence — lowercase, remove unnecessary punctuation/spacing, optionally lemmatize.
   */
  function stage2NormalizeSentence(rawText, useLemmatize = true) {
    const citationCleaned = stripInlineCitations(rawText);
    const raw = [];
    const re = /[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g;
    let m;
    while ((m = re.exec(rawText)) !== null) {
      const orig = m[0];
      const norm = orig.toLowerCase().replace(/-/g, "");
      if (!norm) continue;
      raw.push({ orig, norm, start: m.index, end: m.index + orig.length });
    }

    const toks = [];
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
          pair === "bile_salts" ||
          pair === "loose_stool" ||
          pair === "loose_stools"
        ) {
          const mergedNorm = pair.startsWith("loose_stool") ? "diarrhea" : cur.norm + nxt.norm;
          const lemma = useLemmatize ? lemmatizeWord(mergedNorm) : mergedNorm;
          toks.push({
            orig: `${cur.orig} ${nxt.orig}`,
            norm: mergedNorm,
            lemma,
            stem: useLemmatize ? stemForConcept(mergedNorm) : mergedNorm,
            concept: getConcept(mergedNorm, lemma),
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
      const lemma = useLemmatize ? lemmatizeWord(mappedNorm) : mappedNorm;
      const activeRoot = useLemmatize ? stemForConcept(mappedNorm) : mappedNorm;
      const isStop = STOP.has(cur.norm);
      const concept = isStop ? activeRoot : getConcept(mappedNorm, lemma);
      const isSpecific =
        !isStop &&
        !PARAPHRASE_VOLATILE.has(cur.norm) &&
        !PARAPHRASE_VOLATILE.has(lemma) &&
        (mappedNorm.length >= 4 || /\d/.test(mappedNorm) || /^[A-Z]{2,}/.test(cur.orig));

      toks.push({
        orig: cur.orig,
        norm: mappedNorm,
        lemma,
        stem: activeRoot,
        concept,
        start: cur.start,
        end: cur.end,
        stop: isStop,
        isSpecific
      });
    }

    // Lowercased, punctuation-stripped, single-spaced normalized surface string
    const normalizedSurface = citationCleaned
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    // Normalized + optionally lemmatized sequence for display & inspection
    const normalizedProcessed = toks.map((t) => (useLemmatize ? t.lemma : t.norm)).join(" ");

    return {
      toks,
      normalizedSurface,
      normalizedProcessed,
      cleanForEmbedding: citationCleaned.replace(/\s+/g, " ").trim()
    };
  }

  // ==================== EXACT / STRING SIMILARITY & HYBRID VECTOR HELPERS ====================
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

  // Stage 5a: Direct / Exact String Similarity (normalized containment + character 3-gram Sørensen-Dice)
  function computeDirectStringSimilarity(normA, normB) {
    if (!normA || !normB) return 0;
    if (normA === normB) return 1.0;
    if (normA.length >= 24 && normB.includes(normA)) return 0.99;
    if (normB.length >= 24 && normA.includes(normB)) {
      return Math.min(0.98, normB.length / Math.max(normA.length, 1) + 0.15);
    }
    if (normA.length < 6 || normB.length < 6) return 0;

    const triA = new Map();
    let countA = 0;
    for (let i = 0; i <= normA.length - 3; i++) {
      const g = normA.slice(i, i + 3);
      triA.set(g, (triA.get(g) || 0) + 1);
      countA++;
    }
    let inter = 0;
    let countB = 0;
    for (let i = 0; i <= normB.length - 3; i++) {
      const g = normB.slice(i, i + 3);
      countB++;
      const avail = triA.get(g);
      if (avail > 0) {
        inter++;
        triA.set(g, avail - 1);
      }
    }
    return countA + countB > 0 ? (2 * inter) / (countA + countB) : 0;
  }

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

  // ==================== STAGE 5B: REAL 384-D NEURAL SENTENCE EMBEDDINGS (MiniLM-L6-v2 WASM) ====================
  let neuralExtractorPromise = null;
  let neuralModelFailed = false;

  async function getNeuralEmbeddingExtractor(onStep) {
    if (neuralModelFailed) return null;
    if (neuralExtractorPromise) return neuralExtractorPromise;
    neuralExtractorPromise = (async () => {
      try {
        if (onStep) onStep(79, "Loading 384-d MiniLM-L6-v2 neural sentence embedding model (cached in browser)...");
        const mod = await import(TRANSFORMERS_CDN);
        if (mod.env) {
          mod.env.allowLocalModels = false;
        }
        const extractor = await mod.pipeline("feature-extraction", MINILM_MODEL_ID, { quantized: true });
        return extractor;
      } catch (_) {
        neuralModelFailed = true;
        neuralExtractorPromise = null;
        return null;
      }
    })();
    return neuralExtractorPromise;
  }

  async function computeBatchNeuralEmbeddings(texts, extractor, signal, onProgress) {
    const cache = new Map();
    const unique = [];
    for (let i = 0; i < texts.length; i++) {
      const t = texts[i];
      if (t && !cache.has(t)) {
        cache.set(t, null);
        unique.push(t);
      }
    }
    const batchSize = 12;
    for (let i = 0; i < unique.length; i += batchSize) {
      if (signal?.aborted) throw new Error("Scan cancelled.");
      const slice = unique.slice(i, i + batchSize);
      const out = await extractor(slice, { pooling: "mean", normalize: true });
      const dim = out.dims[1] || 384;
      const data = out.data;
      for (let b = 0; b < slice.length; b++) {
        const vec = new Float32Array(dim);
        const base = b * dim;
        for (let d = 0; d < dim; d++) vec[d] = data[base + d];
        cache.set(slice[b], vec);
      }
      if (onProgress) onProgress(Math.min(unique.length, i + slice.length), unique.length);
      await yieldToUI();
    }
    return cache;
  }

  function dotFloat32(a, b) {
    if (!a || !b || a.length !== b.length) return 0;
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
    return sum;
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

  // ==================== STAGE 1: SPLIT SUBMITTED DOCUMENT INTO SENTENCES ====================
  function normalizeUnicodeLayout(t) {
    return String(t ?? "")
      .replace(/\r\n/g, "\n")
      .replace(/\[([^\]]+)\]\(https?:\/\/[^)\s]+\)/g, "$1")
      .replace(/[\u2009\u202f\u00a0]/g, " ")
      .replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, "-")
      .replace(/\ufb01/g, "fi")
      .replace(/\ufb02/g, "fl")
      .trim();
  }

  function splitSentences(para) {
    const clean = normalizeUnicodeLayout(para);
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

  function extractSubClauses(sentText, useLemmatize) {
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
    return clauses
      .map((c) => ({ ...c, normData: stage2NormalizeSentence(c.text, useLemmatize) }))
      .filter((c) => c.normData.toks.length >= 6);
  }

  function isNoiseLine(t) {
    if (!t) return true;
    if (/\.{5,}\s*\d*$/.test(t)) return true;
    if (/^(?:page\s*)?\d{1,4}(?:\s*of\s*\d{1,4})?$/i.test(t)) return true;
    return false;
  }

  /**
   * Stage 1 + Stage 2 combined document parser: splits submitted document into sentences and normalizes/lemmatizes each.
   */
  async function stage1And2ParseDocument(rawText, { excludeRefs = true, excludeQuotes = false, useLemmatize = true } = {}, onProgress = null) {
    const norm = normalizeUnicodeLayout(rawText);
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

        const normData = stage2NormalizeSentence(st, useLemmatize);
        if (!normData.toks.length) continue;

        sList.push({
          index: sIdx++,
          paragraphIndex: pIdx,
          section: sentQuote ? "quote" : sec,
          text: st,
          normalizedSurface: normData.normalizedSurface,
          normalizedProcessed: normData.normalizedProcessed,
          cleanForEmbedding: normData.cleanForEmbedding,
          toks: normData.toks,
          wordCount: normData.toks.length,
          boilerplate: isBoilerplateSentence(st),
          clauses: normData.toks.length >= 14 ? extractSubClauses(st, useLemmatize) : []
        });
      }
    }

    return {
      paragraphs: pList,
      sentences: sList,
      bodyWords: sList.reduce((acc, s) => acc + s.wordCount, 0),
      excludedRefs,
      lemmatized: useLemmatize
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

  // ==================== STAGE 3: SEARCH REFERENCE DATABASE & WEB CORPUS ====================
  function buildSentenceProbe(rawSentText) {
    const clean = stripInlineCitations(rawSentText);
    const words = clean.match(/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g) || [];
    if (words.length < 6 || isBoilerplateSentence(clean)) return null;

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

    const hardAnchors = [];
    const domainTerms = [];
    const canonicalSynonyms = [];
    const seen = new Set();

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const low = w.toLowerCase();
      const cleanW = low.replace(/-/g, "");
      if (STOP.has(low)) continue;

      // Capture canonical synonym targets for heavily paraphrased terms (e.g. "murine" -> "mouse", "stools" -> "diarrhea")
      const lem = lemmatizeWord(cleanW);
      const cid = STEM_TO_CONCEPT.get(cleanW) || STEM_TO_CONCEPT.get(lem);
      if (cid && CONCEPT_CANONICAL.has(cid)) {
        const canon = CONCEPT_CANONICAL.get(cid);
        if (canon && canon !== cleanW && !PARAPHRASE_VOLATILE.has(canon) && canon.length >= 4 && !canonicalSynonyms.includes(canon)) {
          canonicalSynonyms.push(canon);
        }
      }

      if (PARAPHRASE_VOLATILE.has(low) || PARAPHRASE_VOLATILE.has(cleanW)) continue;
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

    const orderedAnchors = [...hardAnchors.slice(0, 2), ...domainTerms].slice(0, 4);
    if (orderedAnchors.length < 2 && words.length < 8) return null;

    const anchorQuery =
      orderedAnchors.length >= 2
        ? orderedAnchors.join(" ")
        : words.filter((w) => !STOP.has(w.toLowerCase())).slice(0, 4).join(" ");

    const canonicalQuery =
      canonicalSynonyms.length >= 1 && orderedAnchors.length >= 1
        ? [...orderedAnchors.slice(0, 2), ...canonicalSynonyms.slice(0, 2)].join(" ")
        : "";

    const naturalWikiTerms = orderedAnchors.slice(0, 3);
    const specificity =
      hardAnchors.length * 2.4 +
      domainTerms.filter((w) => w.length >= 6).length * 1.3 +
      Math.min(words.length, 22) * 0.1;

    return {
      specificity,
      phrase: bestWin,
      anchorQuery,
      canonicalQuery,
      wikiQuery: naturalWikiTerms.length >= 2 ? naturalWikiTerms.join(" ") : anchorQuery,
      naturalQuery: clean.replace(/[^\w\s-]/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 15).join(" ")
    };
  }

  function buildMosaicSearchPlan(sentences) {
    const probes = [];
    const seenAnchorKeys = new Set();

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
      epmcProbes: selected.slice(0, 14),
      crossrefProbes: selected.slice(0, 10),
      wikiProbes: ranked.slice(0, 5),
      pubmedProbes: selected.slice(0, 8),
      pmcPhraseProbes: selected.slice(0, 8),
      webSearchProbes: selected.slice(0, 10)
    };
  }

  function stripHtml(s) {
    return String(s ?? "")
      .replace(/<[^>]+>/g, " ")
      .replace(/\ue62e|\ufb01/g, "fi")
      .replace(/\ufb02/g, "fl")
      .replace(/([a-z])-\s+([a-z])/g, "$1$2")
      .replace(/\s+/g, " ")
      .trim();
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

  // Reconstruct clean sentences from PDF search snippets (fixes ResearchGate/Google PDF mid-sentence line-end periods & ligatures)
  function cleanWebPdfSnippet(raw) {
    return stripHtml(raw)
      .replace(/([a-z,;])\.\s+([a-z])/g, "$1 $2")
      .replace(/\s*\.\.\.+\s*/g, ". ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const WINDOW_DISCOURSE_STOP = new Set([
    "against","according","moreover","additionally","furthermore","notably","despite","following","including"
  ]);

  // Extract up to 2 non-overlapping, strictly contiguous 5-6 word phrases per sentence for exact quoted Google/PDF search.
  // Never bridges across (...), [...], ;, :, or quotes, and penalizes PDF fi/fl/ff ligatures & long hyphenation-prone words.
  function extractContiguousQuotedWindows(sentText) {
    const unwrapped = String(sentText ?? "")
      .replace(/\[([^\]]+)\]\(https?:\/\/[^)\s]+\)/g, "$1")
      .replace(/https?:\/\/\S+/g, " | ");

    let segStr = unwrapped;
    for (let pass = 0; pass < 3; pass++) {
      segStr = segStr
        .replace(/\([^()]*\)/g, " | ")
        .replace(/\[[^\[\]]*\]/g, " | ");
    }
    segStr = segStr.replace(/[;:"“”]/g, " | ");

    const segments = segStr.split("|");
    const candidates = [];

    for (let sIdx = 0; sIdx < segments.length; sIdx++) {
      const rawTokens = segments[sIdx]
        .replace(/[,]/g, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean);

      if (rawTokens.length < 5) continue;
      const winLen = rawTokens.length >= 6 ? 6 : 5;

      for (let i = 0; i <= rawTokens.length - winLen; i++) {
        const slice = rawTokens.slice(i, i + winLen);
        let score = 10.0 + (winLen === 6 ? 1.4 : 0);
        let contentCount = 0;
        let specificCount = 0;
        let valid = true;

        const cleanWords = [];
        for (const rawW of slice) {
          const stripped = rawW.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "");
          if (!stripped) { valid = false; break; }
          const low = stripped.toLowerCase();
          if (stripped.length === 1 && low !== "a") score -= 6.0;
          if (/[^\x20-\x7E]/.test(rawW) || (/tm$/i.test(stripped) && /\d/.test(stripped))) score -= 5.0;
          if (/fi|fl|ff/i.test(stripped)) score -= 4.5;
          if (/[-/]/.test(rawW)) score -= 2.6;
          if (stripped.length >= 13) score -= 2.2;
          else if (stripped.length >= 11) score -= 0.7;

          if (!STOP.has(low) && !WINDOW_DISCOURSE_STOP.has(low) && stripped.length >= 3) {
            contentCount++;
            if (!PARAPHRASE_VOLATILE.has(low)) {
              specificCount++;
              score += 1.6;
            } else {
              score += 0.5;
            }
            if (/\d/.test(stripped)) score += 1.4;
          }
          cleanWords.push(stripped);
        }

        if (!valid || contentCount < 3) continue;
        candidates.push({
          phrase: cleanWords.join(" "),
          segIdx: sIdx,
          start: i,
          end: i + winLen,
          score,
          contentCount,
          specificCount
        });
      }
    }

    candidates.sort((a, b) => b.score - a.score);
    const picked = [];
    for (const c of candidates) {
      if (picked.length === 0) {
        picked.push(c);
      } else if (picked.length < 2) {
        const first = picked[0];
        const overlaps = c.segIdx === first.segIdx && Math.min(c.end, first.end) - Math.max(c.start, first.start) >= 2;
        if (!overlaps) {
          picked.push(c);
          break;
        }
      }
    }
    return picked;
  }

  function canonicalWebUrlKey(rawUrl) {
    const u = String(rawUrl ?? "").trim();
    if (!u) return "";
    const rgPub = u.match(/researchgate\.net\/publication\/(\d+)/i);
    if (rgPub) return `rg_pub_${rgPub[1]}`;
    const bioRxiv = u.match(/(?:biorxiv|medrxiv)\.org\/content\/(10\.1101\/[0-9.]+)/i);
    if (bioRxiv) return `rxiv_${bioRxiv[1]}`;
    return u.toLowerCase().replace(/[?#].*$/, "").replace(/\/+$/, "");
  }

  function resolveCleanWebTitle(rawTitle, rawUrl) {
    let t = stripHtml(rawTitle || "").replace(/^\(\s*PDF\s*\)\s*/i, "").trim();
    const rgSlug = String(rawUrl ?? "").match(/researchgate\.net\/publication\/\d+_([A-Za-z0-9_-]{18,})/i);
    if (rgSlug && (!t || /\.\.\.$|…$/.test(t))) {
      const fromSlug = rgSlug[1].replace(/_/g, " ").replace(/\s+/g, " ").trim();
      if (fromSlug.split(" ").length >= 5) t = fromSlug;
    }
    return t || rawUrl || "Web / PDF Source";
  }

  function canonicalTitlePrefixKey(cleanTitle) {
    const words = String(cleanTitle ?? "")
      .toLowerCase()
      .replace(/\.\.\.$|…$/g, " ")
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP.has(w));
    return words.length >= 5 ? `title_${words.slice(0, 6).join("_")}` : "";
  }

  async function stage3QueryOnlineCorpus(sentences, webSearchConfig, signal, onStep, rawSubmittedText = "") {
    const plan = buildMosaicSearchPlan(sentences);
    const allWorks = [];
    const byDb = {};
    const discoveredPmcIds = new Set();
    const preprintDoisToHydrate = new Set();
    let webSearchNote = "";
    const countWork = (dbName) => { byDb[dbName] = (byDb[dbName] || 0) + 1; };

    onStep(24, `Stage 3: Searching scholarly & web corpus (${plan.pubmedProbes.length} sentence probes)...`);

    // 0. If pasted text contained publisher PII or DOI links, resolve metadata via CrossRef
    const piiMatches = Array.from(new Set((rawSubmittedText.match(/article\/pii\/(S[0-9X]{16,18})/gi) || []).map((m) => m.split("/").pop())));
    for (const pii of piiMatches.slice(0, 2)) {
      try {
        const cr = await fetchBounded(`https://api.crossref.org/works?filter=alternative-id:${encodeURIComponent(pii)}&rows=1`, signal, 5000);
        if (cr.ok) {
          const cd = await cr.json();
          const it = cd?.message?.items?.[0];
          if (it?.title?.[0]) {
            const title = it.title[0];
            const abs = stripHtml(it.abstract);
            const authors = (it.author || []).slice(0, 4).map((a) => a.family || "").filter(Boolean).join(", ");
            allWorks.push({
              db: "CrossRef (Linked PII)",
              title,
              authors,
              url: it.DOI ? `https://doi.org/${it.DOI}` : `https://www.sciencedirect.com/science/article/pii/${pii}`,
              text: `${title}. ${abs}`
            });
          }
        }
      } catch (_) {}
    }

    // Europe PMC with 4.8s circuit-breaker so EBI server slowdowns never stall the browser!
    let epmcTimeouts = 0;
    const epmcTasks = plan.epmcProbes.slice(0, 6).map((p) => async () => {
      if (epmcTimeouts >= 2) return;
      try {
        const r = await fetchBounded(
          `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(p.anchorQuery)}&resultType=core&pageSize=4&format=json`,
          signal,
          4800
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
            if (it.source === "PPR" && !abs && it.doi && /^10\.1101\//.test(it.doi)) {
              preprintDoisToHydrate.add(it.doi);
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
          9000
        );
        if (r.ok) {
          const d = await r.json();
          for (const it of d?.message?.items || []) {
            const title = stripHtml(it.title?.[0] || "");
            const abs = stripHtml(it.abstract);
            if (it.DOI && /^10\.1101\//.test(it.DOI) && !abs) {
              preprintDoisToHydrate.add(it.DOI);
            }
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
          8000
        );
        if (sr.ok) {
          const sd = await sr.json();
          (sd?.query?.search || []).slice(0, 2).forEach((h) => {
            if (h.title) wikiTitles.add(h.title);
          });
        }
      } catch (_) {}
    });

    const pmids = new Set();
    const pubmedQueuePromise = (async () => {
      for (const p of plan.pubmedProbes) {
        if (signal.aborted) return;
        try {
          await sleep(350);
          const r = await fetchBounded(
            `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&sort=relevance&term=${encodeURIComponent(p.anchorQuery)}&retmax=5&retmode=json`,
            signal,
            9000
          );
          let ids = [];
          if (r.ok) {
            const d = await r.json();
            ids = d?.esearchresult?.idlist || [];
            ids.forEach((id) => pmids.add(id));
          }
          if (ids.length === 0 && p.canonicalQuery) {
            await sleep(350);
            const rc = await fetchBounded(
              `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&sort=relevance&term=${encodeURIComponent(p.canonicalQuery)}&retmax=4&retmode=json`,
              signal,
              8000
            );
            if (rc.ok) {
              const dc = await rc.json();
              ids = dc?.esearchresult?.idlist || [];
              ids.forEach((id) => pmids.add(id));
            }
          }
          if (ids.length === 0 && p.phrase && p.phrase.split(/\s+/).length >= 5) {
            await sleep(350);
            const r2 = await fetchBounded(
              `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&sort=relevance&term=${encodeURIComponent('"' + p.phrase + '"')}&retmax=4&retmode=json`,
              signal,
              8000
            );
            if (r2.ok) {
              const d2 = await r2.json();
              (d2?.esearchresult?.idlist || []).forEach((id) => pmids.add(id));
            }
          }
        } catch (_) {}
      }
      // Also run fast NCBI PMC full-text phrase searches inside the same NCBI queue
      for (const p of plan.pmcPhraseProbes.slice(0, 5)) {
        if (signal.aborted || discoveredPmcIds.size >= 10) break;
        try {
          await sleep(350);
          const qTerm = p.phrase ? `"${p.phrase}"` : p.anchorQuery;
          const r = await fetchBounded(
            `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pmc&sort=relevance&term=${encodeURIComponent(qTerm)}&retmax=3&retmode=json`,
            signal,
            8000
          );
          if (r.ok) {
            const d = await r.json();
            (d?.esearchresult?.idlist || []).forEach((id) => discoveredPmcIds.add(String(id).replace(/^PMC/i, "")));
          }
        } catch (_) {}
      }
    })();

    // Stage 3b (Optional): Deep Web & PDF Search via Google (Serper.dev) or Tavily for non-PMC publisher body text & PDFs
    const verifiedPassages = [];
    const webSearchPromise = (async () => {
      if (!webSearchConfig?.enabled) return;
      if (!webSearchConfig.apiKey) {
        webSearchNote = "Step 3b Deep Web Search was checked without an API key — paste a free serper.dev or tavily.com key in Step 3b to search non-PMC PDFs (ScienceDirect/ResearchGate).";
        return;
      }
      const provider = webSearchConfig.provider || "serper";
      const apiKey = webSearchConfig.apiKey;

      const wsItems = sentences
        .filter((s) => s.wordCount >= 6 && !s.boilerplate)
        .slice(0, 36)
        .map((s) => {
          const windows = extractContiguousQuotedWindows(s.text);
          const cleanUnquoted = stripInlineCitations(s.text)
            .replace(/[^\w\s-]/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .split(" ")
            .slice(0, 12)
            .join(" ");
          return { s, windows, cleanUnquoted };
        });

      let authErr = "";

      if (provider === "tavily") {
        const tavilyTasks = wsItems.slice(0, 28).map((item) => async () => {
          if (authErr) return;
          const qStr = item.windows[0] ? `"${item.windows[0].phrase}"` : item.cleanUnquoted;
          if (!qStr) return;
          try {
            const tr = await fetchBoundedWithInit("https://api.tavily.com/search", signal, 12000, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                api_key: apiKey,
                query: qStr,
                search_depth: "advanced",
                include_raw_content: true,
                max_results: 5
              })
            });
            if (tr.status === 401 || tr.status === 403) {
              authErr = `Tavily API key rejected (HTTP ${tr.status}).`;
              return;
            }
            if (tr.ok) {
              const td = await tr.json();
              for (const r of td?.results || []) {
                const body = cleanWebPdfSnippet(`${r.content || ""}\n${(r.raw_content || "").slice(0, 18000)}`);
                if (body.length >= 25) {
                  allWorks.push({
                    db: "Tavily Web / PDF",
                    title: resolveCleanWebTitle(r.title, r.url),
                    authors: "",
                    url: r.url || "",
                    text: body
                  });
                }
              }
            }
          } catch (_) {}
        });
        await runPool(tavilyTasks, 4);
        if (authErr) webSearchNote = authErr;
        return;
      }

      // Serper.dev Google Search: Two-Pass Exact-Quote PDF/Web Discovery + Unquoted Semantic Fallback
      const querySerper = async (q, num = 5) => {
        if (authErr || !q) return [];
        const sr = await fetchBoundedWithInit("https://google.serper.dev/search", signal, 10000, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-API-KEY": apiKey
          },
          body: JSON.stringify({ q, num })
        });
        if (sr.status === 401 || sr.status === 403) {
          authErr = `Serper API key rejected (HTTP ${sr.status}).`;
          return [];
        }
        if (!sr.ok) return [];
        const sd = await sr.json();
        const organic = Array.isArray(sd?.organic) ? sd.organic : [];
        for (const it of organic) {
          const snippet = cleanWebPdfSnippet(it.snippet || "");
          if (snippet.length >= 25) {
            allWorks.push({
              db: "Google Web / PDF",
              title: resolveCleanWebTitle(it.title, it.link),
              authors: "",
              url: it.link || "",
              text: snippet
            });
          }
        }
        return organic;
      };

      const docSentHits = new Map(); // canonicalKey -> Set<sentenceIndex>
      const docMeta = new Map(); // canonicalKey -> { title, url, hits }
      const registerExactHits = (sIdx, organic) => {
        for (const it of organic) {
          const cleanTitle = resolveCleanWebTitle(it.title, it.link);
          const uKey = canonicalWebUrlKey(it.link);
          const tKey = canonicalTitlePrefixKey(cleanTitle);
          for (const key of [uKey, tKey]) {
            if (!key) continue;
            if (!docSentHits.has(key)) docSentHits.set(key, new Set());
            docSentHits.get(key).add(sIdx);
            const cur = docMeta.get(key);
            const sz = docSentHits.get(key).size;
            if (!cur || cleanTitle.length > cur.title.length || sz > cur.hits) {
              docMeta.set(key, { title: cleanTitle, url: it.link || "", hits: sz });
            }
          }
        }
      };

      const exactQuoteRecords = new Map(); // sentenceIndex -> { item, winObj, organic, wasAnchored }

      // Pass 1: Parallel exact-quoted 6-word window probes (falling back to 2nd window, then unquoted query for paraphrases)
      const pass1Tasks = wsItems.map((entry) => async () => {
        if (authErr) return;
        try {
          let matchedWin = null;
          let organic = [];

          if (entry.windows.length > 0) {
            organic = await querySerper(`"${entry.windows[0].phrase}"`, 5);
            if (organic.length > 0) {
              matchedWin = entry.windows[0];
            } else if (entry.windows.length > 1) {
              organic = await querySerper(`"${entry.windows[1].phrase}"`, 5);
              if (organic.length > 0) matchedWin = entry.windows[1];
            }
          }

          if (matchedWin && organic.length > 0) {
            exactQuoteRecords.set(entry.s.index, {
              entry,
              winObj: matchedWin,
              organic,
              wasAnchored: false
            });
            registerExactHits(entry.s.index, organic);
          } else if (entry.cleanUnquoted) {
            // Both exact quotes returned 0 hits -> run unquoted semantic query so 384-d MiniLM catches paraphrases
            await querySerper(entry.cleanUnquoted, 5);
          }
        } catch (_) {}
      });

      await runPool(pass1Tasks, 5);
      if (authErr) {
        webSearchNote = authErr;
        return;
      }

      // Identify dominant coherent document(s) matched by >= 2 distinct exact-quoted sentences
      const coherentKeys = new Set();
      let topCoherentKey = "";
      let topCoherentHits = 0;
      for (const [key, sSet] of docSentHits.entries()) {
        if (sSet.size >= 2) {
          coherentKeys.add(key);
          if (sSet.size > topCoherentHits) {
            topCoherentHits = sSet.size;
            topCoherentKey = key;
          }
        }
      }

      const itemHitsCoherentDoc = (organicList) =>
        organicList.some((it) => {
          const uKey = canonicalWebUrlKey(it.link);
          const tKey = canonicalTitlePrefixKey(resolveCleanWebTitle(it.title, it.link));
          return (uKey && coherentKeys.has(uKey)) || (tKey && coherentKeys.has(tKey));
        });

      // Pass 2: For sentences whose generic 6-word phrase ranked general sites above the coherent source PDF,
      // verify whether the coherent source PDF also contains that exact 6-word phrase using its distinctive title anchor.
      if (topCoherentKey && topCoherentHits >= 2) {
        const domMeta = docMeta.get(topCoherentKey);
        const topKeys = new Set([topCoherentKey]);
        const domUKey = canonicalWebUrlKey(domMeta?.url);
        const domTKey = canonicalTitlePrefixKey(domMeta?.title);
        if (domUKey) topKeys.add(domUKey);
        if (domTKey) topKeys.add(domTKey);

        const itemHitsTopDoc = (organicList) =>
          organicList.some((it) => {
            const uKey = canonicalWebUrlKey(it.link);
            const tKey = canonicalTitlePrefixKey(resolveCleanWebTitle(it.title, it.link));
            return (uKey && topKeys.has(uKey)) || (tKey && topKeys.has(tKey));
          });

        const docWordFreq = new Map();
        for (const s of sentences) {
          for (const t of s.toks || []) {
            if (!t.stop && t.norm.length >= 5) {
              docWordFreq.set(t.norm, (docWordFreq.get(t.norm) || 0) + 1);
            }
          }
        }
        const titleTokens = String(domMeta?.title || "")
          .replace(/[^A-Za-z0-9\s-]/g, " ")
          .split(/\s+/)
          .filter((w) => w.length >= 5 && !STOP.has(w.toLowerCase()) && !PARAPHRASE_VOLATILE.has(w.toLowerCase()));

        let anchorWord = "";
        let bestAnchorScore = -1;
        for (const w of titleTokens) {
          const low = w.toLowerCase();
          const df = docWordFreq.get(low) || 0;
          const sc = (df >= 2 ? 5.0 + Math.min(4, df * 0.4) : 0) + (/^[A-Z]/.test(w) ? 1.5 : 0) + Math.min(2.0, w.length * 0.18);
          if (sc > bestAnchorScore) {
            bestAnchorScore = sc;
            anchorWord = w;
          }
        }

        if (anchorWord) {
          const pass2Entries = wsItems
            .filter((entry) => {
              if (!entry.windows.length) return false;
              const rec = exactQuoteRecords.get(entry.s.index);
              return !rec || !itemHitsTopDoc(rec.organic);
            })
            .slice(0, 16);

          const pass2Tasks = pass2Entries.map((entry) => async () => {
            if (authErr) return;
            try {
              for (const winObj of entry.windows) {
                if (winObj.phrase.toLowerCase().includes(anchorWord.toLowerCase())) continue;
                const org2 = await querySerper(`"${winObj.phrase}" ${anchorWord}`, 5);
                if (org2.length > 0 && itemHitsTopDoc(org2)) {
                  exactQuoteRecords.set(entry.s.index, {
                    entry,
                    winObj,
                    organic: org2,
                    wasAnchored: true
                  });
                  registerExactHits(entry.s.index, org2);
                  break;
                }
              }
            } catch (_) {}
          });
          await runPool(pass2Tasks, 5);
        }
      }

      // Refresh coherent set after Pass 2
      for (const [key, sSet] of docSentHits.entries()) {
        if (sSet.size >= 2) coherentKeys.add(key);
      }

      // Synthesize verified candidate passages when publisher/ResearchGate <meta description> overrides item.snippet
      for (const rec of exactQuoteRecords.values()) {
        const { entry, winObj, organic, wasAnchored } = rec;
        const s = entry.s;

        let chosenItem = null;
        let bestHits = -1;
        for (const it of organic) {
          const cTitle = resolveCleanWebTitle(it.title, it.link);
          const uKey = canonicalWebUrlKey(it.link);
          const tKey = canonicalTitlePrefixKey(cTitle);
          const uHits = uKey ? (docSentHits.get(uKey)?.size || 0) : 0;
          const tHits = tKey ? (docSentHits.get(tKey)?.size || 0) : 0;
          const maxH = Math.max(uHits, tHits);
          const isCoherent = maxH >= 2;
          const isUniqueUnanchored = !wasAnchored && organic.length <= 2 && winObj.specificCount >= 2;

          if ((isCoherent || isUniqueUnanchored) && maxH > bestHits) {
            bestHits = maxH;
            chosenItem = { it, cTitle, tKey };
          }
        }

        if (!chosenItem) continue;
        const { it, cTitle, tKey } = chosenItem;
        const canonicalMeta = (tKey && docMeta.get(tKey)) || null;
        const finalTitle = canonicalMeta && canonicalMeta.title.length > cTitle.length ? canonicalMeta.title : cTitle;
        const finalUrl = it.link || canonicalMeta?.url || "";
        const cleanSnippet = cleanWebPdfSnippet(it.snippet || "");

        // Check if Google's snippet already includes the matched body sentence or was replaced by an abstract <meta description>
        const snippetLow = cleanSnippet.toLowerCase();
        const contentTokens = (s.toks || []).filter((t) => !t.stop && t.norm.length >= 4);
        let tokHits = 0;
        for (const t of contentTokens) {
          if (snippetLow.includes(t.norm.slice(0, Math.min(t.norm.length, 6)))) tokHits++;
        }
        const snippetCoversSentence = contentTokens.length > 0 && tokHits / contentTokens.length >= 0.65;

        verifiedPassages.push({
          db: "Google Web / PDF",
          cat: "online",
          title: finalTitle,
          authors: "",
          url: finalUrl,
          text: stripInlineCitations(s.text),
          displayText: snippetCoversSentence
            ? cleanSnippet
            : cleanSnippet
            ? `[Verified exact full-text phrase "${winObj.phrase}" in indexed PDF/page] ${cleanSnippet}`
            : `[Verified exact full-text phrase "${winObj.phrase}" in indexed PDF/page]`
        });
      }

      if (authErr) webSearchNote = authErr;
    })();

    await Promise.all([
      runPool(epmcTasks, 3),
      runPool(crossrefTasks, 1),
      runPool(wikiTasks, 2),
      pubmedQueuePromise,
      webSearchPromise
    ]);
    if (signal.aborted) throw new Error("Scan cancelled.");

    onStep(58, "Stage 3: Fetching PubMed, bioRxiv, Wikipedia & PMC Full-Text XML...");

    if (preprintDoisToHydrate.size > 0) {
      const preTasks = Array.from(preprintDoisToHydrate).slice(0, 4).map((doi) => async () => {
        for (const srv of ["biorxiv", "medrxiv"]) {
          try {
            const br = await fetchBounded(`https://api.biorxiv.org/details/${srv}/${encodeURIComponent(doi)}`, signal, 7000);
            if (br.ok) {
              const bd = await br.json();
              const item = bd?.collection?.[bd.collection.length - 1];
              if (item?.abstract) {
                allWorks.push({
                  db: "bioRxiv / medRxiv",
                  title: stripHtml(item.title || doi),
                  authors: item.authors || "",
                  url: `https://doi.org/${doi}`,
                  text: `${stripHtml(item.title || "")}. ${stripHtml(item.abstract)}`
                });
                break;
              }
            }
          } catch (_) {}
        }
      });
      await runPool(preTasks, 2);
    }

    if (wikiTitles.size > 0) {
      const titlesArr = Array.from(wikiTitles).slice(0, 8);
      try {
        const er = await fetchBounded(
          `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&titles=${encodeURIComponent(titlesArr.join("|"))}&format=json&origin=*`,
          signal,
          8000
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
        await sleep(350);
        const ef = await fetchBounded(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${Array.from(pmids).slice(0, 28).join(",")}&retmode=xml`,
          signal,
          10000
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

    // Single fast batched NCBI PMC Full-Text XML fetch (~1.2s total instead of 10 individual slow EBI requests!)
    if (discoveredPmcIds.size > 0) {
      try {
        await sleep(350);
        const ef = await fetchBounded(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=${Array.from(discoveredPmcIds).slice(0, 8).join(",")}&retmode=xml`,
          signal,
          12000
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
              .slice(0, 220);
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

    const mergedWorks = [];
    const byUrlMap = new Map();
    for (const w of allWorks) {
      if ((w.db === "Google Web / PDF" || w.db === "Tavily Web / PDF") && w.url) {
        const uk = `${w.db}::${w.url.toLowerCase()}`;
        if (byUrlMap.has(uk)) {
          byUrlMap.get(uk).text += `\n${w.text}`;
          continue;
        }
        const clone = { ...w };
        byUrlMap.set(uk, clone);
        mergedWorks.push(clone);
      } else {
        mergedWorks.push(w);
      }
    }

    const deduped = [];
    const seen = new Set();
    for (const w of mergedWorks) {
      const k = `${w.db}::${(w.url || w.title).toLowerCase()}`;
      if (seen.has(k)) continue;
      seen.add(k);
      countWork(w.db);
      deduped.push(w);
    }
    for (const vp of verifiedPassages) {
      const k = `${vp.db}::${(vp.url || vp.title).toLowerCase()}`;
      if (!seen.has(k)) {
        seen.add(k);
        countWork(vp.db);
      }
    }
    return { works: deduped, verifiedPassages, byDb, webSearchNote };
  }

  // ==================== STAGE 4 & STAGE 5: CANDIDATE COMPARISON + STRING & EMBEDDING SCORING ====================
  function prepareCandidate(rawCand, useLemmatize) {
    const normData = rawCand.normData || stage2NormalizeSentence(rawCand.text, useLemmatize);
    const toks = normData.toks;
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
      normalizedSurface: normData.normalizedSurface,
      cleanForEmbedding: normData.cleanForEmbedding,
      bg,
      trigrams,
      concepts,
      conceptSet: new Set(concepts),
      conceptFreq,
      specificConcepts,
      prefixSet,
      char4: buildChar4GramVector(toks),
      voice: extractVoiceSignature(normData.cleanForEmbedding, toks)
    };
  }

  function buildInvertedCandidateIndex(rawPool, useLemmatize) {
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
      const c = prepareCandidate(expandedPool[idx], useLemmatize);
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

  function tokensMatchTier(qtTok, stTok) {
    if (qtTok.norm === stTok.norm) return 2;
    if (qtTok.lemma === stTok.lemma && qtTok.lemma.length >= 3) return 2;
    if (qtTok.stem === stTok.stem && qtTok.stem.length >= 3) return 2;
    if (!qtTok.stop && !stTok.stop && fuzzyTokenDice(qtTok.norm, stTok.norm) >= 0.85) return 2;
    if (!qtTok.stop && !stTok.stop && qtTok.concept === stTok.concept) return 1;
    return 0;
  }

  function alignDirectAndSpan(qText, qNormSurface, qt, cand, minWords = 6, charOffsetBase = 0) {
    const st = cand.toks;
    if (qt.length < minWords || st.length < minWords) return null;

    const strSim = computeDirectStringSimilarity(qNormSurface, cand.normalizedSurface);
    if (strSim >= 0.88) {
      const termSet = new Set(qt.filter((t) => !t.stop && t.norm.length >= 3).map((t) => t.norm));
      return {
        matchType: "exact",
        plagiarismType: "Direct Copy",
        matchedWords: qt.length,
        similarity: Math.min(1.0, strSim),
        stringSimilarity: +strSim.toFixed(2),
        embeddingSimilarity: +Math.min(1.0, strSim).toFixed(2),
        spans: [{ char_start: charOffsetBase, char_end: charOffsetBase + qText.length }],
        terms: Array.from(termSet)
      };
    }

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

    if (
      (coverage >= 0.85 && exactRatio >= 0.76) ||
      ((cand.db === "Google Web / PDF" || cand.db === "Tavily Web / PDF") &&
        ((totEx >= 8 && exactRatio >= 0.84) || (totEx >= 6 && exactRatio >= 0.88 && totEx / Math.max(st.length, 1) >= 0.6)))
    ) {
      tot = qt.length;
      coverage = 1.0;
      spans = [{ char_start: charOffsetBase, char_end: charOffsetBase + qText.length }];
    }

    const termSet = new Set();
    for (let k = 0; k < qt.length; k++) {
      if (cov[k] && !qt[k].stop && qt[k].norm.length >= 3) termSet.add(qt[k].norm);
    }

    const isExactTier = (exactRatio >= 0.74 && totEx >= minWords) || strSim >= 0.78;
    const effStringSim = Math.max(strSim, +(exactRatio * coverage).toFixed(2));

    return {
      matchType: isExactTier ? "exact" : "paraphrased",
      plagiarismType: isExactTier ? (coverage < 0.75 ? "Mosaic Copy" : "Direct Copy") : "Paraphrased Copy",
      matchedWords: tot,
      similarity: Math.min(1.0, Math.max(coverage, strSim)),
      stringSimilarity: +effStringSim.toFixed(2),
      embeddingSimilarity: +Math.min(1.0, coverage * 0.95).toFixed(2),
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

  function scoreCandidateFeatures(qText, qNormSurface, qt, qProf, cand, coherentSourceKeys, charOffsetBase = 0) {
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
        if (norms.some((n) => candStems.has(stemForConcept(n)))) exactStemHits++;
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

    if (sharedConcepts < 1.8) return null;

    const srcKey = `${cand.db}::${cand.title}`;
    const hasCoherence = Boolean(coherentSourceKeys && coherentSourceKeys.has(srcKey));
    const recallIdf = matchedIdf / qProf.totalIdf;
    const conceptCosine = cosineMapVectors(qProf.tfidfVec, cand.tfidfVec);
    const char4Cosine = cosineMapVectors(qProf.char4, cand.char4);
    const strSim = computeDirectStringSimilarity(qNormSurface, cand.normalizedSurface);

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

    const hybridScore = cand.isWindow
      ? 0.56 * recallIdf + 0.28 * Math.min(1, conceptCosine * 1.22) + 0.16 * Math.min(1, char4Cosine * 1.18) + voiceFlipBonus + (hasCoherence ? 0.035 : 0)
      : 0.45 * recallIdf + 0.35 * conceptCosine + 0.20 * char4Cosine + voiceFlipBonus + (hasCoherence ? 0.035 : 0);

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

    return {
      cand,
      sharedConcepts,
      sharedSpecific,
      exactStemHits,
      recallIdf,
      conceptCosine,
      hybridScore,
      strSim,
      hasCoherence,
      spans: [{ char_start: spanStart, char_end: spanEnd }],
      terms: Array.from(new Set(matchedNorms))
    };
  }

  /**
   * Stage 4 & Stage 5: Compare each submitted sentence with retrieved candidates using
   * Exact/String Similarity (for direct copying) and 384-d MiniLM Neural Embeddings (for paraphrased copying).
   */
  async function stage4And5CompareAndScore(parsedSentences, rawCandidatePool, options, signal, setStep) {
    const { minW = 6, surname = "", useLemmatize = true, useNeural = true, llmEnabled = false } = options;
    const indexData = buildInvertedCandidateIndex(rawCandidatePool, useLemmatize);
    const { pool, bigramInverted, conceptInverted, idfMap, baseDocs } = indexData;
    const conceptHitsScratch = new Uint16Array(pool.length);

    const directMatches = {};
    const shortlistedBySent = new Map();
    const coherentSourceKeys = new Set();
    let totalCandidateComparisons = 0;

    // Stage 4 + Stage 5a: Retrieve top candidates per sentence & run Exact/String Similarity first
    for (let sPos = 0; sPos < parsedSentences.length; sPos++) {
      if (sPos > 0 && sPos % 50 === 0) {
        if (signal?.aborted) throw new Error("Scan cancelled.");
        await yieldToUI();
      }
      const s = parsedSentences[sPos];
      if (s.wordCount < minW) continue;

      const qt = s.toks;
      const bigramCandSet = new Set();
      for (let i = 0; i < qt.length - 1; i++) {
        if (qt[i].stop && qt[i + 1].stop) continue;
        const l1 = bigramInverted.get(`${qt[i].stem}|${qt[i + 1].stem}`);
        if (l1) for (let k = 0; k < l1.length; k++) bigramCandSet.add(l1[k]);
        const l2 = bigramInverted.get(`${qt[i].concept}|${qt[i + 1].concept}`);
        if (l2) for (let k = 0; k < l2.length; k++) bigramCandSet.add(l2[k]);
      }

      let bestDirect = null;
      let bestDirectRank = 0;
      for (const cIdx of bigramCandSet) {
        const cand = pool[cIdx];
        if (cand.isWindow) continue;
        totalCandidateComparisons++;
        const al = alignDirectAndSpan(s.text, s.normalizedSurface, qt, cand, minW, 0);
        if (al) {
          const rank = al.similarity + (al.matchType === "exact" ? 0.16 : 0.04);
          if (rank > bestDirectRank) {
            bestDirectRank = rank;
            const isSelf = cand.cat === "My Published Papers" || (surname.length >= 3 && cand.authors.toLowerCase().includes(surname));
            bestDirect = {
              ...al,
              matchType: isSelf ? "self" : al.matchType,
              plagiarismType: isSelf ? "Self-Overlap" : al.plagiarismType,
              matchedWords: al.similarity >= 0.99 ? qt.length : Math.min(qt.length, al.matchedWords),
              db: cand.db,
              title: cand.title,
              authors: cand.authors,
              url: cand.url,
              matchedText: cand.displayText || cand.text,
              candCleanEmbed: cand.cleanForEmbedding
            };
            if (al.similarity >= 0.99 && al.matchType === "exact") break;
          }
        }
      }

      // Check compound sub-clauses for partial/mosaic direct copying
      if (s.clauses && s.clauses.length >= 2 && (!bestDirect || bestDirect.similarity < 0.70)) {
        const clauseHits = [];
        for (const cl of s.clauses) {
          const clToks = cl.normData.toks;
          if (clToks.length < minW) continue;
          const clBigram = new Set();
          for (let i = 0; i < clToks.length - 1; i++) {
            if (clToks[i].stop && clToks[i + 1].stop) continue;
            const l1 = bigramInverted.get(`${clToks[i].stem}|${clToks[i + 1].stem}`);
            if (l1) for (let k = 0; k < l1.length; k++) clBigram.add(l1[k]);
            const l2 = bigramInverted.get(`${clToks[i].concept}|${clToks[i + 1].concept}`);
            if (l2) for (let k = 0; k < l2.length; k++) clBigram.add(l2[k]);
          }
          let bestCl = null;
          let bestClRank = 0;
          for (const cIdx of clBigram) {
            const cand = pool[cIdx];
            if (cand.isWindow) continue;
            const al = alignDirectAndSpan(cl.text, cl.normData.normalizedSurface, clToks, cand, minW, cl.charStart);
            if (al && al.similarity > bestClRank) {
              bestClRank = al.similarity;
              const isSelf = cand.cat === "My Published Papers" || (surname.length >= 3 && cand.authors.toLowerCase().includes(surname));
              bestCl = {
                ...al,
                matchType: isSelf ? "self" : al.matchType,
                plagiarismType: isSelf ? "Self-Overlap" : "Mosaic Copy",
                matchedWords: Math.min(clToks.length, al.matchedWords),
                db: cand.db,
                title: cand.title,
                authors: cand.authors,
                url: cand.url,
                matchedText: cand.displayText || cand.text,
                clauseText: cl.text
              };
            }
          }
          if (bestCl) clauseHits.push(bestCl);
        }

        const distinctSources = new Set(clauseHits.map((c) => `${c.db}::${c.title}`)).size;
        const sumW = clauseHits.reduce((a, c) => a + c.matchedWords, 0);
        if (clauseHits.length > 0 && (!bestDirect || distinctSources >= 2 || sumW > bestDirect.matchedWords)) {
          const primary = [...clauseHits].sort((a, b) => b.matchedWords - a.matchedWords)[0];
          bestDirect = {
            ...primary,
            plagiarismType: "Mosaic Copy",
            matchedWords: Math.min(s.wordCount, sumW),
            similarity: Math.min(0.98, clauseHits.reduce((a, c) => a + c.similarity, 0) / clauseHits.length),
            spans: clauseHits.flatMap((c) => c.spans),
            clauseMatches: clauseHits
          };
        }
      }

      if (bestDirect) {
        directMatches[s.index] = bestDirect;
        if (bestDirect.similarity >= 0.55) {
          coherentSourceKeys.add(`${bestDirect.db}::${bestDirect.title}`);
        }
      }

      // Shortlist top-5 candidate passages per sentence for Stage 5b Dense Embedding comparison
      if (!bestDirect || bestDirect.matchType !== "exact" || bestDirect.similarity < 0.88) {
        const qProf = buildQuerySemanticProfile(s.text, qt, idfMap, baseDocs);
        if (!qProf.boilerplate && qProf.uniqueConcepts.length >= 3) {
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
          const scored = [];
          for (let k = 0; k < touched.length; k++) {
            const cIdx = touched[k];
            const hits = conceptHitsScratch[cIdx];
            conceptHitsScratch[cIdx] = 0;
            if (hits < 2) continue;
            totalCandidateComparisons++;
            const feat = scoreCandidateFeatures(s.text, s.normalizedSurface, qt, qProf, pool[cIdx], coherentSourceKeys, 0);
            if (feat) scored.push(feat);
          }
          scored.sort((a, b) => b.hybridScore - a.hybridScore);
          if (scored.length > 0) {
            shortlistedBySent.set(s.index, { sent: s, qProf, topFeats: scored.slice(0, 5) });
          }
        }
      }
    }

    // Stage 5b: Compute 384-d MiniLM Neural Embeddings on shortlisted sentences & candidates
    let extractor = null;
    let neuralUsed = false;
    let embedMap = null;

    if (useNeural && shortlistedBySent.size > 0 && shortlistedBySent.size <= 120) {
      extractor = await getNeuralEmbeddingExtractor(setStep);
      if (extractor) {
        const textsToEmbed = [];
        for (const { sent, topFeats } of shortlistedBySent.values()) {
          textsToEmbed.push(sent.cleanForEmbedding);
          topFeats.forEach((f) => textsToEmbed.push(f.cand.cleanForEmbedding));
        }
        if (setStep) setStep(83, `Stage 5: Computing 384-d MiniLM neural embeddings for ${shortlistedBySent.size} sentences & top candidates...`);
        try {
          embedMap = await computeBatchNeuralEmbeddings(textsToEmbed, extractor, signal, (done, tot) => {
            if (setStep) setStep(83 + Math.round((done / Math.max(tot, 1)) * 8), `Stage 5: Neural embedding inference (${done}/${tot} passages)...`);
          });
          neuralUsed = true;
        } catch (err) {
          if (err.message === "Scan cancelled.") throw err;
          embedMap = null;
        }
      }
    }

    const matches = { ...directMatches };
    const llmCandidates = [];

    for (const [sIdx, { sent, qProf, topFeats }] of shortlistedBySent.entries()) {
      const existing = matches[sIdx];
      if (existing && existing.matchType === "exact" && existing.similarity >= 0.88) continue;

      const qVec = embedMap ? embedMap.get(sent.cleanForEmbedding) : null;
      let bestPara = null;
      let bestParaScore = existing ? existing.similarity : 0;
      let bestBorderline = null;

      for (const feat of topFeats) {
        const { cand } = feat;
        const hasCoherence = coherentSourceKeys.has(`${cand.db}::${cand.title}`) || feat.hasCoherence;
        let embCosine = 0;
        let combinedSem = 0;
        let passesParaGate = false;

        if (qVec && embedMap?.get(cand.cleanForEmbedding)) {
          embCosine = Math.max(0, dotFloat32(qVec, embedMap.get(cand.cleanForEmbedding)));
          // Blend 75% 384-d MiniLM Neural Cosine + 25% IDF Concept Specificity to prevent generic same-topic false positives
          combinedSem = 0.75 * embCosine + 0.25 * Math.min(1, feat.hybridScore * 1.15);

          const neuralGate = cand.isWindow ? 0.72 : hasCoherence ? 0.73 : 0.75;
          passesParaGate =
            (embCosine >= 0.81 && feat.sharedConcepts >= 2) ||
            (embCosine >= neuralGate && feat.sharedSpecific >= 2 && feat.sharedConcepts >= 3) ||
            (feat.hybridScore >= 0.56 && embCosine >= 0.70 && feat.sharedSpecific >= 2 && feat.exactStemHits >= 2);
        } else {
          // Fallback Hybrid Dense Concept/Subword Vector gate
          embCosine = Math.min(0.98, Math.max(feat.conceptCosine, feat.recallIdf));
          combinedSem = feat.hybridScore;
          const minReqConcepts = qProf.uniqueConcepts.length <= 6 ? 3 : 4;
          const minHybrid = hasCoherence ? 0.49 : qProf.uniqueConcepts.length <= 6 ? 0.53 : 0.51;
          passesParaGate =
            feat.sharedConcepts >= minReqConcepts &&
            feat.sharedSpecific >= 2 &&
            feat.exactStemHits >= 2 &&
            feat.hybridScore >= minHybrid &&
            feat.recallIdf >= (hasCoherence ? 0.45 : 0.47);
        }

        const isSelf = cand.cat === "My Published Papers" || (surname.length >= 3 && cand.authors.toLowerCase().includes(surname));
        const estWords = Math.min(
          sent.wordCount,
          Math.max(5, Math.round(sent.wordCount * Math.min(1.0, Math.max(feat.recallIdf, combinedSem) * 1.06)))
        );

        const candidateMatchObj = {
          matchType: isSelf ? "self" : "paraphrased",
          plagiarismType: isSelf ? "Self-Overlap" : "Paraphrased Copy",
          matchedWords: estWords,
          similarity: +Math.min(0.97, Math.max(combinedSem, embCosine * 0.96)).toFixed(2),
          stringSimilarity: +feat.strSim.toFixed(2),
          embeddingSimilarity: +Math.min(0.99, embCosine).toFixed(2),
          spans: feat.spans,
          terms: feat.terms,
          db: cand.db,
          title: cand.title,
          authors: cand.authors,
          url: cand.url,
          matchedText: cand.displayText || cand.text
        };

        if (passesParaGate && candidateMatchObj.similarity > bestParaScore) {
          bestParaScore = candidateMatchObj.similarity;
          bestPara = candidateMatchObj;
        } else if (llmEnabled && !bestBorderline && embCosine >= 0.64 && feat.sharedSpecific >= 1) {
          bestBorderline = candidateMatchObj;
        }
      }

      if (bestPara) {
        matches[sIdx] = bestPara;
        coherentSourceKeys.add(`${bestPara.db}::${bestPara.title}`);
        if (llmEnabled && bestPara.stringSimilarity < 0.85) {
          llmCandidates.push({ sIdx, sent, match: bestPara, wasBorderline: false });
        }
      } else if (llmEnabled && !matches[sIdx] && bestBorderline) {
        llmCandidates.push({ sIdx, sent, match: bestBorderline, wasBorderline: true });
      }
    }

    return {
      matches,
      llmCandidates,
      totalIndexedCandidates: rawCandidatePool.length,
      totalCandidateComparisons,
      neuralUsed
    };
  }

  // ==================== STAGE 6: OPTIONAL LLM FINAL SEMANTIC JUDGMENT ====================
  const DEFAULT_LLM_MODELS = {
    gemini: "gemini-2.5-flash",
    openai: "gpt-4o-mini",
    groq: "llama-3.3-70b-versatile",
    openrouter: "openai/gpt-4o-mini"
  };

  // HTTP helper supporting optional POST init options (used by Stage 6 Optional LLM Judge)
  async function fetchBoundedWithInit(url, userSignal, timeoutMs = 12000, init = undefined) {
    const ctrl = new AbortController();
    const onUserAbort = () => ctrl.abort();
    if (userSignal) {
      if (userSignal.aborted) ctrl.abort();
      else userSignal.addEventListener("abort", onUserAbort, { once: true });
    }
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, { ...(init || {}), signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
      if (userSignal) userSignal.removeEventListener("abort", onUserAbort);
    }
  }

  // ==================== STAGE 7 & STAGE 8: STRUCTURED SENTENCE RECORDS & OVERALL PLAGIARISM % ====================
  function stage7And8FinalizeReport(parsed, matches, meta) {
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

    // Stage 7: Explicit structured sentence-level match objects
    const sentenceResults = parsed.sentences
      .filter((s) => matches[s.index])
      .map((s) => {
        const m = matches[s.index];
        return {
          sentence_number: s.index + 1,
          matching_sentence: s.text,
          normalized_sentence: s.normalizedProcessed,
          source_sentence: m.matchedText,
          source_document: m.title,
          source_database: m.db,
          source_url: m.url || null,
          similarity_score: +(m.similarity * 100).toFixed(1),
          string_similarity: +((m.stringSimilarity ?? m.similarity) * 100).toFixed(1),
          embedding_similarity: +((m.embeddingSimilarity ?? m.similarity) * 100).toFixed(1),
          plagiarism_type: m.plagiarismType || (m.matchType === "exact" ? "Direct Copy" : m.matchType === "self" ? "Self-Overlap" : "Paraphrased Copy"),
          llm_judgment: m.llmJudgment || null
        };
      });

    // Stage 8: Combine sentence results into overall plagiarism percentage
    const overallPct = +(Math.min(1, (exW + paW + seW) / denom) * 100).toFixed(1);
    const extPct = +(Math.min(1, (exW + paW) / denom) * 100).toFixed(1);
    const exactPct = +(Math.min(1, exW / denom) * 100).toFixed(1);
    const paraPct = +(Math.min(1, paW / denom) * 100).toFixed(1);
    const selfPct = +(Math.min(1, seW / denom) * 100).toFixed(1);

    return {
      id: Date.now().toString(36),
      title: meta.title,
      createdAt: new Date().toISOString(),
      parsed,
      matches,
      sentenceResults,
      sources,
      flaggedCount: sentenceResults.length,
      onlineWorksCount: meta.onlineWorksCount,
      dbSummary: meta.dbSummary,
      totalCandidates: meta.totalIndexedCandidates,
      totalComparisons: meta.totalCandidateComparisons,
      neuralUsed: meta.neuralUsed,
      llmSummary: meta.llmSummary,
      elapsed: meta.elapsed,
      overallPct,
      extPct,
      exactPct,
      paraPct,
      selfPct
    };
  }

  // ==================== THEME & UI STATE MANAGEMENT ====================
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

  // Optional Step 6 LLM Drawer toggle & session persistence
  const chkLlm = $("chk-llm-judge");
  const llmDrawer = $("llm-drawer");
  try {
    const savedLlm = JSON.parse(sessionStorage.getItem(LLM_SESSION_KEY) || "null");
    if (savedLlm) {
      if (savedLlm.provider) $("llm-provider").value = savedLlm.provider;
      if (savedLlm.apiKey) $("llm-api-key").value = savedLlm.apiKey;
      if (savedLlm.model) $("llm-model").value = savedLlm.model;
    }
  } catch (_) {}

  function syncLlmDrawer() {
    if (!chkLlm || !llmDrawer) return;
    llmDrawer.classList.toggle("open", chkLlm.checked);
  }
  chkLlm?.addEventListener("change", syncLlmDrawer);
  ["llm-provider", "llm-api-key", "llm-model"].forEach((id) => {
    $(id)?.addEventListener("input", () => {
      try {
        sessionStorage.setItem(
          LLM_SESSION_KEY,
          JSON.stringify({
            provider: $("llm-provider").value,
            apiKey: $("llm-api-key").value.trim(),
            model: $("llm-model").value.trim()
          })
        );
      } catch (_) {}
    });
  });

  // Step 3b Deep Web & PDF Search Drawer toggle & persistence
  const WEB_SEARCH_KEY = "veriscient_websearch_v1";
  const chkWebSearch = $("chk-web-search");
  const webSearchDrawer = $("web-search-drawer");
  try {
    const savedWs = JSON.parse(localStorage.getItem(WEB_SEARCH_KEY) || "null");
    if (savedWs) {
      if (savedWs.provider && $("web-search-provider")) $("web-search-provider").value = savedWs.provider;
      if (savedWs.apiKey && $("web-search-key")) $("web-search-key").value = savedWs.apiKey;
      if (savedWs.enabled && chkWebSearch) chkWebSearch.checked = true;
    }
  } catch (_) {}

  function syncWebSearchDrawer() {
    if (!chkWebSearch || !webSearchDrawer) return;
    webSearchDrawer.classList.toggle("open", chkWebSearch.checked);
  }
  syncWebSearchDrawer();
  const persistWebSearchSettings = () => {
    try {
      localStorage.setItem(
        WEB_SEARCH_KEY,
        JSON.stringify({
          enabled: Boolean(chkWebSearch?.checked),
          provider: $("web-search-provider")?.value || "serper",
          apiKey: $("web-search-key")?.value.trim() || ""
        })
      );
    } catch (_) {}
  };
  chkWebSearch?.addEventListener("change", () => {
    syncWebSearchDrawer();
    persistWebSearchSettings();
  });
  ["web-search-provider", "web-search-key"].forEach((id) => {
    $(id)?.addEventListener("input", persistWebSearchSettings);
    $(id)?.addEventListener("change", persistWebSearchSettings);
  });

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
            lemmatized: h.parsed.lemmatized,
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

  // Realistic Demo testing ALL pipeline capabilities inside a single paragraph:
  // Original sentences + Direct Copy (PMID: 40991099) + Neural-Embedding Paraphrase (Wikipedia CRISPR) + Neural-Embedding Paraphrase (PMID: 40991099)!
  const DEMO_TEXT = `Our translational microbiome laboratory is designing next-generation synbiotic formulations to restore intestinal epithelial integrity following acute enteric dysbiosis. Bacterial strains were isolated from dairy products and screened for probiotic characterization, with four strains, viz., Weissella confusa (ProY 5.1), Enterococcus lactis (ProY 5.3), Leuconostoc lactis (RM 2.1), and Bacillus subtilis (ProY 11.3), selected based on in vitro approaches. To engineer precision bacteriocin pathways in these gut commensals without introducing foreign antibiotic markers, we also evaluated programmable endonuclease platforms. Introducing the Cas9 enzyme bound to an artificial guide RNA (gRNA) inside a cell permits targeted cleavage of the cellular genome at a chosen locus, enabling removal of existing genes or insertion of new genes in living systems. Animal trials in Swiss albino mice with castor-oil triggered diarrhea revealed favorable outcomes relative to loperamide and bismuth subsalicylate standards, while PBS with MRS medium served as an untreated comparator. Moving forward, our upcoming doctoral work will integrate microfluidic gut-on-a-chip biosensors to quantify real-time short-chain fatty acid flux across primary human colonocytes.`;

  $("btn-demo-published").addEventListener("click", () => {
    fullImportedText = null;
    fullImportedWordCount = 0;
    $("doc-title").value = "8-Stage Pipeline Demo: Direct Copy + Neural-Embedded Paraphrases";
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
          `\n\n[... Editor preview capped at ${PREVIEW_CHAR_LIMIT.toLocaleString()} characters for smooth browser scrolling. All ${totalWords.toLocaleString()} words from "${file.name}" are loaded in memory and will be analyzed sentence-by-sentence when you run the 8-Stage Pipeline ...]`;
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

  // Patch Stage 6 helper reference to use fetchBoundedWithInit
  async function runStage6LlmWithInit(matches, llmCandidates, llmConfig, signal, setStep) {
    if (!llmConfig.enabled) {
      return { status: "skipped", detail: "Optional (off)", adjudicated: 0, dismissed: 0 };
    }
    if (!llmConfig.apiKey) {
      return { status: "skipped", detail: "No API key provided — kept Stage 5 scores", adjudicated: 0, dismissed: 0 };
    }
    if (!llmCandidates.length) {
      return { status: "active", detail: "0 borderline/paraphrased pairs needed LLM review", adjudicated: 0, dismissed: 0 };
    }

    const batch = llmCandidates.slice(0, 14);
    const provider = llmConfig.provider || "gemini";
    const model = llmConfig.model || DEFAULT_LLM_MODELS[provider] || "gpt-4o-mini";

    if (setStep) {
      setStep(93, `Stage 6: Asking ${provider.toUpperCase()} (${model}) for final semantic judgment on ${batch.length} pair(s)...`);
    }

    const payloadItems = batch.map((item, i) => ({
      id: i,
      submitted_sentence: item.sent.text,
      candidate_source_sentence: item.match.matchedText.slice(0, 480),
      string_similarity: item.match.stringSimilarity,
      embedding_similarity: item.match.embeddingSimilarity
    }));

    const systemPrompt = `You are an academic plagiarism adjudication engine making the final semantic judgment on candidate sentence pairs.
For each item, decide whether submitted_sentence plagiarizes candidate_source_sentence (Direct Copy, Paraphrased Copy, or Mosaic Copy) OR is Original (merely sharing general domain topic without copying the specific claim/structure).
Respond ONLY with valid JSON:
{"judgments":[{"id":0,"is_plagiarized":true,"plagiarism_type":"Paraphrased Copy","adjusted_similarity":0.86,"rationale":"Concise 1-sentence reason"}]}`;

    try {
      let rawJsonText = "";
      if (provider === "gemini") {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(llmConfig.apiKey)}`;
        const res = await fetchBoundedWithInit(endpoint, signal, 22000, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: JSON.stringify(payloadItems) }] }],
            generationConfig: { temperature: 0.0, responseMimeType: "application/json" }
          })
        });
        if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
        const data = await res.json();
        rawJsonText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      } else {
        const baseUrl =
          provider === "groq"
            ? "https://api.groq.com/openai/v1/chat/completions"
            : provider === "openrouter"
            ? "https://openrouter.ai/api/v1/chat/completions"
            : "https://api.openai.com/v1/chat/completions";
        const res = await fetchBoundedWithInit(baseUrl, signal, 22000, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${llmConfig.apiKey}`
          },
          body: JSON.stringify({
            model,
            temperature: 0.0,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: JSON.stringify(payloadItems) }
            ]
          })
        });
        if (!res.ok) throw new Error(`${provider} HTTP ${res.status}`);
        const data = await res.json();
        rawJsonText = data?.choices?.[0]?.message?.content || "";
      }

      const cleanJson = rawJsonText.replace(/^```json\s*/i, "").replace(/```\s*$/, "").trim();
      const parsed = JSON.parse(cleanJson);
      const list = Array.isArray(parsed?.judgments) ? parsed.judgments : Array.isArray(parsed) ? parsed : [];

      let adjudicated = 0;
      let dismissed = 0;
      for (const j of list) {
        const item = batch[j.id];
        if (!item) continue;
        adjudicated++;
        if (j.is_plagiarized === false || /^original/i.test(String(j.plagiarism_type || ""))) {
          if (matches[item.sIdx] && !item.wasBorderline) {
            delete matches[item.sIdx];
            dismissed++;
          }
        } else {
          const pType = /direct/i.test(j.plagiarism_type)
            ? "Direct Copy"
            : /mosaic/i.test(j.plagiarism_type)
            ? "Mosaic Copy"
            : "Paraphrased Copy";
          const mObj = matches[item.sIdx] || item.match;
          if (mObj.matchType !== "self") {
            mObj.matchType = pType === "Direct Copy" ? "exact" : "paraphrased";
            mObj.plagiarismType = pType;
          }
          if (typeof j.adjusted_similarity === "number" && j.adjusted_similarity > 0.3 && j.adjusted_similarity <= 1) {
            mObj.similarity = +j.adjusted_similarity.toFixed(2);
          }
          mObj.llmJudgment = {
            verdict: pType,
            rationale: String(j.rationale || "Confirmed semantic overlap by LLM.").slice(0, 240),
            provider,
            model
          };
          matches[item.sIdx] = mObj;
        }
      }

      return {
        status: "active",
        detail: `${provider.toUpperCase()} (${model}): ${adjudicated} judged${dismissed ? `, ${dismissed} filtered` : ""}`,
        adjudicated,
        dismissed
      };
    } catch (err) {
      if (err.message === "Scan cancelled.") throw err;
      return {
        status: "warn",
        detail: `LLM error (${err.message}) — kept Stage 5 results`,
        adjudicated: 0,
        dismissed: 0
      };
    }
  }

  // ==================== EXECUTE FULL 8-STAGE PIPELINE ====================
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

    const useLemmatize = $("chk-lemmatize") ? $("chk-lemmatize").checked : true;
    const useOnline = $("chk-online").checked;
    const useNeural = $("chk-neural-embed") ? $("chk-neural-embed").checked : true;
    const webSearchConfig = {
      enabled: $("chk-web-search") ? $("chk-web-search").checked : false,
      provider: $("web-search-provider")?.value || "serper",
      apiKey: $("web-search-key")?.value.trim() || ""
    };
    const llmConfig = {
      enabled: $("chk-llm-judge") ? $("chk-llm-judge").checked : false,
      provider: $("llm-provider")?.value || "gemini",
      apiKey: $("llm-api-key")?.value.trim() || "",
      model: $("llm-model")?.value.trim() || ""
    };

    btn.disabled = true;
    progWrap.classList.add("active");
    setStep(8, "Stage 1 & 2: Splitting into sentences, normalizing & lemmatizing...");
    await yieldToUI();

    const t0 = performance.now();
    try {
      // Stage 1 & Stage 2
      const parsed = await stage1And2ParseDocument(
        raw,
        {
          excludeRefs: $("chk-excl-refs").checked,
          excludeQuotes: $("chk-excl-quotes").checked,
          useLemmatize
        },
        (subPct) => setStep(8 + Math.round(subPct * 0.12), `Stage 1 & 2: Splitting & normalizing (${subPct}%)...`)
      );
      if (signal.aborted) throw new Error("Scan cancelled.");

      const minW = $("chk-excl-small").checked ? 9 : 6;
      const surname = $("author-surname").value.trim().toLowerCase();

      // Stage 3: Search local reference database + live web corpus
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
      let webSearchNote = "";
      if (useOnline || webSearchConfig.enabled) {
        const res3 = await stage3QueryOnlineCorpus(parsed.sentences, webSearchConfig, signal, setStep, raw);
        onlineWorksCount = res3.works.length;
        dbSummary = res3.byDb;
        webSearchNote = res3.webSearchNote || "";
        const works = res3.works;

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
        if (Array.isArray(res3.verifiedPassages)) {
          for (const vp of res3.verifiedPassages) {
            rawCandidatePool.push(vp);
          }
        }
        onlineWorksCount = Object.values(dbSummary).reduce((a, b) => a + b, 0) || res3.works.length;
      }

      if (signal.aborted) throw new Error("Scan cancelled.");
      setStep(74, `Stage 4 & 5: Comparing ${parsed.sentences.length.toLocaleString()} sentences against ${rawCandidatePool.length.toLocaleString()} candidates...`);
      await yieldToUI();

      // Stage 4 & Stage 5: Candidate comparison + Direct String Sim + 384-d MiniLM Neural Embeddings
      const { matches, llmCandidates, totalIndexedCandidates, totalCandidateComparisons, neuralUsed } =
        await stage4And5CompareAndScore(
          parsed.sentences,
          rawCandidatePool,
          { minW, surname, useLemmatize, useNeural, llmEnabled: llmConfig.enabled },
          signal,
          setStep
        );

      // Stage 6: Optional LLM Final Semantic Judgment
      const llmSummary = await runStage6LlmWithInit(matches, llmCandidates, llmConfig, signal, setStep);

      // Clean transient heavy token arrays before storing in history
      parsed.sentences.forEach((s) => {
        delete s.toks;
        delete s.clauses;
      });

      // Stage 7 & Stage 8: Structured sentence records + combined overall plagiarism percentage
      const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
      const report = stage7And8FinalizeReport(parsed, matches, {
        title: $("doc-title").value.trim() || "Untitled Manuscript",
        onlineWorksCount,
        dbSummary,
        totalIndexedCandidates,
        totalCandidateComparisons,
        neuralUsed,
        llmSummary,
        elapsed
      });
      report.webSearchNote = webSearchNote;

      currentReport = report;
      history.unshift(report);
      persistHistory();
      setStep(99, "Stage 7 & 8: Rendering sentence matches & overall plagiarism report...");
      await yieldToUI();
      await renderReport(report);
      setStep(100, "Complete");
    } catch (err) {
      if (err.message !== "Scan cancelled.") {
        alert(err.message || "Error running similarity pipeline.");
      }
    } finally {
      btn.disabled = false;
      progWrap.classList.remove("active");
      activeAbort = null;
    }
  });

  // ==================== SENTENCE-LEVEL PIPELINE REPORT RENDERER ====================
  function tierClasses(matchType, plagiarismType) {
    if (matchType === "exact") {
      return {
        hl: "hl-exact",
        badge: "badge-exact",
        card: "fc-exact",
        label: plagiarismType === "Mosaic Copy" ? "Mosaic" : "Direct",
        fullLabel: plagiarismType || "Direct Copy"
      };
    }
    if (matchType === "self") {
      return { hl: "hl-self", badge: "badge-self", card: "fc-self", label: "Self", fullLabel: "Self-Overlap" };
    }
    return {
      hl: "hl-para",
      badge: "badge-para",
      card: "fc-para",
      label: plagiarismType === "Mosaic Copy" ? "Mosaic" : "Paraphrased",
      fullLabel: plagiarismType || "Paraphrased Copy"
    };
  }

  function renderPipelineStrip(r) {
    const strip = $("pipeline-trace-strip");
    if (!strip) return;
    const totalSents = r.parsed.sentences.length;
    const lemState = r.parsed.lemmatized !== false ? "Lowercased · Punctuation stripped · Lemmatized" : "Lowercased · Punctuation stripped (Surface)";
    const embedLabel = r.neuralUsed
      ? "String Sim + MiniLM-L6 384-d Embeddings"
      : "String Sim + Hybrid Concept/Subword Vectors";
    const llmInfo = r.llmSummary || { status: "skipped", detail: "Optional (off)" };

    const steps = [
      { n: 1, title: "Split into Sentences", detail: `${totalSents.toLocaleString()} sentences (${r.parsed.bodyWords.toLocaleString()} words)` },
      { n: 2, title: "Normalize & Lemmatize", detail: lemState },
      { n: 3, title: "Corpus Search", detail: `${r.totalCandidates.toLocaleString()} candidate passages (${r.onlineWorksCount} web + ${corpus.length} local)` },
      { n: 4, title: "Compare Candidates", detail: `Evaluated ${(r.totalComparisons || r.totalCandidates).toLocaleString()} sentence-candidate pairs` },
      { n: 5, title: "String + Embeddings", detail: embedLabel },
      { n: 6, title: "Optional LLM Judge", detail: llmInfo.detail, skipped: llmInfo.status === "skipped" },
      { n: 7, title: "Sentence Match Output", detail: `${r.flaggedCount} matched sentence(s) with URL, score & type` },
      { n: 8, title: "Overall Plagiarism %", detail: `${r.overallPct}% total (${r.exactPct}% Direct · ${r.paraPct}% Paraphrased)` }
    ];

    strip.innerHTML = steps
      .map(
        (st) => `
      <div class="pipe-step ${st.skipped ? "pipe-skipped" : ""}">
        <div class="pipe-head">
          <span>${esc(st.title)}</span>
          <span class="pipe-num">Step ${st.n}</span>
        </div>
        <div class="pipe-detail">${esc(st.detail)}</div>
      </div>`
      )
      .join("");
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
        ? ` <strong style="color: var(--tier-exact-border);">[Warning: 0 online records reached — open your live Cloudflare URL directly in a normal browser tab]</strong>`
        : "";
    const wsWarning = r.webSearchNote
      ? ` <strong style="color: var(--tier-para-border);">[${esc(r.webSearchNote)}]</strong>`
      : "";

    const embTag = r.neuralUsed ? "384-d MiniLM-L6 Embeddings" : "Hybrid Vector Embeddings";
    $("coverage-banner").innerHTML = `
      <span>
        <strong>8-Stage Pipeline Complete (v5.4 · ${esc(embTag)}):</strong> Evaluated <strong>${totalSents.toLocaleString()}</strong> sentences
        (<strong>${r.parsed.bodyWords.toLocaleString()}</strong> words) against
        <strong>${r.totalCandidates.toLocaleString()}</strong> candidate passages
        (${r.onlineWorksCount} online works${dbText ? " — " + esc(dbText) : ""}, ${corpus.length} local reference docs)${onlineZeroWarning}${wsWarning}
      </span>
      <span class="mono-pill">${r.elapsed}s</span>
    `;

    renderPipelineStrip(r);

    $("kpi-overall").textContent = `${r.overallPct}%`;
    const pill = $("kpi-status-pill");
    if (r.overallPct >= 25) {
      pill.className = "status-pill pill-high";
      pill.textContent = "High Plagiarism";
    } else if (r.overallPct > 5) {
      pill.className = "status-pill pill-warn";
      pill.textContent = "Moderate Overlap";
    } else {
      pill.className = "status-pill pill-clean";
      pill.textContent = "Low / Original";
    }

    const selfSuffix = r.selfPct > 0 ? ` · Self: ${r.selfPct}%` : "";
    $("kpi-ext-sub").textContent = `${flaggedCount} of ${totalSents} sentences matched · External: ${r.extPct}%${selfSuffix}`;
    $("kpi-exact").textContent = `${r.exactPct}%`;
    $("kpi-para").textContent = `${r.paraPct}%`;
    $("kpi-src-count").textContent = String(r.sources.length);

    $("report-doc-title").textContent = r.title;
    const refNote = r.parsed.excludedRefs ? ` · ${r.parsed.excludedRefs} bibliography items excluded` : "";
    $("report-doc-meta").textContent = `${r.parsed.bodyWords.toLocaleString()} words (${totalSents} sentences)${refNote} · Click any sentence to inspect Stage 2 normalization, String vs. Embedding scores, and matched source`;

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
            const tc = tierClasses(item.cm.matchType, item.cm.plagiarismType);
            const simPct = Math.round(item.cm.similarity * 100);
            const b = `<span class="src-badge ${tc.badge}">[${item.cm.num}·${tc.label} ${simPct}%]</span>`;
            h += `<span class="src-hl ${tc.hl}">${b}${esc(s.text.slice(item.start, item.end))}</span>`;
            cur = item.end;
          }
          if (cur < s.text.length) h += esc(s.text.slice(cur));
          htmlParts.push(`<span class="sent-unit" data-sidx="${s.index}">${h}</span>`);
        } else {
          const tc = tierClasses(m.matchType, m.plagiarismType);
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

    // Stage 7: Returned Sentence Match Cards (Matching Sentence, Source Sentence, Source URL/Document, Similarity Score, Plagiarism Type)
    const flaggedWrap = $("flagged-sentences-wrap");
    const flaggedList = $("flagged-sentences-list");
    if (flaggedWrap && flaggedList) {
      const flaggedEntries = r.parsed.sentences
        .filter((s) => r.matches[s.index])
        .slice(0, 80);

      if (!flaggedEntries.length) {
        flaggedList.innerHTML = `<div style="font-size: 0.84rem; color: var(--status-clean-ink); font-weight: 600;">No direct, mosaic, or paraphrased matches detected across ${totalSents} evaluated sentences.</div>`;
      } else {
        flaggedList.innerHTML = flaggedEntries
          .map((s) => {
            const m = r.matches[s.index];
            const tc = tierClasses(m.matchType, m.plagiarismType);
            const simPct = Math.round(m.similarity * 100);
            const strPct = Math.round((m.stringSimilarity ?? m.similarity) * 100);
            const embPct = Math.round((m.embeddingSimilarity ?? m.similarity) * 100);
            const srcLink = m.url
              ? `<a href="${esc(m.url)}" target="_blank" rel="noopener" class="ext-link">${esc(m.title)} &nearr;</a>`
              : `<strong>${esc(m.title)}</strong>`;
            const urlDisplay = m.url
              ? `<div style="font-size: 0.72rem; font-family: var(--font-mono); margin-top: 0.12rem;"><a href="${esc(m.url)}" target="_blank" rel="noopener" class="ext-link">${esc(m.url)}</a></div>`
              : "";
            const llmHtml = m.llmJudgment
              ? `<div class="llm-verdict-box"><strong>LLM Final Judgment (${esc(m.llmJudgment.provider.toUpperCase())}):</strong> ${esc(m.llmJudgment.verdict)} — ${esc(m.llmJudgment.rationale)}</div>`
              : "";

            return `
              <div class="flagged-card ${tc.card}" data-jump-sidx="${s.index}">
                <div class="flagged-card-head">
                  <span>
                    <span class="src-badge ${tc.badge}">[${m.num} · ${esc(tc.fullLabel)}]</span>
                    <span style="color: var(--ink-muted); font-weight: 600;">Sentence #${s.index + 1}</span>
                  </span>
                  <span class="mono-pill">Score: ${simPct}% (String: ${strPct}% · Embedding: ${embPct}%)</span>
                </div>
                <div style="font-size: 0.71rem; font-weight: 700; text-transform: uppercase; color: var(--ink-muted); margin-bottom: 0.15rem;">Matching Submitted Sentence</div>
                <div class="flagged-card-quote">${markTerms(s.text, m.terms)}</div>
                <div class="flagged-card-src">
                  <div style="font-size: 0.71rem; font-weight: 700; text-transform: uppercase; color: var(--ink-muted); margin-bottom: 0.15rem;">Source Sentence &amp; Source Document (${esc(m.db)})</div>
                  <div>${srcLink}</div>
                  ${urlDisplay}
                  <div style="margin-top: 0.28rem; font-family: var(--font-serif); color: var(--ink-primary);">
                    &ldquo;${markTerms(m.matchedText.slice(0, 340), m.terms)}${m.matchedText.length > 340 ? "&hellip;" : ""}&rdquo;
                  </div>
                  ${llmHtml}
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

    const srcPane = $("matched-sources-pane");
    if (!r.sources.length) {
      srcPane.innerHTML = "No direct, mosaic, or paraphrased matches detected.";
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
    const normStr = s.normalizedProcessed || s.normalizedSurface || "";

    if (!m) {
      $("inspector-pane").innerHTML = `
        <div style="font-size: 0.73rem; font-weight: 700; text-transform: uppercase; color: var(--ink-muted); margin-bottom: 0.25rem;">
          Sentence #${s.index + 1} (${s.wordCount} words)
        </div>
        <div class="diff-box">${esc(s.text)}</div>
        ${normStr ? `<div style="margin-top: 0.5rem; font-size: 0.7rem; font-weight: 700; text-transform: uppercase; color: var(--ink-muted);">Stage 2 Normalized / Lemmatized</div><div class="norm-preview">${esc(normStr)}</div>` : ""}
        <div style="margin-top: 0.6rem; color: var(--status-clean-ink); font-weight: 600;">
          Original / Unmatched — Below direct string and neural embedding thresholds.
        </div>
      `;
      return;
    }

    const items = m.clauseMatches && m.clauseMatches.length > 0 ? m.clauseMatches : [m];
    const blocks = items.map((item) => {
      const tc = tierClasses(item.matchType, item.plagiarismType);
      const simPct = Math.round(item.similarity * 100);
      const embPct = item.embeddingSimilarity !== undefined ? Math.round(item.embeddingSimilarity * 100) : simPct;
      const strPct = item.stringSimilarity !== undefined ? Math.round(item.stringSimilarity * 100) : simPct;
      const linkHtml = item.url
        ? `<a href="${esc(item.url)}" target="_blank" rel="noopener" class="ext-link">${esc(item.title)} &nearr;</a>`
        : `<strong style="color: var(--ink-primary);">${esc(item.title)}</strong>`;
      const llmBox = item.llmJudgment
        ? `<div class="llm-verdict-box"><strong>Stage 6 LLM Verdict (${esc(item.llmJudgment.provider.toUpperCase())}):</strong> ${esc(item.llmJudgment.verdict)} — ${esc(item.llmJudgment.rationale)}</div>`
        : "";

      return `
        <div style="padding-bottom: 0.65rem; margin-bottom: 0.65rem; border-bottom: 1px solid var(--line-subtle);">
          <div style="display: flex; justify-content: space-between; align-items: center; gap: 0.4rem; flex-wrap: wrap;">
            <span><span class="src-badge ${tc.badge}">[${item.num} · ${esc(tc.fullLabel)}]</span></span>
            <span class="mono-pill">Overall: ${simPct}%</span>
          </div>
          <div style="font-size: 0.72rem; color: var(--ink-secondary); margin-top: 0.32rem; font-family: var(--font-mono);">
            Exact/String Sim: ${strPct}% &middot; Embedding Cosine: ${embPct}%
          </div>
          <div style="margin-top: 0.45rem;">${linkHtml}</div>
          <div style="font-size: 0.74rem; color: var(--ink-muted); margin-top: 0.1rem;">
            ${esc(item.db)}${item.authors ? " · " + esc(item.authors) : ""}
          </div>
          <div style="margin-top: 0.55rem; font-size: 0.71rem; font-weight: 700; text-transform: uppercase;">Matching Submitted Sentence</div>
          <div class="diff-box" style="color: var(--ink-primary);">${markTerms(item.clauseText || s.text, item.terms)}</div>
          ${normStr ? `<div style="margin-top: 0.45rem; font-size: 0.7rem; font-weight: 700; text-transform: uppercase; color: var(--ink-muted);">Stage 2 Normalized / Lemmatized</div><div class="norm-preview">${esc(normStr)}</div>` : ""}
          <div style="margin-top: 0.5rem; font-size: 0.71rem; font-weight: 700; text-transform: uppercase;">Matched Source Sentence</div>
          <div class="diff-box" style="color: var(--ink-primary);">${markTerms(item.matchedText, item.terms)}</div>
          ${llmBox}
        </div>
      `;
    });

    $("inspector-pane").innerHTML = blocks.join("");
  }

  // ==================== EXPORT JSON, STANDALONE HTML & PRINT PDF ====================
  $("btn-print-pdf").addEventListener("click", () => window.print());

  $("btn-export-json")?.addEventListener("click", () => {
    if (!currentReport) return;
    const r = currentReport;
    const payload = {
      document_title: r.title,
      generated_at: r.createdAt,
      total_sentences: r.parsed.sentences.length,
      total_words: r.parsed.bodyWords,
      overall_plagiarism_percentage: r.overallPct,
      direct_copy_percentage: r.exactPct,
      paraphrased_copy_percentage: r.paraPct,
      self_overlap_percentage: r.selfPct,
      embedding_engine: r.neuralUsed ? "Xenova/all-MiniLM-L6-v2 (384-d)" : "Hybrid Concept/Subword Vector",
      llm_judgment_summary: r.llmSummary || null,
      matched_sentences: r.sentenceResults || []
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `VeriScient_Pipeline_Report_${r.title.replace(/[^a-z0-9]+/gi, "_").slice(0, 40)}.json`;
    a.click();
  });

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
    <body><h1>VeriScient 8-Stage Plagiarism &amp; Semantic Report</h1>
    <p style="font-family:sans-serif;color:#596777;font-size:13.5px"><strong>Document:</strong> ${esc(r.title)} &bull; <strong>Words:</strong> ${r.parsed.bodyWords.toLocaleString()} (${r.parsed.sentences.length} sentences) &bull; <strong>Generated:</strong> ${new Date().toLocaleString()}</p>
    <div class="kpis">
      <div class="kpi"><small>Overall Plagiarism</small><b>${r.overallPct}%</b></div>
      <div class="kpi"><small>Direct Copying (String Sim)</small><b style="color:#b91c1c">${r.exactPct}%</b></div>
      <div class="kpi"><small>Paraphrased Copying (Embeddings)</small><b style="color:#b45309">${r.paraPct}%</b></div>
      <div class="kpi"><small>Matched Sources</small><b>${r.sources.length}</b></div>
    </div>
    <h2>Matched Sources</h2>
    <table><thead><tr><th>#</th><th>Source</th><th>Database</th><th>Sentences</th><th>Words</th><th>Share</th></tr></thead><tbody>${srcRows}</tbody></table>
    <h2>Annotated Manuscript</h2><div class="sheet">${bodyHtml}</div>
    <h2>Returned Sentence Matches</h2><div>${flaggedHtml}</div></body></html>`;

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
    const p = await stage1And2ParseDocument(txt, { excludeRefs: true, excludeQuotes: false, useLemmatize: true });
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
      tbody.innerHTML = `<tr><td colspan="4" style="color: var(--ink-muted);">No local reference documents indexed yet.</td></tr>`;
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
        const p = await stage1And2ParseDocument(txt, { excludeRefs: true, excludeQuotes: false, useLemmatize: true });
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
            text: sb.text
          }));
          const { matches } = await stage4And5CompareAndScore(
            docs[i].sents,
            candPool,
            { minW: 6, surname: "", useLemmatize: true, useNeural: true, llmEnabled: false },
            null,
            null
          );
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
                  type: m.plagiarismType || (m.matchType === "exact" ? "Direct Copy" : "Paraphrased Copy")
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
                  : `<div style="font-size:0.82rem;color:var(--status-clean-ink)">No direct or paraphrased sentences detected.</div>`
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
