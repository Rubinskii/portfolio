import {createHash} from 'node:crypto'
import {mkdir, readFile, rm, writeFile} from 'node:fs/promises'
import {sanityClient} from './config.mjs'
import {portfolioContent, publicPortfolio} from './content.mjs'

const root = new URL('../', import.meta.url)
const output = new URL('.generated/pages/', root)
const publicSiteUrl = new URL(process.env.PORTFOLIO_PUBLIC_URL || 'https://rubendejonghe.be/')
if (!publicSiteUrl.pathname.endsWith('/')) publicSiteUrl.pathname += '/'
const token = process.env.SANITY_READ_TOKEN?.trim()
const data = await portfolioContent(sanityClient(token), false)
if (!data.settings) throw new Error('Portfolio settings are unavailable in Sanity')
if (data.projects.some((project) => /^(drafts|versions)\./.test(project._id))) {
  throw new Error('Expected published Sanity documents only')
}

const portfolio = publicPortfolio(data, false)
if (new Set(portfolio.projects.map((project) => project.id)).size !== portfolio.projects.length) {
  throw new Error('The portfolio contains duplicate project addresses')
}

const stylesheet = await readFile(new URL('styles.css', root), 'utf8')
const stylesheetVersion = createHash('sha256').update(stylesheet).digest('hex').slice(0, 12)
const clientScript = await readFile(new URL('script.js', root), 'utf8')
const scriptVersion = createHash('sha256').update(clientScript).digest('hex').slice(0, 12)
const files = new Map([['styles.css', stylesheet], ['script.js', clientScript]])
const canonicalPaths = {'index.html': './', 'work.html': 'work.html'}
for (const path of ['index.html', 'work.html', 'project.html', 'about.html', 'archive.html', 'data/layout.js']) {
  const source = await readFile(new URL(path, root), 'utf8')
  let content = source
    .replace('href="styles.css"', `href="styles.css?v=${stylesheetVersion}"`)
    .replace('<script src="script.js" defer>', `<script src="script.js?v=${scriptVersion}" data-static-portfolio="${publicSiteUrl.href}" defer>`)
    .replace(/<dd data-profile="exhibitions">[^]*?<\/dd>/g, '<dd data-profile="exhibitions" hidden></dd>')
  if (canonicalPaths[path]) {
    const canonicalUrl = new URL(canonicalPaths[path], publicSiteUrl)
    content = content.replace('</head>', `  <link rel="canonical" href="${canonicalUrl.href}">\n  </head>`)
  }
  files.set(path, content)
}

for (const project of portfolio.projects) {
  if (!project.detail) continue
  const {layout} = publicPortfolio(data, false, project.id).projects.find((entry) => entry.id === project.id)
  const payload = JSON.stringify(layout)
  const hash = createHash('sha256').update(payload).digest('hex')
  project.layoutUrl = `content/projects/${hash}.json`
  files.set(project.layoutUrl, payload)
}
files.set('content/portfolio.json', JSON.stringify(portfolio))
files.set('photography.html', '<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=work.html"><title>Work | Ruben Dejonghe</title><a href="work.html">View the work overview</a></html>\n')

const featuredIds = new Set(portfolio.homeSlots.map(({id}) => id))
const exhibitionIds = new Set(portfolio.settings.exhibitions.map(({id}) => id))
const projectPaths = portfolio.projects
  .filter(({id, detail, hideFromWork}) => detail && (!hideFromWork || featuredIds.has(id) || exhibitionIds.has(id)))
  .map(({id}) => `project.html?id=${encodeURIComponent(id)}`)
const sitemapItems = [...Object.values(canonicalPaths), ...projectPaths].map((path) => {
  const url = new URL(path, publicSiteUrl).href.replaceAll('&', '&amp;')
  return `  <url><loc>${url}</loc></url>`
})
files.set('sitemap.xml', [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...sitemapItems,
  '</urlset>',
  '',
].join('\n'))
files.set('robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${new URL('sitemap.xml', publicSiteUrl).href}\n`)

const confidential = [token, process.env.SANITY_IMPORT_TOKEN?.trim()].filter(Boolean)
if ([...files.values()].some((file) => confidential.some((secret) => file.includes(secret)))) {
  throw new Error('A credential was found in the public output')
}

await rm(output, {recursive: true, force: true})
for (const [path, content] of files) {
  const file = new URL(path, output)
  await mkdir(new URL('.', file), {recursive: true})
  await writeFile(file, content)
}
console.log(`Built ${portfolio.projects.length} published projects for GitHub Pages.`)
