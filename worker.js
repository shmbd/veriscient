/* ==========================================================================
   VeriScient Cloudflare Worker — Sanctioned Open-Access Full-Text Hydrator (v4.5)
   - Serves static assets at zero overhead via env.ASSETS
   - Provides POST /api/oa-fulltext to read public Open-Access JATS XML, BioC JSON,
     publisher/repository OA HTML, and OA PDF streams without browser CORS blocks
   - Strictly SSRF-safe & respects standard HTTP status codes / bot boundaries
   ========================================================================== */

const MAX_BYTES_TEXT = 6 * 1024 * 1024; // 6 MB max HTML/XML/JSON
const MAX_BYTES_PDF = 14 * 1024 * 1024; // 14 MB max Open-Access PDF
const UA = "VeriScient-OpenAccess-Reader/4.5 (Academic Similarity Suite; mailto:support@veriscient.org)";

function isSafePublicHttpUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || "").trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const h = u.hostname.toLowerCase();
    if (
      !h ||
      h === "localhost" ||
      h.endsWith(".local") ||
      h.endsWith(".internal") ||
      h.endsWith(".arpa") ||
      h === "[::1]" ||
      /^127\./.test(h) ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^169\.254\./.test(h) ||
      /^0\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch (_) {
    return false;
  }
}

function decodeEntities(str) {
  return String(str || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&ndash;|&#8211;/gi, "-")
    .replace(/&mdash;|&#8212;/gi, " - ")
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return code > 31 && code < 0x10ffff ? String.fromCodePoint(code) : " ";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = parseInt(dec, 10);
      return code > 31 && code < 0x10ffff ? String.fromCodePoint(code) : " ";
    });
}

