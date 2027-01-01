// Gregle Weather
// Home Screen widgets use their own size.
// For the in-app preview, choose "small", "medium" or "large".
const preview = "small"

const version = "f033b429e843955b8227c48155ed7094a20f7754"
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
