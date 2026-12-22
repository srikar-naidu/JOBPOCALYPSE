import { build } from 'esbuild'
import { readFileSync as read, writeFileSync as write } from 'node:fs'
const text = p => read(p, 'utf8').replace(/^\uFEFF/, '')
const asset = (file, mime) => 'data:' + mime + ';base64,' + read(file).toString('base64')
const { outputFiles } = await build({
  entryPoints: ['src/main.js'],
  minify: true,
  write: false,
  bundle: true,
  format: 'iife',
  target: 'es2020',
  loader: { '.glb': 'dataurl', '.webp': 'dataurl' },
  legalComments: 'inline',
})
const notices = ['three', '@fontsource/barlow-condensed', '@fontsource/vazirmatn']
  .map(p => p + '\n' + text('node_modules/' + p + '/LICENSE'))
  .join('\n\n')
const page = text('src/shell.html')
  .replace('@version', JSON.parse(text('package.json')).version)
  .replace('/*STYLES*/', () => text('src/theme.css'))
  .replace(/@brand\((icon|jobpocalypse)\)/g, (_, name) => asset('assets/brand/' + name + '.svg', 'image/svg+xml'))
  .replace('@touchIcon', () => asset('assets/brand/icon.png', 'image/png'))
  .replace(/@file\((.*?)\)/g, (_, name) => asset('assets/' + name + '.webp', 'image/webp'))
  .replace(/@font\(([^,]+),([^)]+)\)/g, (_, family, script) =>
    asset(
      'node_modules/@fontsource/' + family + '/files/' + family + '-' + script + '-700-normal.woff2',
      'font/woff2'
    )
  )
  .replace('/*SCRIPT*/', () => outputFiles[0].text.replace(/<\/script/gi, '<\\/script'))
  .replace('<!--LICENSES-->', () => '<!--\n' + notices + '\n' + text('assets/undead-LICENSE.txt') + '\n-->')
write('index.html', page)
console.log('Offline index.html • ' + (Buffer.byteLength(page) / 1048576).toFixed(2) + ' MiB')
