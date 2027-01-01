// Gregle Weather
// Full-screen WebView on tap
// Adaptive weather backgrounds
// Persistent offline caching

const version = "aa877f2646b1a329e201d3b7a8f06f543f39f9b8"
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
await runWeather("small")
