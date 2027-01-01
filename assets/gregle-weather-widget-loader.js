// Gregle Weather
// Home Screen widgets use their own size.
// For the in-app preview, choose "small", "medium" or "large".
const preview = "small"

const version = "17397330e25fe461796f32ba164b2119f198c485"
const fm = FileManager.local()

const file = fm.joinPath(
  fm.documentsDirectory(),
  "GregleWeather-" + version.slice(0, 8) + ".js"
)

if (!fm.fileExists(file)) {
  const url =
    "https://raw.githubusercontent.com/GregoryMS/GregoryMS/"
    + version + "/assets/gregle-weather-widget.js"

  const req = new Request(url)
  req.timeoutInterval = 15

  const code = await req.loadString()

  if (!code.includes("module.exports = async function")) {
    throw new Error(
      "Widget download failed. Run again while online."
    )
  }

  fm.writeString(file, code)
}

const runWeather = importModule(file)
await runWeather(preview)
