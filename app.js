/* ==========================================================================
   VeriScient — High-Throughput Academic Plagiarism & Source Similarity Engine
   Optimized for Large Multi-Page PDFs (4 MB–50 MB+ Theses & Manuscripts)
   ========================================================================== */

(() => {
  const STOP = new Set([
    "the","a","an","of","in","to","and","for","on","at","by","with","from","as",
    "is","are","was","were","be","been","being","that","this","these","those",
    "it","its","or","but","not","can","could","may","might","would","should",
    "have","has","had","do","does","did","which","who","into","through","during",
    "before","after","between","under","also","however","therefore","thus","whereas","when"
  ]);

  const GENERIC = new Set([
    "however","therefore","moreover","furthermore","although","because","between",
    "through","present","current","various","several","within","during","without",
    "important","different","significant","results","showed","observed","studies","study","analysis"
  ]);

  const ABBR = new Set([
    "et al","e.g","i.e","vs","cf","fig","figs","eq","vol","no","pp","approx",
    "dr","prof","sp","spp","subsp","var","str","viz"
  ]);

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

  // Stem cache avoids re-stemming repeated scientific vocabulary across 50,000+ words
  const stemCache = new Map();
  function stem(w) {
    w = w.toLowerCase();
    if (w.length <= 4) return w;
    const hit = stemCache.get(w);
    if (hit !== undefined) return hit;
    let out = w;
    for (const suf of [
      "izations","ization","ational","abilities","ability","ologies","ology",
      "ations","ation","ments","ment","ities","ity","ances","ance","ences",
      "ence","ingly","ings","ing","ions","ion","ates","ated","ate","ives",
      "ive","ous","ies","ied","ers","er","ed","es","ly","s"
    ]) {
      if (w.endsWith(suf) && w.length - suf.length >= 4) {
        out = w.slice(0, -suf.length);
        break;
      }
    }
    if (stemCache.size > 40000) stemCache.clear();
    stemCache.set(w, out);
    return out;
  }

  // Same-origin Blob Web Worker loader so PDF.js runs off the main UI thread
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

  // ==================== SCIENTIFIC PARSER & NORMALIZER ====================
  function normalizeText(t) {
    return String(t ?? "")
      .replace(/\r\n/g, "\n")
      .replace(/[\u2009\u202f\u00a0]/g, " ")
      .replace(/[\u2010\u2011\u2012\u2013\u2014\u2212]/g, "-")
      .replace(/\ufb01/g, "fi")
      .replace(/\ufb02/g, "fl")
      .trim();
  }

  function tokenizeOffsets(text) {
    const out = [];
    const re = /[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g;
    let m;
    while ((m = re.exec(text)) !== null) {
      const norm = m[0].toLowerCase().replace(/-/g, "");
      if (norm) {
        out.push({
          norm,
          stem: stem(norm),
          start: m.index,
          end: m.index + m[0].length,
          stop: STOP.has(norm)
        });
      }
    }
    return out;
  }

  // Fast non-backtracking sentence splitter safe on 100+ page PDFs and tables
  function splitSentences(para) {
    const clean = normalizeText(para);
    if (!clean) return [];

    // Guard against huge unpunctuated PDF table blocks by chunking at 3,500 chars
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
    // Skip table-of-contents dot leaders ("Introduction ............ 12")
    if (/\.{5,}\s*\d*$/.test(t)) return true;
    // Skip standalone page numbers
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
        // Yield on every page so heavy vector-graphic / genome-plot pages never freeze the browser
        await yieldToUI();

        const page = await pdf.getPage(pageNum);
        const content = await page.getTextContent({ normalizeWhitespace: true });
        let lastY = null;
        const lines = [];
        let currentLine = [];

        const items = content.items || [];
        // Dense two-column journal pages have ~800-1,800 items; >6,000 items on 1 page indicates vector plot/genome map labels
        const itemLimit = Math.min(items.length, 6000);
        for (let idx = 0; idx < itemLimit; idx++) {
          if (idx > 0 && idx % 2000 === 0) await yieldToUI();
          const item = items[idx];
          const str = item.str || "";
          if (!str.trim() && !currentLine.length) continue;
          // Skip isolated 1-2 digit axis ticks when vector item count is huge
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

  // ==================== PRE-TOKENIZED INVERTED-INDEX ALIGNER ====================
  function prepareCandidate(rawCand) {
    const toks = rawCand.toks || tokenizeOffsets(rawCand.text);
    const bg = new Map();
    for (let j = 0; j < toks.length - 1; j++) {
      if (toks[j].stop && toks[j + 1].stop) continue;
      const k = `${toks[j].stem}|${toks[j + 1].stem}`;
      let arr = bg.get(k);
      if (!arr) {
        arr = [];
        bg.set(k, arr);
      }
      if (arr.length < 8) arr.push(j);
    }

    const stems = [];
    const seenStems = new Set();
    for (let j = 0; j < toks.length; j++) {
      const t = toks[j];
      if (!t.stop && t.stem.length >= 4 && !seenStems.has(t.stem)) {
        seenStems.add(t.stem);
        stems.push(t.stem);
      }
    }

    return {
      ...rawCand,
      toks,
      bg,
      stems,
      stemCount: stems.length
    };
  }

  function buildInvertedCandidateIndex(rawPool) {
    const pool = new Array(rawPool.length);
    const bigramInverted = new Map();
    const stemInverted = new Map();

    for (let idx = 0; idx < rawPool.length; idx++) {
      const c = prepareCandidate(rawPool[idx]);
      pool[idx] = c;

      for (const k of c.bg.keys()) {
        let list = bigramInverted.get(k);
        if (!list) {
          list = [];
          bigramInverted.set(k, list);
        }
        list.push(idx);
      }

      for (let s = 0; s < c.stems.length; s++) {
        const st = c.stems[s];
        let list = stemInverted.get(st);
        if (!list) {
          list = [];
          stemInverted.set(st, list);
        }
        list.push(idx);
      }
    }

    return { pool, bigramInverted, stemInverted };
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
      const js = bg.get(`${qt[i].stem}|${qt[i + 1].stem}`);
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
          if (qt[qi].norm === st[sj].norm) {
            mp.push(qi); ep.push(qi); qi++; sj++; misses = 0;
          } else if (qt[qi].stem === st[sj].stem && qt[qi].stem.length >= 4) {
            mp.push(qi); qi++; sj++; misses = 0;
          } else {
            let bridged = false;
            for (const dq of [1, 2]) {
              for (const ds of [0, 1, 2]) {
                if (qi + dq < qt.length && sj + ds < st.length && qt[qi + dq].stem === st[sj + ds].stem) {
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
      if (cov[k] && !qt[k].stop && qt[k].norm.length >= 4) termSet.add(qt[k].norm);
    }

    return {
      matchType: totEx / Math.max(tot, 1) >= 0.76 && totEx >= minWords ? "exact" : "patchwritten",
      matchedWords: tot,
      similarity: Math.min(1.0, coverage),
      spans,
      terms: Array.from(termSet)
    };
  }

  // ==================== DISTRIBUTED SEARCH PLAN FOR SHORT & LONG DOCUMENTS ====================
  function buildSearchPlan(sentences) {
    const eligible = sentences.filter((s) => {
      if (s.wordCount < 7) return false;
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
    const scored = [];
    const seenK = new Set();

    const phraseStep = Math.max(1, Math.floor(sampled.length / 6));
    for (let idx = 0; idx < sampled.length && phrases.length < 5; idx += phraseStep) {
      const words = sampled[idx].text.match(/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g) || [];
      if (words.length >= 6) {
        const p1 = words.slice(0, 6).join(" ");
        if (!seenP.has(p1.toLowerCase())) {
          seenP.add(p1.toLowerCase());
          phrases.push(p1);
        }
      }
    }

    sampled.forEach((s) => {
      const words = s.text.match(/[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*/g) || [];
      if (words.length < 6) return;
      const content = words.filter((w) => w.length >= 4 && !GENERIC.has(w.toLowerCase()) && !STOP.has(w.toLowerCase()));
      if (content.length < 3) return;
      const entities = (s.text.slice(1).match(/\b[A-Z][A-Za-z0-9\-]{2,}\b/g) || []).length;
      const sc = content.filter((w) => w.length >= 7).length * 1.4 + entities * 1.8 + Math.min(words.length, 25) * 0.12;
      const kk = content.slice(0, 3).join(" ").toLowerCase();

      if (kk && !seenK.has(kk)) {
        seenK.add(kk);
        scored.push({
          sc,
          keywords: content.slice(0, 6).join(" "),
          natural: words.slice(0, 10).join(" ")
        });
      }
    });

    scored.sort((a, b) => b.sc - a.sc);
    return { phrases: phrases.slice(0, 5), topQueries: scored.slice(0, 5) };
  }

  function stripHtml(s) {
    return String(s ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  }

  async function queryOnlineDatabases(sentences, signal, onStep) {
    const plan = buildSearchPlan(sentences);
    const allWorks = [];
    const byDb = {};
    const countWork = (dbName) => { byDb[dbName] = (byDb[dbName] || 0) + 1; };

    onStep(28, "Querying Europe PMC, CrossRef & Wikipedia...");
    const parallel = [];

    for (const q of plan.topQueries) {
      parallel.push((async () => {
        try {
          const r = await fetch(
            `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(q.keywords)}&resultType=core&pageSize=5&format=json`,
            { signal }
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

      parallel.push((async () => {
        try {
          const r = await fetch(
            `https://api.crossref.org/works?query=${encodeURIComponent(q.natural)}&rows=4&select=DOI,title,abstract,author,URL`,
            { signal }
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

      parallel.push((async () => {
        try {
          const sr = await fetch(
            `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q.natural)}&srlimit=2&format=json&origin=*`,
            { signal }
          );
          if (sr.ok) {
            const sd = await sr.json();
            const titles = (sd?.query?.search || []).map((h) => h.title).filter(Boolean).slice(0, 2);
            if (titles.length) {
              const er = await fetch(
                `https://en.wikipedia.org/w/api.php?action=query&prop=extracts&explaintext=1&titles=${encodeURIComponent(titles.join("|"))}&format=json&origin=*`,
                { signal }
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

    onStep(54, "Searching NCBI PubMed (37M abstracts)...");
    const pmids = new Set();
    for (const q of plan.topQueries.slice(0, 3)) {
      if (signal.aborted) throw new Error("Scan cancelled.");
      try {
        await sleep(340);
        const r = await fetch(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pubmed&term=${encodeURIComponent(q.keywords)}&retmax=4&retmode=json`,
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
        await sleep(340);
        const ef = await fetch(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=${Array.from(pmids).slice(0, 10).join(",")}&retmode=xml`,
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
    for (const ph of plan.phrases.slice(0, 4)) {
      if (signal.aborted) throw new Error("Scan cancelled.");
      try {
        await sleep(340);
        const r = await fetch(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=pmc&term=${encodeURIComponent('"' + ph + '"')}&retmax=2&retmode=json`,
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
        await sleep(340);
        const ef = await fetch(
          `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=${Array.from(pmcids).slice(0, 5).join(",")}&retmode=xml`,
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
              .slice(0, 75);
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

  const DEMO_TEXT = `Probiotics are beneficial live microorganisms that may provide secure management of several diseases, such as diarrhea. The current research aims to assess the antidiarrheal activity of potential probiotics by utilizing in vitro and in vivo approaches. Bacterial strains were isolated from dairy products and screened for probiotic characterization, with four strains, viz., Weissella confusa (ProY 5.1), Enterococcus lactis (ProY 5.3), Leuconostoc lactis (RM 2.1), and Bacillus subtilis (ProY 11.3), selected based on in vitro approaches.

In addition, our proposed follow-up investigation at the National Institute of Biotechnology will apply targeted LC-MS metabolomics under strict anaerobic co-culture conditions to characterize how these isolates transform dietary plant glycosides.`;

  $("btn-demo-published").addEventListener("click", () => {
    fullImportedText = null;
    fullImportedWordCount = 0;
    $("doc-title").value = "Probiotic Antidiarrheal & Metabolomics Draft";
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

  // ==================== RUN PLAGIARISM SCAN (ASYNC & INVERTED-INDEX ACCELERATED) ====================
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
      setStep(86, `Indexing ${rawCandidatePool.length.toLocaleString()} candidate sentences...`);
      await yieldToUI();

      const { pool, bigramInverted, stemInverted } = buildInvertedCandidateIndex(rawCandidatePool);
      const stemHitsScratch = new Uint16Array(pool.length);
      const touchedStems = [];
      const bigramCandSet = new Set();

      const matches = {};
      const srcAgg = new Map();
      const totalSents = parsed.sentences.length;

      for (let sPos = 0; sPos < totalSents; sPos++) {
        if (sPos > 0 && sPos % 45 === 0) {
          if (signal.aborted) throw new Error("Scan cancelled.");
          const pct = 87 + Math.round((sPos / Math.max(totalSents, 1)) * 11);
          setStep(pct, `Aligning sentence ${sPos.toLocaleString()} of ${totalSents.toLocaleString()}...`);
          await yieldToUI();
        }

        const s = parsed.sentences[sPos];
        if (s.wordCount < minW) continue;
        const qt = s.toks || tokenizeOffsets(s.text);
        if (qt.length < minW) continue;

        bigramCandSet.clear();
        for (let i = 0; i < qt.length - 1; i++) {
          if (qt[i].stop && qt[i + 1].stop) continue;
          const list = bigramInverted.get(`${qt[i].stem}|${qt[i + 1].stem}`);
          if (list) {
            for (let k = 0; k < list.length; k++) bigramCandSet.add(list[k]);
          }
        }

        let best = null;
        let bestSc = 0;

        for (const cIdx of bigramCandSet) {
          const cand = pool[cIdx];
          const al = alignPrepared(s.text, qt, cand, minW);
          if (al) {
            const sc = al.similarity + (al.matchType === "exact" ? 0.12 : 0.04);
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

        if (!best || bestSc < 0.72) {
          const qContentToks = [];
          const qUniqueStems = new Set();
          for (let i = 0; i < qt.length; i++) {
            if (!qt[i].stop && qt[i].stem.length >= 4) {
              qContentToks.push(qt[i]);
              qUniqueStems.add(qt[i].stem);
            }
          }

          if (qUniqueStems.size >= 5) {
            touchedStems.length = 0;
            for (const st of qUniqueStems) {
              const list = stemInverted.get(st);
              if (list) {
                for (let k = 0; k < list.length; k++) {
                  const cIdx = list[k];
                  if (stemHitsScratch[cIdx] === 0) touchedStems.push(cIdx);
                  stemHitsScratch[cIdx]++;
                }
              }
            }

            for (let k = 0; k < touchedStems.length; k++) {
              const cIdx = touchedStems[k];
              const sharedCount = stemHitsScratch[cIdx];
              stemHitsScratch[cIdx] = 0;
              if (sharedCount < 5) continue;

              const cand = pool[cIdx];
              const unionSize = qUniqueStems.size + cand.stemCount - sharedCount;
              const score = 0.58 * (sharedCount / qContentToks.length) + 0.42 * (sharedCount / Math.max(unionSize, 1));
              if (score >= 0.55 && score > bestSc) {
                bestSc = score;
                const candStemSet = new Set(cand.stems);
                const terms = Array.from(new Set(qContentToks.filter((t) => candStemSet.has(t.stem)).map((t) => t.norm)));
                const isSelf =
                  cand.cat === "My Published Papers" ||
                  (surname.length >= 3 && cand.authors.toLowerCase().includes(surname));
                best = {
                  matchType: isSelf ? "self" : "paraphrased",
                  matchedWords: Math.max(minW, Math.round(s.wordCount * 0.8)),
                  similarity: score,
                  spans: [{ char_start: 0, char_end: s.text.length }],
                  terms,
                  db: cand.db,
                  title: cand.title,
                  authors: cand.authors,
                  url: cand.url,
                  matchedText: cand.text
                };
              }
            }
          }
        }

        if (best) {
          matches[s.index] = best;
          const sk = `${best.db}::${best.title}`;
          if (!srcAgg.has(sk)) {
            srcAgg.set(sk, { key: sk, db: best.db, title: best.title, authors: best.authors, url: best.url, words: 0 });
          }
          srcAgg.get(sk).words += best.matchedWords;
        }
      }

      parsed.sentences.forEach((s) => { delete s.toks; });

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
        totalCandidates: pool.length,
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
    $("report-doc-meta").textContent = `${r.parsed.bodyWords.toLocaleString()} body words analyzed${refNote} · Click any numbered highlight [1], [2]... to compare side-by-side`;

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
          let h = "";
          let cur = 0;
          for (let k = 0; k < m.spans.length; k++) {
            const sl = m.spans[k];
            if (sl.char_start > cur) h += esc(s.text.slice(cur, sl.char_start));
            const b = k === 0 ? `<span class="src-badge src-b${cIdx}">[${m.num}]</span>` : "";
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
      if (t.length < 4) return;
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
        ? "Patchwritten Copy"
        : m.matchType === "self"
        ? "Self-Overlap"
        : "Paraphrased Match";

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
          const { pool, bigramInverted } = buildInvertedCandidateIndex(docs[j].sents.map((sb) => ({ text: sb.text, toks: sb.toks })));
          let mw = 0;
          const exs = [];
          for (let aIdx = 0; aIdx < docs[i].sents.length; aIdx++) {
            if (aIdx > 0 && aIdx % 60 === 0) await yieldToUI();
            const sa = docs[i].sents[aIdx];
            const qt = sa.toks || tokenizeOffsets(sa.text);
            const cSet = new Set();
            for (let k = 0; k < qt.length - 1; k++) {
              if (qt[k].stop && qt[k + 1].stop) continue;
              const hit = bigramInverted.get(`${qt[k].stem}|${qt[k + 1].stem}`);
              if (hit) hit.forEach((id) => cSet.add(id));
            }
            let best = null;
            for (const cIdx of cSet) {
              const al = alignPrepared(sa.text, qt, pool[cIdx], 6);
              if (al && (!best || al.similarity > best.similarity)) best = { ...al, bText: pool[cIdx].text };
            }
            if (best) {
              mw += best.matchedWords;
              if (exs.length < 5) exs.push({ a: sa.text, b: best.bText, sim: Math.round(best.similarity * 100) });
            }
          }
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
                    <div style="font-family:var(--font-sans);font-size:0.73rem;color:var(--ink-muted)">${ex.sim}% overlap</div>
                    <div><strong>${esc(docs[i].name)}:</strong> ${esc(ex.a)}</div>
                    <div style="margin-top:0.25rem"><strong>${esc(docs[j].name)}:</strong> ${esc(ex.b)}</div>
                  </div>`
                      )
                      .join("")
                  : `<div style="font-size:0.82rem;color:var(--status-clean-ink)">No shared passages detected.</div>`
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
