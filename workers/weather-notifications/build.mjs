// Dependency-free upload bundle, using the site's existing forecast/alert helpers.
import {readFile, writeFile} from 'node:fs/promises';
const file = path => new URL(path, import.meta.url);
let code = await readFile(file('./worker.mjs'), 'utf8');
const stations = await readFile(file('../../assets/weather-stations-ca.json'), 'utf8');
const reader = (await readFile(file('../canadian-weather/worker.mjs'), 'utf8'))
  .replace(/export default .*/,'').replace(/export /g,'');
const canada = (await readFile(file('./canadian-warnings.mjs'), 'utf8'))
  .replace(/^import .*$/gm,'').replace(/export /g,'');
code = code.replace("import {localDirectory, datamart} from './canadian-warnings.mjs';", () =>
  `const {localDirectory,datamart} = (() => {
    const stations=${stations};
    ${reader}
    ${canada}
    return {localDirectory,datamart};
  })();`);
for (const [name, path] of [['SunCalc','../../assets/vendor/suncalc.js'], ['weather','../../assets/weather-core.js'], ['alerts','../../assets/weather-alerts.js']]) {
  let source = await readFile(file(path), 'utf8');
  // The bundled alert helper uses the already inlined weather module on Workers.
  if (name === 'alerts') source = source.replace("require('./weather-core.js')", 'weather');
  code = code.replace(`import ${name} from '${path}';`, `const ${name} = (() => { const module = {exports:{}}; const exports = module.exports;\n${source}\nreturn module.exports; })();`);
}
code = code.replace("import {send, validateSubscription} from './webpush.mjs';", (await readFile(file('./webpush.mjs'), 'utf8')).replace(/export /g,''));
let seismic = await readFile(file('./earthquakes.mjs'), 'utf8');
const earthquakeCore = await readFile(file('../../assets/earthquake-core.js'), 'utf8');
seismic = seismic.replace("import core from '../../assets/earthquake-core.js';", `const core = (() => { const module = {exports:{}}; const exports = module.exports;\n${earthquakeCore}\nreturn module.exports; })();`);
seismic = seismic.replace("import {send, validateSubscription} from './webpush.mjs';", '');
seismic = seismic.replace(/export default /g,'return ').replace(/export /g,'');
code = code.replace("import seismic from './earthquakes.mjs';", () => `const seismic = (() => {\n${seismic}\n})();`);
await writeFile(process.argv[2] || '/private/tmp/gregle-weather-worker.mjs', code);

