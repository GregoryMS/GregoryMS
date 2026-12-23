const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const read = path => readFileSync(join(__dirname, '..', path), 'utf8')

test('Dictionary establishes the edge-to-edge viewport before scripts run', () => {
  const html = read('dictionary.html')
  const head = html.slice(0, html.indexOf('<script'))
  assert.match(head, /<meta name="viewport"[^>]*viewport-fit=cover/)
  assert.match(head, /name="apple-mobile-web-app-status-bar-style" content="black-translucent"/)
})

test('Home Screen layout overrides the browser height before the first interaction', () => {
  const css = read('assets/dictionary.css').replace(/\s+/g, '')
  const browser = css.indexOf('html,body{height:100vh;height:100dvh}')
  const installed = css.indexOf('@media(display-mode:standalone),(display-mode:fullscreen){html,body{height:100vh}}')
  assert.ok(browser >= 0 && installed > browser)
  assert.match(css, /main\{[^}]*min-height:0;[^}]*overflow:auto/)
  assert.match(css, /#tabs\{[^}]*flex:none;[^}]*padding-bottom:env\(safe-area-inset-bottom\)/)
})
