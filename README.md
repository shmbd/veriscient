# VeriScient — Academic Plagiarism & Source Similarity Suite

Privacy-first, client-side academic plagiarism and source similarity checker built for researchers, thesis supervisors, and manuscript authors.

## Key Capabilities
- **Live Scholarly & Encyclopedic Retrieval:** Queries **NCBI PubMed** (37M+ abstracts), **PubMed Central Full-Text** (`db=pmc` open-access body XML), **Europe PMC**, **CrossRef** (150M+ DOIs), and **Wikipedia** directly from the browser via CORS-enabled public APIs.
- **Word-Span Alignment Engine:** Detects **Exact Verbatim**, **Patchwritten (Mosaic)**, and **Paraphrased** passages using seed-and-extend word-span alignment, Porter-lite stemming, and Unicode typography normalization.
- **Client-Side File Ingestion:** Extracts text locally in the browser from `.pdf` (Mozilla PDF.js), `.docx` (native ZIP/XML `DecompressionStream`), `.txt`, and `.md` files—manuscripts never touch a third-party backend server.
- **Reference Corpus & Peer Batch Check:** Index local reference papers for offline comparison or cross-compare multiple student submissions pairwise.
- **Print-Ready Similarity Report:** Color-coded inline source badges (`[1]`, `[2]`, …), side-by-side passage diff inspector, and A4 PDF/HTML report export.

## Deploy on Cloudflare Pages (Connect to Git)
1. Open [Cloudflare Dashboard](https://dash.cloudflare.com/) → **Compute (Workers & Pages)** → **Create** → **Pages** → **Connect to Git**.
2. Select **`shmbd/veriscient`**.
3. Use these build settings:
   - **Framework preset:** `None`
   - **Build command:** *(leave empty)*
   - **Build output directory:** `/`
4. Click **Save and Deploy**.
