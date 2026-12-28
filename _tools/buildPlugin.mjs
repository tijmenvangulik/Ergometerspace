// Makes the plugin file of the 3D rowing game that Ergometer Space installs.
// See data/plugins/TijmenVanGulik/Stillwater/README.md
//   node _tools/buildPlugin.mjs [--game <address of the game>] [--out <file>]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const webApp = resolve(process.env.WEBAPP ?? join(root, '../WebErgometer/WebApp'))
const ts = createRequire(join(webApp, 'package.json'))('typescript')
const folder = join(root, 'data/plugins/TijmenVanGulik/Stillwater')
const source = join(folder, 'Rowing3dGame.ts')
const options = {
  target: ts.ScriptTarget.ES2015, module: ts.ModuleKind.None, types: [],
  lib: ['lib.es2020.d.ts', 'lib.dom.d.ts'], skipLibCheck: true, noEmit: true
}
const { values } = parseArgs({ options: { game: { type: 'string' }, out: { type: 'string' } } })
if (values.game && !values.out) throw Error('Use --out with --game, so the published plugin keeps its own address')

// The app has its own copy of the standard lib files, for its code editor.
const definitions = join(webApp, 'html/typescripts')
const files = readdirSync(definitions).filter(f => f.endsWith('.d.ts') && !f.startsWith('lib.')).map(f => join(definitions, f))
const program = ts.createProgram([...files, source], options)
const file = program.getSourceFile(source)
const errors = [...program.getSyntacticDiagnostics(file), ...program.getSemanticDiagnostics(file)]
if (errors.length) throw Error(ts.formatDiagnostics(errors, { getCanonicalFileName: f => f, getCurrentDirectory: () => root, getNewLine: () => '\n' }))

let typeScript = readFileSync(source, 'utf8')
if (values.game) {
  const changed = typeScript.replace(/(const GAME_URL = ')[^']*'/, (_, start) => start + values.game + "'")
  if (changed === typeScript) throw Error('GAME_URL not found or not changed')
  typeScript = changed
}
const { outputText } = ts.transpileModule(typeScript, { compilerOptions: { target: options.target, module: options.module } })
const info = JSON.parse(readFileSync(join(folder, 'plugin.json'), 'utf8'))
const out = values.out ?? join(folder, 'Rowing3dGame.json')
writeFileSync(out, JSON.stringify({ ...info, script: outputText, styles: readFileSync(join(folder, 'Rowing3dGame.css'), 'utf8'), typeScript, html: '' }))
console.log(info.name, info.version, '->', out)
