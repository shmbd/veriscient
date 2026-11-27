/* ==========================================================================
   VeriScient — High-Throughput Academic Plagiarism & Paraphrase Engine v3.0
   Verbatim + Patchwritten + Deep Semantic/Lexical Paraphrase Detection
   Optimized for Short Abstracts & Large Multi-Page PDFs (4 MB–50 MB+)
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
    "our","we","us","you","your","he","she","his","her","one","ones"
  ]);

  const PARAPHRASE_VOLATILE = new Set([
    "beneficial","helpful","favorable","advantageous","salutary","useful","valuable",
    "live","living","viable","active","current","present","recent","modern","new","novel",
    "research","study","investigation","work","paper","article","report","experiment","trial",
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
    "confirmed","proved","observed","found","detected","recorded","noted","achieved",
    "selected","chosen","picked","identified","screened","isolated","obtained","recovered","derived",
    "potential","promising","prospective","candidate","candidates","putative","possible",
    "positive","negative","impact","effect","effects","outcome","outcomes","influence","response",
    "compared","relative","versus","contrasted","against","significantly","substantially","markedly",
    "notably","considerably","comparatively","relatively","low","lower","weak","weaker","minimal",
    "modest","reduced","decreased","diminished","attenuated","alleviated","lowered",
    "lengthened","prolonged","extended","increased","elevated","enhanced","augmented","improved",
    "combination","combined","mixture","consortium","blend","individual","single","separate","alone",
    "conclusion","overall","summary","collectively","together","might","could","may","potentially"
  ]);

  const ABBR = new Set([
    "et al","e.g","i.e","vs","cf","fig","figs","eq","vol","no","pp","approx",
    "dr","prof","sp","spp","subsp","var","str","viz"
  ]);

  const NUMBER_WORDS = {
    zero: "0", two: "2", three: "3", four: "4", five: "5",
    six: "6", seven: "7", eight: "8", nine: "9", ten: "10",
    eleven: "11", twelve: "12"
  };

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
    ["current","present","ongoing","this","contemporary"],
    ["research","study","investigation","inquiry","work","examination","exploration"],
    ["aim","objective","goal","purpose","seek","intend","strive","focus"],
    ["assess","evaluate","examine","investigate","analyze","appraise","determine","explore","test","measure","quantify","characterize"],
    ["activity","efficacy","potency","effect","effectiveness","action","capability","capacity","performance","bioactivity"],
    ["potential","promising","prospective","candidate","putative","viable","possible"],
    ["utilize","use","employ","apply","adopt","leverage","implement","harness"],
    ["invitro","laboratory","benchtop","testtube","cellfree","culturebased"],
    ["invivo","animal","preclinical","organismal"],
    ["approach","method","methodology","technique","procedure","protocol","strategy","assay","modality","framework"],
    ["strain","isolate","variant","clone","biovar","serovar","culture"],
    ["isolate","obtain","recover","extract","derive","purify","harvest","collect"],
    ["dairy","milk","yogurt","fermented","curd","cheese","lacteal"],
    ["product","food","source","sample","matrix","commodity"],
    ["screen","select","choose","pick","identify","filter","shortlist"],
    ["characterization","characterize","profiling","profile","typing","evaluation","assessment","property","trait","feature","attribute"],
    ["demonstrate","show","exhibit","display","reveal","indicate","manifest","confirm","establish","verify","evidence","present"],
    ["nonhemolytic","ahaemolytic","anhemolytic","gammahemolytic"],
    ["hemolytic","hemolysis","haemolytic","haemolysis"],
    ["acid","acidic","acidity","lowph","gastric"],
    ["tolerance","tolerant","resistance","resistant","stability","stable","survival","survive","withstand","endure","resilience"],
    ["bile","bilesalt","cholate","oxgall"],
    ["strong","potent","robust","high","superior","greater","vigorous","marked","pronounced","elevated","enhanced"],
    ["adherence","adhere","adhesion","adhesive","attachment","attach","binding","bind","colonization","mucoadhesive"],
    ["rate","level","degree","capacity","ratio","percentage","proportion","ability","efficiency"],
    ["antimicrobial","antibacterial","antagonistic","inhibitory","bactericidal","bacteriostatic","antiinfective"],
    ["enteric","intestinal","gut","gastrointestinal","bowel","enteropathogenic","enteropathogen"],
    ["pathogen","enteropathogen","infectious","diseasecausing"],
    ["identify","characterize","confirm","classify","type","determine","verify"],
    ["molecular","genetic","genomic","dnabase","taxonomic"],
    ["wholegenome","wgs","genome","genomic"],
    ["sequencing","sequence","ngs"],
    ["experiment","trial","test","assay","bioassay","evaluation"],
    ["induce","trigger","provoke","cause","elicit","evoke","stimulate","generate"],
    ["mouse","mice","murine","rodent"],
    ["positive","favorable","beneficial","protective","ameliorative","curative","effective"],
    ["impact","influence","outcome","result","consequence","response","benefit"],
    ["compare","contrast","relative","versus","against","benchmark"],
    ["control","reference","standard","baseline","comparator"],
    ["negative","untreated","vehicle","placebo","sham"],
    ["broth","medium","media","solution","buffer"],
    ["significant","substantial","marked","notable","considerable","pronounced","statistically","meaningful"],
    ["lengthen","prolong","extend","delay","increase","postpone","stretch"],
    ["latency","onset","delay","incubation","lag"],
    ["period","duration","time","interval","phase","span"],
    ["reduce","decrease","diminish","attenuate","alleviate","lower","mitigate","suppress","curtail","relieve","lessen","ameliorate"],
    ["symptom","sign","manifestation","episode","severity","output","defecation","stool"],
    ["comparatively","relatively","bycontrast","conversely","however","meanwhile"],
    ["low","weak","weaker","minimal","modest","poor","inferior","lesser","limited","slight","reduced"],
    ["find","observe","detect","record","note","see","notice","report"],
    ["combination","combine","mixture","consortium","blend","cocktail","coadministration","synergy","synergistic","multi","mixed","joint"],
    ["individual","single","alone","separate","monotherapy","solo","solitary","each"],
    ["conclusion","conclude","overall","summary","summarize","collectively","together","ultimately","therefore","thus"],
    ["essential","crucial","vital","critical","key","pivotal","important","fundamental","indispensable"],
    ["novel","new","innovative","emerging","original","unprecedented"],
    ["rapid","fast","quick","swift","accelerated","prompt"],
    ["accurate","precise","reliable","exact","consistent","reproducible"],
    ["challenge","limitation","obstacle","barrier","difficulty","problem","drawback","constraint"],
    ["enable","allow","permit","facilitate","empower","support"],
    ["require","necessitate","demand","need","depend"],
    ["population","cohort","group","sample","participant","subject","patient"],
    ["concentration","dose","dosage","level","amount","titer"],
    ["inhibit","suppress","block","prevent","hinder","arrest","impede","curb"],
    ["expression","transcription","upregulation","downregulation","abundance","level"],
    ["gene","genetic","locus","allele","operon","coding"],
    ["protein","enzyme","peptide","polypeptide","catalyst"],
    ["cell","cellular","intracellular","extracellular"],
    ["mechanism","pathway","process","mode","route","cascade"],
    ["analysis","analytic","examination","assay","inspection","computation"],
    ["data","dataset","record","measurement","observation","evidence"]
  ];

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

  // ==================== MORPHOLOGICAL STEMMER & CONCEPT THESAURUS ====================
  const stemCache = new Map();
  function stem(rawWord) {
    let w = rawWord.toLowerCase();
    if (NUMBER_WORDS[w]) return NUMBER_WORDS[w];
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
      .replace(/analys/g, "analyz");

    if (s === "mice" || s === "mouse" || s === "murine") s = "mous";
    else if (s === "bacteria" || s === "bacterium" || s === "bacterial") s = "bacteri";
    else if (s === "live" || s === "living" || s === "lived" || s === "lives") s = "liv";
    else if (s === "used" || s === "using" || s === "uses" || s === "usage") s = "use";
    else if (s === "shown" || s === "showed" || s === "showing" || s === "shows") s = "show";
    else if (s === "found" || s === "finding" || s === "findings" || s === "finds") s = "find";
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

  // ==================== SCIENTIFIC PARSER & SENTENCE SPLITTER ====================
  function normalizeText(t) {
    return String(t ?? "")
      .replace(/\r\n/g, "\n")
      .replace(/[\u2009\u202f\u00a0]/g, " ")
      .replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, "-")
      .replace(/\ufb01/g, "fi")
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
      .replace(/\b([A-Z])\.(\s+[a-z]{3,})/g, (_, g, sp) => g + DOT + sp)
      .replace(/(\d)\.(\d)/g, (_, a, b) => a + DOT + b);

    const results = [];
    let last = 0;
    const boundaryRe = /([.!?]["')\]]*)\s+(?=[A-Z0-9"(\[])/g;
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
          wordCount: toks.length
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
        if (onStatus) {
          onStatus(`Reading PDF page ${pageNum} of ${totalPages}...`);
        }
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

  // ==================== INVERTED-INDEX VERBATIM, PATCHWRITTEN & DEEP PARAPHRASE ENGINE ====================
  function prepareCandidate(rawCand) {
    const toks = rawCand.toks || tokenizeOffsets(rawCand.text);
    const bg = new Map();
    for (let j = 0; j < toks.length - 1; j++) {
      if (toks[j].stop && toks[j + 1].stop) continue;
      const keys = new Set([
        `${toks[j].stem}|${toks[j + 1].stem}`,
        `${toks[j].concept}|${toks[j + 1].concept}`
      ]);
      for (const k of keys) {
        let arr = bg.get(k);
        if (!arr) {
          arr = [];
          bg.set(k, arr);
        }
        if (arr.length < 8) arr.push(j);
      }
    }

    const concepts = [];
    const conceptSet = new Set();
    const specificConcepts = new Set();
    const prefixSet = new Set();

    for (let j = 0; j < toks.length; j++) {
      const t = toks[j];
      if (t.stop) continue;
      if (t.norm.length >= 3 || /\d/.test(t.norm)) {
        if (!conceptSet.has(t.concept)) {
          conceptSet.add(t.concept);
          concepts.push(t.concept);
        }
        if (t.isSpecific) specificConcepts.add(t.concept);
        if (t.stem.length >= 5) prefixSet.add(t.stem.slice(0, 5));
      }
    }

    return {
      ...rawCand,
      toks,
      bg,
      concepts,
      conceptSet,
      specificConcepts,
      prefixSet
    };
  }

  function buildInvertedCandidateIndex(rawPool) {
    const expandedPool = [...rawPool];
    for (let i = 0; i < rawPool.length - 1; i++) {
      const a = rawPool[i];
      const b = rawPool[i + 1];
      if (a.title === b.title && a.db === b.db && a.text.length + b.text.length <= 520) {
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

      if (!c.isWindow) {
        for (const k of c.bg.keys()) {
          let list = bigramInverted.get(k);
          if (!list) {
            list = [];
            bigramInverted.set(k, list);
          }
          list.push(idx);
        }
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

    const baseDocs = Math.max(rawPool.length, 10);
    const idfMap = new Map();
    for (const [cid, df] of conceptDocFreq.entries()) {
      const idf = 1.0 + Math.log((baseDocs + 1) / (df + 1));
      idfMap.set(cid, idf);
    }

    for (let idx = 0; idx < pool.length; idx++) {
      const c = pool[idx];
      let mass = 0;
      for (let s = 0; s < c.concepts.length; s++) {
        const cid = c.concepts[s];
        const baseIdf = idfMap.get(cid) || 2.2;
        mass += c.specificConcepts.has(cid) ? baseIdf * 1.25 : baseIdf * 0.85;
      }
      c.idfMass = Math.max(mass, 1e-6);
    }

    return { pool, bigramInverted, conceptInverted, idfMap, baseDocs };
  }

  function tokensConceptMatch(qtTok, stTok) {
    if (qtTok.norm === stTok.norm) return 2;
    if (qtTok.stem === stTok.stem && qtTok.stem.length >= 3) return 1;
    if (!qtTok.stop && !stTok.stop && qtTok.concept === stTok.concept) return 1;
    return 0;
  }

  function alignPrepared(qText, qt, cand, minWords = 6) {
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
          const mType = tokensConceptMatch(qt[qi], st[sj]);
          if (mType === 2) {
            mp.push(qi); ep.push(qi); qi++; sj++; misses = 0;
          } else if (mType === 1) {
            mp.push(qi); qi++; sj++; misses = 0;
          } else {
            let bridged = false;
            for (const dq of [1, 2]) {
              for (const ds of [0, 1, 2]) {
                if (qi + dq < qt.length && sj + ds < st.length && tokensConceptMatch(qt[qi + dq], st[sj + ds]) > 0) {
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
        spans.push({ char_start: qt[bestPos[0]].start, char_end: qt[bestPos[bestPos.length - 1]].end });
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
    if (coverage >= 0.86 && totEx / tot >= 0.78) {
      tot = qt.length;
      coverage = 1.0;
      spans = [{ char_start: 0, char_end: qText.length }];
    }

    const termSet = new Set();
    for (let k = 0; k < qt.length; k++) {
      if (cov[k] && !qt[k].stop && qt[k].norm.length >= 3) termSet.add(qt[k].norm);
    }

    return {
      matchType: totEx / Math.max(tot, 1) >= 0.76 && totEx >= minWords ? "exact" : "patchwritten",
      matchedWords: tot,
      similarity: Math.min(1.0, coverage),
      spans,
      terms: Array.from(termSet)
    };
  }

  function scoreParaphraseCandidate(qt, qInfo, cand, idfMap, defaultIdf, coherentSourceKeys) {
    let matchedIdf = 0;
    let sharedConcepts = 0;
    let sharedSpecific = 0;
    const matchedNorms = [];

    for (let i = 0; i < qInfo.uniqueConcepts.length; i++) {
      const cid = qInfo.uniqueConcepts[i];
      const w = qInfo.conceptWeights[i];
      if (cand.conceptSet.has(cid)) {
        matchedIdf += w;
        sharedConcepts++;
        if (qInfo.specificSet.has(cid)) sharedSpecific++;
        const norms = qInfo.conceptToNorms.get(cid);
        if (norms) matchedNorms.push(...norms);
      } else {
        const pref = qInfo.conceptPrefixes[i];
        if (pref && cand.prefixSet.has(pref)) {
          matchedIdf += w * 0.8;
          sharedConcepts += 0.85;
          if (qInfo.specificSet.has(cid)) sharedSpecific++;
          const norms = qInfo.conceptToNorms.get(cid);
          if (norms) matchedNorms.push(...norms);
        }
      }
    }

    const minReqConcepts = qInfo.uniqueConcepts.length <= 6 ? 3 : 4;
    if (sharedConcepts < minReqConcepts) return null;

    const srcKey = `${cand.db}::${cand.title}`;
    const hasCoherence = coherentSourceKeys && coherentSourceKeys.has(srcKey);

    if (sharedSpecific < 1 && sharedConcepts < 5 && !hasCoherence) return null;

    const recallIdf = matchedIdf / qInfo.totalIdf;
    const effectiveCandMass = cand.isWindow ? Math.max(qInfo.totalIdf, cand.idfMass * 0.62) : cand.idfMass;
    const diceIdf = (2 * matchedIdf) / (qInfo.totalIdf + effectiveCandMass);

    let score = 0.64 * recallIdf + 0.36 * diceIdf;
    if (hasCoherence) score += 0.06;

    const threshold = hasCoherence ? 0.41 : qInfo.uniqueConcepts.length <= 6 ? 0.48 : 0.43;
    if (score < threshold || recallIdf < (hasCoherence ? 0.38 : 0.42)) return null;

    const matchedConceptLookup = new Set();
    for (let i = 0; i < qInfo.uniqueConcepts.length; i++) {
      const cid = qInfo.uniqueConcepts[i];
      const pref = qInfo.conceptPrefixes[i];
      if (cand.conceptSet.has(cid) || (pref && cand.prefixSet.has(pref))) {
        matchedConceptLookup.add(cid);
      }
    }

    let firstChar = 0;
    let lastChar = qt[qt.length - 1].end;
    let coveredContent = 0;
    let totalContent = 0;
    for (let k = 0; k < qt.length; k++) {
      if (!qt[k].stop) {
        totalContent++;
        if (matchedConceptLookup.has(qt[k].concept)) coveredContent++;
      }
    }

    const estWords = Math.min(
      qt.length,
      Math.max(5, Math.round(qt.length * Math.min(1.0, Math.max(recallIdf, coveredContent / Math.max(totalContent, 1)) * 1.08)))
    );

    return {
      matchType: "paraphrased",
      matchedWords: estWords,
      similarity: Math.min(0.96, score),
      spans: [{ char_start: firstChar, char_end: lastChar }],
      terms: Array.from(new Set(matchedNorms))
    };
  }

  function buildQueryConceptInfo(qt, idfMap, baseDocs) {
    const defaultIdf = 1.0 + Math.log(baseDocs + 1);
    const uniqueConcepts = [];
    const conceptWeights = [];
    const conceptPrefixes = [];
    const specificSet = new Set();
    const conceptToNorms = new Map();
    const seen = new Set();
    let totalIdf = 0;

    for (let i = 0; i < qt.length; i++) {
      const t = qt[i];
      if (t.stop || (t.norm.length < 3 && !/\d/.test(t.norm))) continue;
      if (!conceptToNorms.has(t.concept)) conceptToNorms.set(t.concept, []);
      conceptToNorms.get(t.concept).push(t.norm);

      if (!seen.has(t.concept)) {
        seen.add(t.concept);
        const rawIdf = idfMap.get(t.concept) ?? defaultIdf;
        const w = t.isSpecific ? rawIdf * 1.25 : rawIdf * 0.85;
        uniqueConcepts.push(t.concept);
        conceptWeights.push(w);
        conceptPrefixes.push(t.stem.length >= 5 ? t.stem.slice(0, 5) : "");
        if (t.isSpecific) specificSet.add(t.concept);
        totalIdf += w;
      }
    }

    return {
      uniqueConcepts,
      conceptWeights,
      conceptPrefixes,
      specificSet,
      conceptToNorms,
      totalIdf: Math.max(totalIdf, 1e-6),
      defaultIdf
    };
  }

  // ==================== PARAPHRASE-RESILIENT 5-DATABASE SEARCH PLANNER ====================
  function extractDomainAnchors(text) {
    const words = text.match(/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g) || [];
    const hardAnchors = [];
    const domainNouns = [];
    const seen = new Set();

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const low = w.toLowerCase();
      const clean = low.replace(/-/g, "");
      if (STOP.has(low) || PARAPHRASE_VOLATILE.has(low) || PARAPHRASE_VOLATILE.has(clean)) continue;
      if (clean.length < 4 && !/[A-Z]{2,}/.test(w)) continue;
      if (/^\d+$/.test(clean)) continue;
      if (seen.has(clean)) continue;
      seen.add(clean);

      if ((i > 0 && /^[A-Z]/.test(w)) || (/-/.test(w) && !/induced|based|related/i.test(w))) {
        hardAnchors.push(w.replace(/-(?:induced|based|mediated)$/i, ""));
      } else {
        domainNouns.push(w);
      }
    }

    return { hardAnchors, domainNouns };
  }

  function buildSearchPlan(sentences) {
    const eligible = sentences.filter((s) => {
      if (s.wordCount < 6) return false;
      if (/@|http|doi\.org|copyright|all rights reserved/i.test(s.text)) return false;
      return true;
    });

    const maxSample = 80;
    let sampled = eligible;
    if (eligible.length > maxSample) {
      sampled = [];
      const step = eligible.length / maxSample;
      for (let i = 0; i < maxSample; i++) {
        sampled.push(eligible[Math.floor(i * step)]);
      }
    }

    const phrases = [];
    const seenP = new Set();
    const phraseStep = Math.max(1, Math.floor(sampled.length / 5));
    for (let idx = 0; idx < sampled.length && phrases.length < 4; idx += phraseStep) {
      const words = sampled[idx].text.match(/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g) || [];
      if (words.length >= 6) {
        const p1 = words.slice(0, 6).join(" ");
        if (!seenP.has(p1.toLowerCase())) {
          seenP.add(p1.toLowerCase());
          phrases.push(p1);
        }
      }
    }

    const anchorQueries = [];
    const seenAQ = new Set();
    const winStep = Math.max(1, Math.floor(sampled.length / 5));
    for (let idx = 0; idx < sampled.length; idx += winStep) {
      const winText = sampled
        .slice(idx, idx + 3)
        .map((s) => s.text)
        .join(" ");
      const { hardAnchors, domainNouns } = extractDomainAnchors(winText);
      const combined = [...hardAnchors.slice(0, 3), ...domainNouns.slice(0, 4)].slice(0, 5);
      if (combined.length >= 2) {
        const qStr = combined.join(" ");
        const key = combined.slice(0, 3).join(" ").toLowerCase();
        if (!seenAQ.has(key)) {
          seenAQ.add(key);
          anchorQueries.push(qStr);
        }
      }
    }

    const globalFreq = new Map();
    const globalHard = [];
    const seenGH = new Set();
    sampled.forEach((s) => {
      const { hardAnchors, domainNouns } = extractDomainAnchors(s.text);
      hardAnchors.forEach((h) => {
        const k = h.toLowerCase();
        if (!seenGH.has(k) && !/\d/.test(h)) {
          seenGH.add(k);
          globalHard.push(h);
        }
      });
      domainNouns.forEach((d) => {
        const k = d.toLowerCase();
        globalFreq.set(k, (globalFreq.get(k) || 0) + 1);
      });
    });

    const topRecurring = Array.from(globalFreq.entries())
      .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
      .map(([w]) => w);

    if (globalHard.length + topRecurring.length >= 3) {
      const sig1 = [...topRecurring.slice(0, 2), ...globalHard.slice(0, 3)].slice(0, 5).join(" ");
      if (sig1) anchorQueries.unshift(sig1);
      const sig2 = topRecurring.slice(0, 5).join(" ");
      if (sig2 && sig2 !== sig1) anchorQueries.push(sig2);
    }

    const scored = [];
    const seenK = new Set();
    sampled.forEach((s) => {
      const { hardAnchors, domainNouns } = extractDomainAnchors(s.text);
      const anchors = [...hardAnchors, ...domainNouns];
      if (anchors.length < 2) return;
      const sc = hardAnchors.length * 2.2 + domainNouns.filter((w) => w.length >= 7).length * 1.4 + Math.min(s.wordCount, 24) * 0.1;
      const kk = anchors.slice(0, 3).join(" ").toLowerCase();
      if (kk && !seenK.has(kk)) {
        seenK.add(kk);
        scored.push({
          sc,
          keywords: anchors.slice(0, 4).join(" "),
          natural: s.text.split(/\s+/).slice(0, 14).join(" ")
        });
      }
    });

    scored.sort((a, b) => b.sc - a.sc);
    return {
      phrases: phrases.slice(0, 3),
      anchorQueries: Array.from(new Set(anchorQueries)).slice(0, 4),
      topQueries: scored.slice(0, 5)
    };
  }

  function stripHtml(s) {
    return String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }

  async function fetchBounded(url, userSignal, timeoutMs = 5500) {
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

  async function queryOnlineDatabases(sentences, signal, onStep) {
    const plan = buildSearchPlan(sentences);
    const allWorks = [];
    const byDb = {};
    const countWork = (dbName) => { byDb[dbName] = (byDb[dbName] || 0) + 1; };

    onStep(28, "Querying Europe PMC, CrossRef & Wikipedia...");
    const parallel = [];

    const epmcQueries = Array.from(
      new Set([...plan.anchorQueries.slice(0, 3), ...plan.topQueries.slice(0, 3).map((q) => q.keywords)])
    ).slice(0, 5);

    for (const eq of epmcQueries) {
      parallel.push((async () => {
        try {
          const r = await fetchBounded(
            `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(eq)}&resultType=core&pageSize=6&format=json`,
            signal,
            5500
          );
          if (r.ok) {
            const d = await r.json();
            for (const it of d?.resultList?.result || []) {
              const title = stripHtml(it.title);
              const abs = stripHtml(it.abstractText);
              if (title || abs) {
                const url = it.doi ? `https://doi.org/${it.doi}` : it.pmid ? `https://pubmed.ncbi.nlm.nih.gov/${it.pmid}/` : "";
                allWorks.push({ db: "Europe PMC", title, authors: it.authorString || "", url, text: `${title}. ${abs}` });
              }
            }
          }
        } catch (_) {}
      })());
    }

    for (const q of plan.topQueries.slice(0, 5)) {
      parallel.push((async () => {
        try {
          const r = await fetchBounded(
            `https://api.crossref.org/works?query=${encodeURIComponent(q.natural)}&rows=5&select=DOI,title,abstract,author,URL`,
            signal,
            5500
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
      })());
    }

    for (const q of plan.topQueries.slice(0, 3)) {
      parallel.push((async () => {
        try {
          const wikiTerm = q.keywords.split(/\s+/).slice(0, 3).join(" ");
          const sr = await fetchBounded(
            `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(wikiTerm)}&srlimit=2&format=json&origin=*`,
            signal,
            5000
          );
          if (sr.ok) {
            const sd = await sr.json();
            const titles = (sd?.query?.search || []).map((h) => h.title).filter(Boolean).slice(0, 2);
            if (titles.length) {
              const er = await fetchBounded(
                `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&titles=${encodeURIComponent(titles.join("|"))}&format=json&origin=*`,
                signal,
                5500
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
                      text: pg.extract.slice(0, 40000)
                    });
                  }
                });
              }
            }
          }
        } catch (_) {}
      })());
    }

    await Promise.all(parallel);
    if (signal.aborted) throw new Error("Scan cancelled.");

    onStep(54, "Searching NCBI PubMed (37M abstracts, relevance-ranked)...");
    const pmids = new Set();
    const pubmedTerms = Array.from(
      new Set([...plan.anchorQueries.slice(0, 3), ...plan.topQueries.slice(0, 2).map((q) => q.keywords)])
    ).slice(0, 4);

    for (const term of pubmedTerms) {
      if (signal.aborted) throw new Error("Scan cancelled.");
      try {
        await sleep(350);
        const r = await fetch(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&sort=relevance&term=${encodeURIComponent(term)}&retmax=6&retmode=json`,
          { signal }
        );
        if (r.ok) {
          const d = await r.json();
          (d?.esearchresult?.idlist || []).forEach((id) => pmids.add(id));
        }
      } catch (_) {}
    }

    if (pmids.size > 0) {
      try {
        await sleep(350);
        const ef = await fetch(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${Array.from(pmids).slice(0, 14).join(",")}&retmode=xml`,
          { signal }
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

    onStep(74, "Searching PubMed Central Full-Text (10.5M articles)...");
    const pmcids = new Set();
    const pmcQueries = [
      ...plan.phrases.slice(0, 2).map((ph) => `"${ph}"`),
      ...plan.anchorQueries.slice(0, 2)
    ];

    for (const pq of pmcQueries) {
      if (signal.aborted) throw new Error("Scan cancelled.");
      try {
        await sleep(350);
        const r = await fetch(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pmc&sort=relevance&term=${encodeURIComponent(pq)}&retmax=3&retmode=json`,
          { signal }
        );
        if (r.ok) {
          const d = await r.json();
          (d?.esearchresult?.idlist || []).forEach((id) => pmcids.add(id));
        }
      } catch (_) {}
    }

    if (pmcids.size > 0) {
      try {
        await sleep(350);
        const ef = await fetch(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=${Array.from(pmcids).slice(0, 6).join(",")}&retmode=xml`,
          { signal }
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
            const paras = Array.from(art.getElementsByTagName("p"))
              .map((p) => p.textContent.replace(/\s+/g, " ").trim())
              .filter((t) => t.split(/\s+/).length >= 6)
              .slice(0, 85);
            if (paras.length) {
              allWorks.push({
                db: "PMC Full-Text",
                title,
                authors: "",
                url: pmc ? `https://pmc.ncbi.nlm.nih.gov/articles/PMC${pmc.replace(/^PMC/, "")}/` : doi ? `https://doi.org/${doi}` : "",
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
    return { works: deduped, byDb };
  }

  async function alignDocumentSentences(parsedSentences, rawCandidatePool, minW, surname, signal, setStep) {
    const { pool, bigramInverted, conceptInverted, idfMap, baseDocs } = buildInvertedCandidateIndex(rawCandidatePool);
    const conceptHitsScratch = new Uint16Array(pool.length);
    const touchedCands = [];
    const bigramCandSet = new Set();
    const matches = {};
    const coherentSourceKeys = new Set();
    const totalSents = parsedSentences.length;
    const unmatchedQueue = [];

    for (let sPos = 0; sPos < totalSents; sPos++) {
      if (sPos > 0 && sPos % 45 === 0) {
        if (signal?.aborted) throw new Error("Scan cancelled.");
        if (setStep) {
          const pct = 87 + Math.round((sPos / Math.max(totalSents, 1)) * 10);
          setStep(pct, `Aligning & checking paraphrase (${sPos.toLocaleString()} / ${totalSents.toLocaleString()})...`);
        }
        await yieldToUI();
      }

      const s = parsedSentences[sPos];
      if (s.wordCount < minW) continue;
      const qt = s.toks || tokenizeOffsets(s.text);
      if (qt.length < minW) continue;

      bigramCandSet.clear();
      for (let i = 0; i < qt.length - 1; i++) {
        if (qt[i].stop && qt[i + 1].stop) continue;
        const l1 = bigramInverted.get(`${qt[i].stem}|${qt[i + 1].stem}`);
        if (l1) for (let k = 0; k < l1.length; k++) bigramCandSet.add(l1[k]);
        const l2 = bigramInverted.get(`${qt[i].concept}|${qt[i + 1].concept}`);
        if (l2) for (let k = 0; k < l2.length; k++) bigramCandSet.add(l2[k]);
      }

      let best = null;
      let bestSc = 0;

      for (const cIdx of bigramCandSet) {
        const cand = pool[cIdx];
        const al = alignPrepared(s.text, qt, cand, minW);
        if (al) {
          const sc = al.similarity + (al.matchType === "exact" ? 0.14 : 0.05);
          if (sc > bestSc) {
            bestSc = sc;
            const isSelf =
              cand.cat === "My Published Papers" ||
              (surname.length >= 3 && cand.authors.toLowerCase().includes(surname));
            best = {
              matchType: isSelf ? "self" : al.matchType,
              matchedWords: al.similarity >= 0.99 ? s.wordCount : Math.min(s.wordCount, al.matchedWords),
              similarity: al.similarity,
              spans: al.spans,
              terms: al.terms,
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

      const qInfo = buildQueryConceptInfo(qt, idfMap, baseDocs);

      if ((!best || bestSc < 0.72) && qInfo.uniqueConcepts.length >= 3) {
        touchedCands.length = 0;
        for (let i = 0; i < qInfo.uniqueConcepts.length; i++) {
          const list = conceptInverted.get(qInfo.uniqueConcepts[i]);
          if (list) {
            for (let k = 0; k < list.length; k++) {
              const cIdx = list[k];
              if (conceptHitsScratch[cIdx] === 0) touchedCands.push(cIdx);
              conceptHitsScratch[cIdx]++;
            }
          }
        }

        for (let k = 0; k < touchedCands.length; k++) {
          const cIdx = touchedCands[k];
          const hits = conceptHitsScratch[cIdx];
          conceptHitsScratch[cIdx] = 0;
          if (hits < 2) continue;

          const cand = pool[cIdx];
          const ps = scoreParaphraseCandidate(qt, qInfo, cand, idfMap, qInfo.defaultIdf, null);
          if (ps && ps.similarity > bestSc) {
            bestSc = ps.similarity;
            const isSelf =
              cand.cat === "My Published Papers" ||
              (surname.length >= 3 && cand.authors.toLowerCase().includes(surname));
            best = {
              matchType: isSelf ? "self" : "paraphrased",
              matchedWords: Math.min(s.wordCount, ps.matchedWords),
              similarity: ps.similarity,
              spans: ps.spans,
              terms: ps.terms,
              db: cand.db,
              title: cand.title,
              authors: cand.authors,
              url: cand.url,
              matchedText: cand.text
            };
          }
        }
      }

      if (best) {
        matches[s.index] = best;
        if (best.similarity >= 0.50) {
          coherentSourceKeys.add(`${best.db}::${best.title}`);
        }
      } else if (qInfo.uniqueConcepts.length >= 3) {
        unmatchedQueue.push({ s, qt, qInfo });
      }
    }

    if (coherentSourceKeys.size > 0 && unmatchedQueue.length > 0) {
      for (let u = 0; u < unmatchedQueue.length; u++) {
        const { s, qt, qInfo } = unmatchedQueue[u];
        touchedCands.length = 0;
        for (let i = 0; i < qInfo.uniqueConcepts.length; i++) {
          const list = conceptInverted.get(qInfo.uniqueConcepts[i]);
          if (list) {
            for (let k = 0; k < list.length; k++) {
              const cIdx = list[k];
              if (conceptHitsScratch[cIdx] === 0) touchedCands.push(cIdx);
              conceptHitsScratch[cIdx]++;
            }
          }
        }

        let best = null;
        let bestSc = 0;
        for (let k = 0; k < touchedCands.length; k++) {
          const cIdx = touchedCands[k];
          const hits = conceptHitsScratch[cIdx];
          conceptHitsScratch[cIdx] = 0;
          if (hits < 2) continue;
          const cand = pool[cIdx];
          if (!coherentSourceKeys.has(`${cand.db}::${cand.title}`)) continue;

          const ps = scoreParaphraseCandidate(qt, qInfo, cand, idfMap, qInfo.defaultIdf, coherentSourceKeys);
          if (ps && ps.similarity > bestSc) {
            bestSc = ps.similarity;
            const isSelf =
              cand.cat === "My Published Papers" ||
              (surname.length >= 3 && cand.authors.toLowerCase().includes(surname));
            best = {
              matchType: isSelf ? "self" : "paraphrased",
              matchedWords: Math.min(s.wordCount, ps.matchedWords),
              similarity: ps.similarity,
              spans: ps.spans,
              terms: ps.terms,
              db: cand.db,
              title: cand.title,
              authors: cand.authors,
              url: cand.url,
              matchedText: cand.text
            };
          }
        }
        if (best) matches[s.index] = best;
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
            sentences: h.parsed.sentences.slice(0, 350).map(({ toks, ...rest }) => rest)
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

  const DEMO_TEXT = `Probiotics are beneficial live microorganisms that may provide secure management of several diseases, such as diarrhea.

Living helpful microbes known as probiotics offer safe therapeutic control for multiple gastrointestinal ailments like diarrhea, and this study evaluated anti-diarrheal efficacy of dairy bacterial isolates through laboratory assays and animal trials.

In addition, our proposed follow-up investigation at the National Institute of Biotechnology will apply targeted LC-MS metabolomics under strict anaerobic co-culture conditions to characterize how these isolates transform dietary plant glycosides.`;

  $("btn-demo-published").addEventListener("click", () => {
    fullImportedText = null;
    fullImportedWordCount = 0;
    $("doc-title").value = "Verbatim + Paraphrased + Original Benchmark Draft";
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
          `\n\n[... Editor preview capped at ${PREVIEW_CHAR_LIMIT.toLocaleString()} characters for smooth browser scrolling. All ${totalWords.toLocaleString()} words from "${file.name}" are loaded in memory and will be analyzed in full when you click Run Plagiarism & Similarity Scan ...]`;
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

  // ==================== RUN PLAGIARISM & PARAPHRASE SCAN ====================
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
    setStep(8, "Parsing manuscript sentences & stripping bibliography...");
    await yieldToUI();

    const t0 = performance.now();
    try {
      const parsed = await parseDocumentAsync(
        raw,
        $("chk-excl-refs").checked,
        $("chk-excl-quotes").checked,
        (subPct) => setStep(8 + Math.round(subPct * 0.14), `Tokenizing manuscript (${subPct}%)...`)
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
      if ($("chk-online").checked) {
        const { works, byDb } = await queryOnlineDatabases(parsed.sentences, signal, setStep);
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
      setStep(85, `Indexing ${rawCandidatePool.length.toLocaleString()} source sentences & synonym concepts...`);
      await yieldToUI();

      const { matches, totalIndexedCandidates } = await alignDocumentSentences(
        parsed.sentences,
        rawCandidatePool,
        minW,
        surname,
        signal,
        setStep
      );

      parsed.sentences.forEach((s) => { delete s.toks; });

      const srcAgg = new Map();
      Object.values(matches).forEach((m) => {
        const sk = `${m.db}::${m.title}`;
        if (!srcAgg.has(sk)) {
          srcAgg.set(sk, { key: sk, db: m.db, title: m.title, authors: m.authors, url: m.url, words: 0 });
        }
        srcAgg.get(sk).words += m.matchedWords;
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
      });

      let exW = 0;
      let paW = 0;
      let seW = 0;
      Object.values(matches).forEach((m) => {
        if (m.matchType === "exact") exW += m.matchedWords;
        else if (m.matchType === "self") seW += m.matchedWords;
        else paW += m.matchedWords;
      });

      const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
      const report = {
        id: Date.now().toString(36),
        title: $("doc-title").value.trim() || "Untitled Manuscript",
        createdAt: new Date().toISOString(),
        parsed,
        matches,
        sources,
        onlineWorksCount,
        dbSummary,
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
      setStep(99, "Rendering annotated manuscript...");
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

  // ==================== FAST BATCHED REPORT RENDERER ====================
  async function renderReport(r) {
    $("results-section").classList.add("visible");
    activeSelectedSpan = null;
    sentenceByIdx = new Map();
    r.parsed.sentences.forEach((s) => sentenceByIdx.set(s.index, s));

    const dbText = Object.entries(r.dbSummary || {})
      .map(([k, v]) => `${k}: ${v}`)
      .join(" · ");

    $("coverage-banner").innerHTML = `
      <span>
        <strong>Search Coverage Verified:</strong> Analyzed <strong>${r.parsed.bodyWords.toLocaleString()}</strong> words against
        <strong>${r.totalCandidates.toLocaleString()}</strong> source sentences
        (${r.onlineWorksCount} online records${dbText ? " — " + esc(dbText) : ""}, ${corpus.length} local corpus docs)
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

    $("kpi-ext-sub").textContent = `External: ${r.extPct}% · Self-Overlap: ${r.selfPct}%`;
    $("kpi-exact").textContent = `${r.exactPct}%`;
    $("kpi-para").textContent = `${r.paraPct}%`;
    $("kpi-src-count").textContent = String(r.sources.length);

    $("report-doc-title").textContent = r.title;
    const refNote = r.parsed.excludedRefs ? ` · ${r.parsed.excludedRefs} bibliography items excluded` : "";
    $("report-doc-meta").textContent = `${r.parsed.bodyWords.toLocaleString()} body words analyzed${refNote} · Badges: [1] Exact, [1·M] Patchwritten, [1·P] Paraphrased`;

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
        } else {
          const cIdx = ((m.num - 1) % 6) + 1;
          const modeTag =
            m.matchType === "paraphrased"
              ? "P"
              : m.matchType === "patchwritten"
              ? "M"
              : "";
          let h = "";
          let cur = 0;
          for (let k = 0; k < m.spans.length; k++) {
            const sl = m.spans[k];
            if (sl.char_start > cur) h += esc(s.text.slice(cur, sl.char_start));
            const b = k === 0 ? `<span class="src-badge src-b${cIdx}">[${m.num}${modeTag ? "·" + modeTag : ""}]</span>` : "";
            h += `<span class="src-hl src-c${cIdx}">${b}${esc(s.text.slice(sl.char_start, sl.char_end))}</span>`;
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

    const srcPane = $("matched-sources-pane");
    if (!r.sources.length) {
      srcPane.innerHTML = "No verbatim, patchwritten, or paraphrased matches detected.";
    } else {
      srcPane.innerHTML = r.sources
        .map((src) => {
          const cIdx = ((src.num - 1) % 6) + 1;
          const titleHtml = src.url
            ? `<a href="${esc(src.url)}" target="_blank" rel="noopener" class="ext-link" onclick="event.stopPropagation()">${esc(src.title)} &nearr;</a>`
            : `<strong>${esc(src.title)}</strong>`;
          return `
            <div class="source-row" data-srcnum="${src.num}">
              <div>
                <div><span class="src-badge src-b${cIdx}">[${src.num}]</span> ${titleHtml}</div>
                <div style="font-size: 0.74rem; color: var(--ink-muted); margin-top: 0.18rem;">
                  ${esc(src.db)}${src.authors ? " · " + esc(src.authors) : ""} · ${src.words.toLocaleString()} matched words
                </div>
              </div>
              <span class="mono-pill">${src.pct}%</span>
            </div>
          `;
        })
        .join("");

      srcPane.querySelectorAll("[data-srcnum]").forEach((row) => {
        row.addEventListener("click", () => {
          const num = Number(row.dataset.srcnum);
          const firstSent = r.parsed.sentences.find((s) => r.matches[s.index]?.num === num);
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
        <div class="diff-box">${esc(s.text)}</div>
        <div style="margin-top: 0.6rem; color: var(--status-clean-ink); font-weight: 600;">
          No matching source text detected for this sentence.
        </div>
      `;
      return;
    }

    const cIdx = ((m.num - 1) % 6) + 1;
    const typeLabel =
      m.matchType === "exact"
        ? "Exact / Verbatim Match"
        : m.matchType === "patchwritten"
        ? "Patchwritten (Synonym-Substituted Span)"
        : m.matchType === "self"
        ? "Self-Overlap"
        : "Paraphrased Match (Concept & Clause Rewrite)";

    const linkHtml = m.url
      ? `<a href="${esc(m.url)}" target="_blank" rel="noopener" class="ext-link">${esc(m.title)} &nearr;</a>`
      : `<strong style="color: var(--ink-primary);">${esc(m.title)}</strong>`;

    $("inspector-pane").innerHTML = `
      <div style="display: flex; justify-content: space-between; align-items: center;">
        <span><span class="src-badge src-b${cIdx}">[${m.num}]</span> <strong style="color: var(--ink-primary);">${typeLabel}</strong></span>
        <span class="mono-pill">${Math.round(m.similarity * 100)}% (${m.matchedWords} words)</span>
      </div>
      <div style="margin-top: 0.5rem;">${linkHtml}</div>
      <div style="font-size: 0.75rem; color: var(--ink-muted); margin-top: 0.12rem;">
        ${esc(m.db)}${m.authors ? " · " + esc(m.authors) : ""}
      </div>
      <div style="margin-top: 0.65rem; font-size: 0.72rem; font-weight: 700; text-transform: uppercase;">Submitted Sentence</div>
      <div class="diff-box" style="color: var(--ink-primary);">${markTerms(s.text, m.terms)}</div>
      <div style="margin-top: 0.55rem; font-size: 0.72rem; font-weight: 700; text-transform: uppercase;">Matched Source Passage</div>
      <div class="diff-box" style="color: var(--ink-primary);">${markTerms(m.matchedText, m.terms)}</div>
    `;
  }

  $("btn-print-pdf").addEventListener("click", () => window.print());

  $("btn-export-html").addEventListener("click", () => {
    if (!currentReport) return;
    const r = currentReport;
    const srcRows = r.sources
      .map(
        (s) =>
          `<tr><td><strong>[${s.num}]</strong></td><td>${
            s.url ? `<a href="${esc(s.url)}">${esc(s.title)}</a>` : esc(s.title)
          }</td><td>${esc(s.db)}</td><td>${s.words.toLocaleString()}</td><td><strong>${s.pct}%</strong></td></tr>`
      )
      .join("") || "<tr><td colspan='5'>No matched sources.</td></tr>";

    const bodyHtml = $("annotated-body").innerHTML;
    const standalone = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>VeriScient Similarity Report — ${esc(r.title)}</title>
    <style>body{font-family:Georgia,serif;max-width:920px;margin:32px auto;padding:0 24px;line-height:1.75;color:#16222f;background:#faf9f5}
    h1,h2,table,.kpis{font-family:system-ui,-apple-system,sans-serif}.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:18px 0 24px}
    .kpi{background:#fff;border:1px solid #dde3ea;border-radius:8px;padding:12px 14px}.kpi b{font-size:22px;display:block}
    table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #dde3ea;font-size:13.5px;margin-bottom:24px}
    th,td{padding:9px 11px;border-bottom:1px solid #eef2f6;text-align:left}th{background:#f1f5f9;font-size:11.5px;text-transform:uppercase}
    .sheet{background:#fff;border:1px solid #dde3ea;border-radius:8px;padding:24px 28px}
    .src-badge{font-family:monospace;font-size:11px;font-weight:700;padding:1px 4px;border-radius:3px;color:#fff;background:#b91c1c;margin-right:3px}
    .src-hl{background:#fee2e2;border-bottom:2px solid #b91c1c;padding:1px 2px;border-radius:3px}</style></head>
    <body><h1>VeriScient Originality &amp; Similarity Report</h1>
    <p style="font-family:sans-serif;color:#596777;font-size:13.5px"><strong>Document:</strong> ${esc(r.title)} &bull; <strong>Body Words:</strong> ${r.parsed.bodyWords.toLocaleString()} &bull; <strong>Generated:</strong> ${new Date().toLocaleString()}</p>
    <div class="kpis">
      <div class="kpi"><small>Similarity Index</small><b>${r.overallPct}%</b></div>
      <div class="kpi"><small>Exact / Verbatim</small><b>${r.exactPct}%</b></div>
      <div class="kpi"><small>Patchwritten / Paraphrased</small><b>${r.paraPct}%</b></div>
      <div class="kpi"><small>Self-Overlap</small><b>${r.selfPct}%</b></div>
    </div>
    <h2>Primary Matched Sources</h2>
    <table><thead><tr><th>#</th><th>Source</th><th>Database</th><th>Words</th><th>Share</th></tr></thead><tbody>${srcRows}</tbody></table>
    <h2>Annotated Manuscript</h2><div class="sheet">${bodyHtml}</div></body></html>`;

    const blob = new Blob([standalone], { type: "text/html;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `VeriScient_Report_${r.title.replace(/[^a-z0-9]+/gi, "_").slice(0, 40)}.html`;
    a.click();
  });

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
                exs.push({ a: sa.text, b: m.matchedText, sim: Math.round(m.similarity * 100), type: m.matchType });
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
                  : `<div style="font-size:0.82rem;color:var(--status-clean-ink)">No shared or paraphrased passages detected.</div>`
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