function cleanTextFragment(raw) {
  return decodeEntities(
    String(raw || "")
      .replace(/<(?:sup|sub)\b[^>]*>[\s\S]*?<\/(?:sup|sub)>/gi, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();
}

function countWords(s) {
  if (!s) return 0;
  const m = s.trim().split(/\s+/);
  return m[0] ? m.length : 0;
}

function isAntiBotOrGateHtml(html) {
  const head = html.slice(0, 16000);
  if (/<title>\s*(?:Just a moment|Attention Required|Access Denied|Security Check|Verify you are human)/i.test(head)) {
    return true;
  }
  if (/cf-browser-verification|cf-turnstile|challenges\.cloudflare\.com|g-recaptcha|hcaptcha\.com/i.test(head) && html.length < 45000) {
    return true;
  }
  return false;
}

function isReferenceHeadingText(txt) {
  return /^(?:\d+\.?\s*)?(?:references|bibliography|literature\s+cited|works\s+cited|acknowledg(?:e)?ments|conflict\s+of\s+interest|author\s+contributions|funding|supplementary\s+materials?)\s*$/i.test(
    txt.trim()
  );
}

function extractJatsXmlParagraphs(xml) {
  if (!xml || /does not allow downloading of the full text in XML form/i.test(xml)) {
    return [];
  }
  // Prefer <body>...</body> when present so <front> metadata and <back>/<ref-list> bibliography are excluded cleanly
  const bodyMatch = xml.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
  let target = bodyMatch ? bodyMatch[1] : xml;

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
    const cleaned = cleanTextFragment(m[1]);
    if (countWords(cleaned) >= 7) {
      paras.push(cleaned);
      if (paras.length >= 650) break;
    }
  }
  return paras;
}

function extractBioCJsonParagraphs(biocData) {
  const docs = Array.isArray(biocData) ? biocData : biocData?.documents ? [biocData] : [];
  const paras = [];
  const skipSections = new Set(["REF", "ACK_FUND", "COMP_INT", "AUTH_CONT", "SUPPL", "ABBR"]);

  for (const wrapper of docs) {
    const docList = wrapper?.documents || [];
    for (const doc of docList) {
      for (const passage of doc?.passages || []) {
        const secType = String(passage?.infons?.section_type || "").toUpperCase();
        const type = String(passage?.infons?.type || "").toLowerCase();
        if (skipSections.has(secType) || type.includes("ref") || type.includes("footnote")) continue;
        const txt = String(passage?.text || "").replace(/\s+/g, " ").trim();
        if (countWords(txt) >= 7) {
          paras.push(txt);
          if (paras.length >= 650) return paras;
        }
      }
    }
  }
  return paras;
}

function extractHtmlArticleAndPdfMeta(html, baseUrl) {
  let metaPdfUrl = "";
  const metaMatch =
    html.match(/<meta\b[^>]*name=["']citation_pdf_url["'][^>]*content=["']([^"']+)["']/i) ||
    html.match(/<meta\b[^>]*content=["']([^"']+)["'][^>]*name=["']citation_pdf_url["']/i);
  if (metaMatch && metaMatch[1]) {
    try {
      const resolved = new URL(decodeEntities(metaMatch[1].trim()), baseUrl).href;
      if (isSafePublicHttpUrl(resolved)) metaPdfUrl = resolved;
    } catch (_) {}
  }

  let cleaned = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(?:script|style|noscript|svg|nav|header|footer|aside|form|button|iframe)\b[^>]*>[\s\S]*?<\/(?:script|style|noscript|svg|nav|header|footer|aside|form|button|iframe)>/gi, " ")
    .replace(/<(?:section|div)\b[^>]*(?:id|class)=["'][^"']*(?:reference|bibliograph|citation-list|footnotes|acknowl|supplement|cookie|banner|related-articles)[^"']*["'][^>]*>[\s\S]*?<\/(?:section|div)>/gi, " ");

  // Focus on <article> or <main> when available
  const articleMatch = cleaned.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i) || cleaned.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  if (articleMatch && articleMatch[1].length > 1200) {
    cleaned = articleMatch[1];
  }

  const paras = [];
  const blockRe = /<(h[1-4]|p)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m;
  while ((m = blockRe.exec(cleaned)) !== null) {
    const tag = m[1].toLowerCase();
    const txt = cleanTextFragment(m[2]);
    if (!txt) continue;

    if (tag.startsWith("h") && isReferenceHeadingText(txt) && paras.length >= 4) {
      break; // Reached References / Bibliography section at end of article
    }
    if (tag === "p" && countWords(txt) >= 8) {
      // Skip boilerplate copyright / cookie / license notices
      if (/^(?:©|copyright\s+\d{4}|this\s+is\s+an\s+open[\s-]access\s+article\s+distributed|all\s+rights\s+reserved|we\s+use\s+cookies)/i.test(txt)) {
        continue;
      }
      paras.push(txt);
      if (paras.length >= 650) break;
    }
  }

  return { paras, metaPdfUrl };
}

async function fetchTimed(url, timeoutMs = 8500, accept = "text/xml, application/xml, text/html, application/json, application/pdf;q=0.9, */*;q=0.5") {
  if (!isSafePublicHttpUrl(url)) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: ctrl.signal,
      headers: {
        "User-Agent": UA,
        Accept: accept
      }
    });
    return res;
  } catch (_) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function readBoundedText(res, maxBytes = MAX_BYTES_TEXT) {
  const cl = Number(res.headers.get("content-length") || "0");
  if (cl > maxBytes) return null;
  const buf = await res.arrayBuffer();
  if (buf.byteLength > maxBytes) return null;
  return new TextDecoder("utf-8", { fatal: false }).decode(buf);
}

function jsonResponse(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store"
    }
  });
}

async function tryPmcHydration(cleanPmc) {
  // 1. Europe PMC Open-Access fullTextXML
  const epmcRes = await fetchTimed(
    `https://www.ebi.ac.uk/europepmc/webservices/rest/PMC${cleanPmc}/fullTextXML`,
    7500,
    "application/xml, text/xml"
  );
  if (epmcRes && epmcRes.ok) {
    const xml = await readBoundedText(epmcRes);
    const paras = extractJatsXmlParagraphs(xml);
    if (paras.length >= 4) {
      return { ok: true, kind: "text", sourceUrl: `https://pmc.ncbi.nlm.nih.gov/articles/PMC${cleanPmc}/`, paragraphs: paras };
    }
  }

  // 2. NCBI BioC Open-Access JSON (official structured OA body sections)
  const biocRes = await fetchTimed(
    `https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/pmcoa.cgi/BioC_json/PMC${cleanPmc}/unicode`,
    7500,
    "application/json"
  );
  if (biocRes && biocRes.ok) {
    try {
      const txt = await readBoundedText(biocRes);
      const trimmed = txt ? txt.trim() : "";
      if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
        const paras = extractBioCJsonParagraphs(JSON.parse(trimmed));
        if (paras.length >= 4) {
          return { ok: true, kind: "text", sourceUrl: `https://pmc.ncbi.nlm.nih.gov/articles/PMC${cleanPmc}/`, paragraphs: paras };
        }
      }
    } catch (_) {}
  }

  // 3. NCBI efetch?db=pmc XML
  const ncbiRes = await fetchTimed(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=${cleanPmc}&retmode=xml`,
    8000,
    "application/xml, text/xml"
  );
  if (ncbiRes && ncbiRes.ok) {
    const xml = await readBoundedText(ncbiRes);
    const paras = extractJatsXmlParagraphs(xml);
    if (paras.length >= 4) {
      return { ok: true, kind: "text", sourceUrl: `https://pmc.ncbi.nlm.nih.gov/articles/PMC${cleanPmc}/`, paragraphs: paras };
    }
  }

  return null;
}

