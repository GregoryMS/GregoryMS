import {exportTextBundles, importTextBundles, isBundleArchive, readAttachment} from './transfer.mjs';

export function createTextBundleControls(React, M, {db, parser, dav, download}) {
  const readAccount = () => localStorage.getItem('notes-account');
  let exporting = false;

  function confirmMissing(paths) {
    const preview = paths.slice(0, 4).join('\n') + (paths.length > 4 ? '\n…' : '');
    return window.confirm('Could not match ' + paths.length +
      (paths.length === 1 ? ' attachment' : ' attachments') + ':\n\n' + preview +
      '\n\nImport anyway? Notes will keep the original unresolved links and all available files. Cancel to leave the library unchanged.');
  }

  async function exportNotes(loadNotes, library, status, reportError) {
    if (exporting) return;
    exporting = true;
    status('Preparing TextBundle export…');
    try {
      const account = readAccount();
      const notes = await loadNotes();
      if (!notes.length) throw new Error('There are no notes to export.');
      const result = await exportTextBundles(notes, {
        parser, library, loadAttachment: path => readAttachment(db, path, {account, readAccount, dav})
      });
      if (account !== readAccount()) throw new Error('The connected library changed. Try exporting again.');
      download(result.blob, result.name);
      status(library ? 'TextBundle library exported.' : 'TextPack exported.');
    } catch (error) {
      status('');
      reportError(error instanceof Error ? error.message : String(error));
    } finally {
      exporting = false;
    }
  }

  async function importFiles(input, legacy, flush, selectNotes, status, reportError) {
    const files = Array.from(input.files ?? []);
    input.value = '';
    const account = readAccount();
    try {
      let bundles = 0;
      for (const file of files) if (await isBundleArchive(file)) bundles++;
      if (!bundles) {
        return await legacy(files.map(file => /\.(markdown|zip)$/i.test(file.name) ?
          new File([file], file.name.replace(/\.markdown$/i, '.md').replace(/\.zip$/i, '.zip')) : file));
      }
      if (bundles !== files.length) throw new Error('Import TextBundles separately from ordinary Markdown files.');
      await flush();
      const notes = await importTextBundles(db, files, {parser, account, readAccount, confirmMissing});
      selectNotes(notes);
      status('Imported ' + notes.length + (notes.length === 1 ? ' note.' : ' notes.'));
    } catch (error) {
      reportError(error instanceof Error ? error.message : String(error));
    }
  }

  function TextBundleFiles({flush, selectNotes}) {
    const [message, status] = React.useState('');
    const [busy, setBusy] = React.useState(false);
    const archive = React.useRef(null);
    const folder = React.useRef(null);

    async function run(operation) {
      setBusy(true);
      try {
        await flush();
        await operation();
      } catch (error) {
        status(error instanceof Error ? error.message : String(error));
      } finally {
        setBusy(false);
      }
    }

    function importSelection(event) {
      const files = Array.from(event.currentTarget.files ?? []);
      event.currentTarget.value = '';
      if (!files.length) return;
      const account = readAccount();
      status('Importing TextBundles…');
      void run(async () => {
        const notes = await importTextBundles(db, files, {parser, account, readAccount, confirmMissing});
        selectNotes(notes);
        status(notes.length === 1 ? 'Imported 1 note.' : 'Imported ' + notes.length + ' notes.');
      });
    }

    function exportLibrary() {
      void run(() => exportNotes(async () => (await db.notes.toArray()).filter(note => !note.deleted),
        true, status, status));
    }

    const button = (label, onClick) => M.jsx('button', {
      type: 'button', className: 'secondary', disabled: busy, onClick, children: label
    });
    return M.jsxs('section', {
      className: 'settings-section', children: [
        M.jsx('h3', {children: 'TextBundle'}),
        M.jsx('p', {children: 'Import a .textpack or a folder containing notes and assets. If your device cannot select a .textbundle folder, compress it and choose the ZIP.'}),
        M.jsx('input', {ref: archive, hidden: true, type: 'file', multiple: true,
          accept: '.textpack,.textbundle,.zip', onChange: importSelection}),
        M.jsx('input', {ref: folder, hidden: true, type: 'file', webkitdirectory: '',
          onChange: importSelection}),
        M.jsxs('div', {className: 'button-row', children: [
          button('Import TextPack or ZIP', () => archive.current.click()),
          button('Import TextBundle folder', () => folder.current.click()),
          button('Export library as TextBundles', exportLibrary)
        ]}),
        message && M.jsx('p', {role: 'status', children: message})
      ]
    });
  }

  function exportNote(id, status, reportError) {
    return exportNotes(async () => {
      const note = await db.notes.get(id);
      return note ? [note] : [];
    }, false, status, reportError);
  }

  return {TextBundleFiles, exportNote, importFiles};
}
