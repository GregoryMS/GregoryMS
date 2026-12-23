# Gregle Dictionary and Thesaurus

The text of the downloadable editions is adapted from [English Wiktionary](https://en.wiktionary.org/), by the contributors to each entry. Select Wiktionary at an entry to find its source and edit history. The derived dictionary data is licensed under [Creative Commons Attribution-ShareAlike 4.0](https://creativecommons.org/licenses/by-sa/4.0/). This licence applies separately from the site code. Definitions are in English. The app does not supply Oxford text.

The data was downloaded on 23 December 2026 from [Kaikki](https://kaikki.org/dictionary/) using Wiktextract. See Tatu Ylonen, Wiktextract: Wiktionary as Machine-Readable Structured Data (LREC 2022). Source editions are English, French, German, Norwegian, Norwegian Bokmål and Norwegian Nynorsk. The October 2026 English extract is a snapshot. Senses are regrouped by case-insensitive spelling and part of speech, with British IPA and UK-tagged meanings prioritised where available. Only selected fields and examples are kept. The opening orbit entry includes a concise editorial summary alongside the extracted senses.

To rebuild the packs, place the postprocessed JSONL files in a scratch directory with the first two letters of their English language names as file prefixes. Save the [FrequencyWords English 2018 list](https://github.com/hermitdave/FrequencyWords/blob/master/content/2018/en/en_50k.txt) as freq in that directory. This list informed the starter selection. Run node --max-old-space-size=5800 path/to/scripts/build_lexicon.mjs path/to/assets/lexicon. Update the service worker version and starter filenames with each new edition.

Each part contains one line of block offsets (first normalised key and byte length) followed by gzip-compressed JSON blocks. The reader uses fflate and Papa Parse, both under the MIT licence. See assets/reader/LICENCES.txt.

Personal dictionaries are read locally. Only extracted text and book metadata are saved to IndexedDB. History and reader preferences live on the device. Exported backups contain private text and should be kept private. Opening a reference link visits the relevant external site with the selected word.
