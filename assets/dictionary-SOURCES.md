# Gregle Dictionary and Thesaurus

The text of the English and bilingual editions is adapted from [English Wiktionary](https://en.wiktionary.org/), by the contributors to each entry. Select Wiktionary at an entry to find its source and edit history. The derived dictionary data is licensed under [Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/). This licence applies separately from the site code. In these editions definitions are in English. The app does not supply Oxford text.

The data was downloaded on 23 December 2026 from [Kaikki](https://kaikki.org/dictionary/) using Wiktextract. See Tatu Ylonen, Wiktextract: Wiktionary as Machine-Readable Structured Data (LREC 2022). Source editions are English, French, German, Norwegian, Norwegian Bokmål and Norwegian Nynorsk. The October 2026 English extract is a snapshot. Senses are regrouped by case-insensitive spelling and part of speech, with British IPA and UK-tagged meanings prioritised where available. Only selected fields and examples are kept. The opening orbit entry includes a concise editorial summary alongside the extracted senses.

To rebuild the packs, place the postprocessed JSONL files in a scratch directory with the first two letters of their English language names as file prefixes. Save the [FrequencyWords English 2018 list](https://github.com/hermitdave/FrequencyWords/blob/master/content/2018/en/en_50k.txt) as freq in that directory. This list informed the starter selection. Run node --max-old-space-size=5800 path/to/scripts/build_lexicon.mjs path/to/assets/lexicon. Update the service worker version and starter filenames with each new edition.

## Monolingual editions

The French and German packs are adapted from [Wiktionnaire](https://fr.wiktionary.org/) and [German Wiktionary](https://de.wiktionary.org/), by the contributors to each entry. The links in the reader lead to the original entries with their contributor histories. The derived data is licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The source files are the [French](https://kaikki.org/frwiktionary/Fran%C3%A7ais/index.html) and [German](https://kaikki.org/dewiktionary/Deutsch/index.html) Wiktextract JSONL downloads from Kaikki. Entries are grouped by normalised spelling, retaining selected definitions, labels, examples, pronunciations, word relations and etymologies.

Norwegian sources are Bokmålsordboka and Nynorskordboka, Universitetet i Bergen og Språkrådet, [ordbøkene.no](https://ordbokene.no/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The offline editions are abridged adaptations. They group headwords by spelling, flatten definitions and references, abbreviate grammatical information and keep selected examples. See [open data](https://ordbokene.no/nob/about/open-data) and the article downloads for [Bokmål](https://ord.uib.no/bm/fil/article.json.gz) and [Nynorsk](https://ord.uib.no/nn/fil/article.json.gz).

All four source files were obtained on 23 December 2026. From the repository root run `node --max-old-space-size=5400 scripts/build_native_dictionaries.mjs frFR source.jsonl` once per pack, substituting the appropriate ID and source file. Use frFR and deDE for the French and German JSONL files, and nbNO and nnNO for the Norwegian article.json.gz files. The script updates the catalogue with the pack size, part count, number of indexed forms and language group.

## Storage and privacy

Each part contains one line of block offsets (first normalised key and byte length) followed by gzip-compressed JSON blocks. The reader uses fflate and Papa Parse, both under the MIT licence. See assets/reader/LICENCES.txt.

Personal dictionaries are read locally. Only extracted text and book metadata are saved to IndexedDB. History and reader preferences live on the device. Exported backups contain private text and should be kept private. Opening a reference link visits the relevant external site with the selected word.

## PDF imports

The reader opens unlocked PDFs locally with [Mozilla PDF.js 5.6.205](https://github.com/mozilla/pdf.js) (legacy browser build and image decoders, see [licences](reader/pdf-5.6.205/LICENCES.txt)). It groups text by position and font style, then applies the chosen headword rules. Multi-column pages are read from left to right, top to bottom within each column. Page numbers refer to the file's physical pages. The preview covers up to five pages from the requested range. Importing a longer range reads the entire selection before indexing.

Scans use [Tesseract.js and Tesseract.js-core 7.0.0](https://github.com/naptha/tesseract.js) with local WebAssembly and compressed English, French, German and Norwegian [Tesseract language models](https://github.com/tesseract-ocr/tessdata_fast) ([licences](reader/ocr-7/LICENCES.txt)). English uses the installed Tesseract English data. The other three languages use tessdata_fast. These components and the PDF reader are cached with the offline app. No cloud recognition service is involved. Page images and the original file are not added to the library.

Check the preview before importing. For scans with printed page headings or a faulty embedded text layer, choose OCR on all pages. Recognition quality depends on type size and scan quality. Very large books can be imported in smaller page ranges.