async function handleOaFulltext(request) {
  if (request.method === "GET") {
    return jsonResponse({ ok: true, service: "VeriScient Open-Access Full-Text Hydrator v4.5" });
  }
  if (request.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405);
  }

  let body = {};
  try {
    body = await request.json();
  } catch (_) {
    return jsonResponse({ ok: false, error: "Invalid JSON payload" }, 400);
  }

  const rawPmc = String(body.pmcid || "").replace(/^.*PMC/i, "").replace(/[^0-9]/g, "");
  const cleanDoi = String(body.doi || "").replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "").trim();
  const cleanArxiv = String(body.arxivId || "")
    .replace(/^https?:\/\/arxiv\.org\/(?:abs|pdf|html)\//i, "")
    .replace(/\.pdf$/i, "")
    .trim();
  const allowPdf = body.allowPdf !== false;
  const candidateUrls = Array.isArray(body.urls) ? body.urls.filter(isSafePublicHttpUrl).slice(0, 8) : [];

  // Step 1: PMCID structured XML / BioC hydration
  if (rawPmc) {
    const pmcHit = await tryPmcHydration(rawPmc);
    if (pmcHit) return jsonResponse(pmcHit);
  }

  // Step 2: Resolve DOI -> Europe PMC PMCID if not already known
  if (!rawPmc && cleanDoi) {
    const doiSearch = await fetchTimed(
      `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent('DOI:"' + cleanDoi + '"')}&resultType=core&pageSize=1&format=json`,
      5500,
      "application/json"
    );
    if (doiSearch && doiSearch.ok) {
      try {
        const d = JSON.parse((await readBoundedText(doiSearch)) || "{}");
        const rec = d?.resultList?.result?.[0];
        if (rec?.pmcid) {
          const resolvedPmc = String(rec.pmcid).replace(/^PMC/i, "").replace(/[^0-9]/g, "");
          if (resolvedPmc) {
            const pmcHit = await tryPmcHydration(resolvedPmc);
            if (pmcHit) return jsonResponse(pmcHit);
          }
        }
        // Also collect Open-Access fullTextUrlList entries from Europe PMC!
        const ftUrls = rec?.fullTextUrlList?.fullTextUrl || [];
        for (const uObj of ftUrls) {
          if (
            (uObj.availabilityCode === "OA" || uObj.availability === "Open access" || uObj.documentStyle === "pdf" || uObj.documentStyle === "html") &&
            isSafePublicHttpUrl(uObj.url) &&
            !candidateUrls.includes(uObj.url)
          ) {
            candidateUrls.push(uObj.url);
          }
        }
      } catch (_) {}
    }
  }

  // Step 3: arXiv HTML (instant full-text paragraphs without PDF overhead!) + arXiv PDF fallback
  if (cleanArxiv) {
    const arxivHtmlUrls = [
      `https://arxiv.org/html/${cleanArxiv}`,
      `https://ar5iv.labs.arxiv.org/html/${cleanArxiv}`
    ];
    for (const aUrl of arxivHtmlUrls) {
      if (!candidateUrls.includes(aUrl)) candidateUrls.unshift(aUrl);
    }
    const arxivPdf = `https://arxiv.org/pdf/${cleanArxiv}.pdf`;
    if (allowPdf && !candidateUrls.includes(arxivPdf)) candidateUrls.push(arxivPdf);
  }

  // Prioritize structured HTML/XML URLs ahead of binary .pdf URLs so text extraction finishes fastest
  const htmlFirst = [];
  const pdfLater = [];
  for (const u of candidateUrls) {
    if (/\.pdf(?:$|\?)|\/pdf\/|content\.openalex\.org\/works\/.*\.pdf/i.test(u)) {
      pdfLater.push(u);
    } else {
      htmlFirst.push(u);
    }
  }
  const orderedUrls = [...htmlFirst, ...(allowPdf ? pdfLater : [])];

  let sawRestrictedStatus = false;
  let bufferedPdfResponse = null;

  for (let i = 0; i < orderedUrls.length && i < 8; i++) {
    const targetUrl = orderedUrls[i];
    if (!isSafePublicHttpUrl(targetUrl)) continue;

    const res = await fetchTimed(targetUrl, 8500);
    if (!res) continue;

    if (res.status === 401 || res.status === 403 || res.status === 451) {
      sawRestrictedStatus = true;
      continue;
    }
    if (!res.ok) continue;

    const ctype = (res.headers.get("content-type") || "").toLowerCase();

    // Case A: PDF binary stream
    if (ctype.includes("application/pdf") || /\.pdf(?:$|\?)/i.test(res.url || targetUrl)) {
      if (!allowPdf) continue;
      const cl = Number(res.headers.get("content-length") || "0");
      if (cl > MAX_BYTES_PDF) continue;
      const buf = await res.arrayBuffer();
      if (buf.byteLength < 512 || buf.byteLength > MAX_BYTES_PDF) continue;
      const magic = new TextDecoder("ascii").decode(buf.slice(0, 5));
      if (magic === "%PDF-") {
        // Return PDF directly if no HTML alternative remains, or keep ready
        if (i >= htmlFirst.length - 1 || !bufferedPdfResponse) {
          return new Response(buf, {
            status: 200,
            headers: {
              "Content-Type": "application/pdf",
              "X-OA-Kind": "pdf",
              "X-OA-Source": encodeURI(res.url || targetUrl),
              "Cache-Control": "no-store"
            }
          });
        }
      }
      continue;
    }

    // Case B: XML / JATS
    if (ctype.includes("xml")) {
      const xml = await readBoundedText(res);
      const paras = extractJatsXmlParagraphs(xml);
      if (paras.length >= 4) {
        return jsonResponse({ ok: true, kind: "text", sourceUrl: res.url || targetUrl, paragraphs: paras });
      }
      continue;
    }

    // Case C: HTML article landing / full-text page
    if (ctype.includes("text/html") || ctype.includes("xhtml")) {
      const html = await readBoundedText(res);
      if (!html) continue;
      if (isAntiBotOrGateHtml(html)) {
        sawRestrictedStatus = true;
        continue;
      }

      // Guard against PDF bytes served with text/html content-type
      if (html.startsWith("%PDF-")) continue;

      const { paras, metaPdfUrl } = extractHtmlArticleAndPdfMeta(html, res.url || targetUrl);
      if (paras.length >= 6) {
        return jsonResponse({ ok: true, kind: "text", sourceUrl: res.url || targetUrl, paragraphs: paras });
      }
      // If landing page only had the abstract (< 6 body paragraphs) and advertised a citation_pdf_url, enqueue it!
      if (allowPdf && metaPdfUrl && !orderedUrls.includes(metaPdfUrl) && orderedUrls.length < 10) {
        orderedUrls.push(metaPdfUrl);
      }
      if (paras.length === 0) {
        sawRestrictedStatus = true;
      }
    }
  }

  return jsonResponse({
    ok: false,
    restricted: sawRestrictedStatus,
    reason: sawRestrictedStatus ? "publisher_restricted" : "no_fulltext_available"
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/oa-fulltext") {
      return handleOaFulltext(request);
    }
    if (env && env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Not Found", { status: 404 });
  }
};
