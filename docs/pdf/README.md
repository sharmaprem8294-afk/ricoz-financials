# Ricoz Finance — documentation (PDF)

Two straight-talking guides to the demo, generated from the code and the running application.

| Document                                                                 | Audience                                   | What it covers                                                                                                                                                                                                                                               |
| ------------------------------------------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [Ricoz-Finance-User-Guide.pdf](Ricoz-Finance-User-Guide.pdf)             | Finance users, reviewers, demo visitors    | Sign-in and roles, the dashboard, entities, the three-step import, adjustments, the five reports, exports and printing, people and audit, limits, troubleshooting                                                                                            |
| [Ricoz-Finance-Programmer-Guide.pdf](Ricoz-Finance-Programmer-Guide.pdf) | Engineers inheriting or extending the code | Stack and layout, runtime topology, data model and indexes, the financial engine and invariants, the import pipeline, the full API surface, frontend architecture, security posture, tests and CI, configuration and deployment, known gaps, practical traps |

Both are 9 pages, A4, with a page-numbered footer, and contain no credentials or personal data.

## Regenerating

The sources are plain HTML with print CSS, so the PDFs can be rebuilt with any
Chromium-based browser (no `pandoc`, LaTeX, or Python packages needed):

```sh
# from the repository root, where playwright is installed
node -e '
const {chromium}=require("playwright");
(async()=>{
  const b=await chromium.launch();
  for(const n of ["User","Programmer"]){
    const p=await b.newPage();
    await p.goto(`file://${process.cwd()}/docs/pdf/${n.toLowerCase()}-guide.source.html`);
    await p.emulateMedia({media:"print"});
    await p.pdf({path:`docs/pdf/Ricoz-Finance-${n}-Guide.pdf`,format:"A4",printBackground:true,
      margin:{top:"16mm",bottom:"16mm",left:"14mm",right:"14mm"},displayHeaderFooter:false});
    await p.close();
  }
  await b.close();
})();'
```

Or simply open a `*.source.html` file in a browser and choose **Print → Save as PDF**
with A4 paper, default margins, and "Background graphics" enabled.

Screenshots in [screens/](screens/) were captured from the running app with Playwright.

## Keeping the documents honest

The guides were written against the current code, not the README:

- the adjustment form validates debits and credits on the server, with no client-side balance indicator;
- `npm run dev` crashes when `apps/api/.env` does not exist, because the API is started with `--watch` and `--env-file-if-exists`;
- report table search affects printing but not CSV/Excel exports;
- `DEMO_MODE=false` intentionally fails at startup.

If any of those change, update both the HTML source and the PDF.

> These are demonstration documents. Ricoz Finance is not an official Ricoz product, the data is fictional,
> and nothing here is statutory accounting, a consolidation, or a security assurance.
