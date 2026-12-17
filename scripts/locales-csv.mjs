// 把 app/locales 的中英文攤平成 CSV（key, 中文, 英文），給校稿用
// 用法：node scripts/locales-csv.mjs <輸出檔>
// key 格式：<section>.<key 路徑>，例如 hero.roll.names[0].date（section 為檔名去掉 section- 前綴）
import fs from 'fs'
import path from 'path'

const root = 'app/locales'
const [outFile] = process.argv.slice(2)
if (!outFile) { console.error('用法：node scripts/locales-csv.mjs <輸出檔>'); process.exit(1) }

// 純字串陣列（段落）合併成一格：中英段落數不同，逐段對不起來
function flat(o, p = '', out = new Map()) {
  if (Array.isArray(o) && o.every(v => typeof v === 'string')) out.set(p, o.join('\n\n'))
  else if (Array.isArray(o)) o.forEach((v, i) => flat(v, `${p}[${i}]`, out))
  else if (o && typeof o === 'object') {
    for (const [k, v] of Object.entries(o)) {
      if (k.startsWith('_')) continue
      flat(v, p ? `${p}.${k}` : k, out)
    }
  } else out.set(p, o ?? '')
  return out
}

const csvCell = s => `"${String(s).replace(/"/g, '""')}"`
const rows = [['key', '中文', '英文']]
const order = ['meta', 'header', 'section-hero', 'section-no-trapped', 'section-violation', 'section-manpower', 'section-ending', 'footer']
for (const f of order) {
  const sec = f.replace('section-', '')
  const zh = flat(JSON.parse(fs.readFileSync(path.join(root, 'zh', `${f}.json`), 'utf8')))
  const en = flat(JSON.parse(fs.readFileSync(path.join(root, 'en', `${f}.json`), 'utf8')))
  for (const key of new Set([...zh.keys(), ...en.keys()])) {
    rows.push([`${sec}.${key}`, zh.get(key) ?? '', en.get(key) ?? ''])
  }
}

fs.mkdirSync(path.dirname(outFile), { recursive: true })
fs.writeFileSync(outFile, '\uFEFF' + rows.map(r => r.map(csvCell).join(',')).join('\r\n'), 'utf8')
console.log(`rows=${rows.length - 1}`)
