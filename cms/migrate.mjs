import {access, readFile} from 'node:fs/promises'
import {createReadStream} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {basename, extname} from 'node:path'
import vm from 'node:vm'
import {sanityClient} from './config.mjs'

const root = new URL('../', import.meta.url)
const context = vm.createContext({window: {}})
for (const path of ['data/projects.js', 'data/archive.js', 'data/layout.js']) {
  vm.runInContext(await readFile(new URL(path, root), 'utf8'), context, {filename: path})
}
const {PORTFOLIO_PROJECTS: projects, PORTFOLIO_ARCHIVE: archive, PORTFOLIO_LAYOUT: {legacyCover, legacyRows}} = context.window
const slots = {lead: 'homeLead', portrait: 'homePortrait', studio: 'homeStudio'}
const labels = {graphic: 'Graphic design', photography: 'Photography', exhibition: 'Exhibition', video: 'Video', archive: 'Archive'}
const dryRun = process.argv.includes('--dry-run')
const client = dryRun ? null : sanityClient(process.env.SANITY_IMPORT_TOKEN)
const id = (slug) => `portfolio.project.${slug}`
const ref = (_ref, weak) => ({_type: 'reference', _ref, ...(weak ? {_weak: true} : {})})
if (!dryRun && await client.getDocument('portfolio.settings')) {
  console.log('De startinhoud is al geïmporteerd. Nieuwe wijzigingen in Studio blijven behouden.')
  process.exit(0)
}
const categories = Object.entries(labels).map(([name, title]) => ({
  _id: `portfolio.category.${name}`, _type: 'portfolioCategory', title, photography: name === 'photography',
}))
const featured = Object.keys(slots).map((slot) => projects.find((project) => project.featured === slot)).filter(Boolean)
const ordered = [...featured, ...projects.filter((project) => !featured.includes(project)), ...archive]
const settings = {
  _id: 'portfolio.settings', _type: 'portfolioSettings',
  siteName: 'Ruben Dejonghe', email: 'rubendejonghe05@gmail.com',
  instagram: 'https://www.instagram.com/rubendejonghe.erde/', copyright: '© ERDE',
  experience: ['Intern at Somekind, 2026.'],
  education: ['LUCA Visual Design Graphic Studio', "VIVES short-track Educational Bachelor's degree"],
  exhibitions: [{_key: 'senses', title: 'Senses – Het Perron Ieper', project: ref(id('senses-het-perron'), true)}],
  ...Object.fromEntries(featured.map((item) => [slots[item.featured], ref(id(item.id), true)])),
}

const assets = new Map()
function queue(path, type) {
  if (path && !assets.has(path)) assets.set(path, type)
}

for (const item of ordered) {
  if (!/^[a-z0-9-]+$/.test(item.id)) throw new Error(`Ongeldig project-ID ${item.id}`)
  for (const photo of [item.image, item.thumbnail, item.overviewImage, item.overviewThumbnail]) queue(photo, 'image')
  queue(item.video, 'file')
  for (const media of item.gallery || []) {
    queue(media.image, 'image')
    queue(media.video, 'file')
  }
}
if (new Set(ordered.map((item) => item.id)).size !== ordered.length) throw new Error('Dubbel project-ID in de bron.')

function assetFile(path) {
  if (!/^assets\/portfolio\/[a-z0-9_-]+\.(webp|mp4)$/i.test(path)) throw new Error(`Onverwacht mediapad ${path}`)
  return fileURLToPath(new URL(path, root))
}
await Promise.all([...assets.keys()].map((path) => access(assetFile(path))))

const assetIds = new Map()
const allAssets = [...assets.entries()]
let nextAsset = 0
await Promise.all(Array.from({length: dryRun ? 1 : 4}, async () => {
  while (nextAsset < allAssets.length) {
    const index = nextAsset++
    const [path, kind] = allAssets[index]
    const extension = extname(path).slice(1)
    const asset = dryRun ? {_id: `dry-run-${index}-${extension}`} : await client.assets.upload(
      kind, createReadStream(assetFile(path)), {filename: basename(path)},
    )
    assetIds.set(path, asset._id)
    if (!dryRun && assetIds.size % 20 === 0) console.log(`${assetIds.size}/${assets.size} mediabestanden verwerkt`)
  }
}))
const image = (path, alt) => path ? {_type: 'image', asset: ref(assetIds.get(path)), ...(alt ? {alt} : {})} : undefined
const video = (path) => path ? {_type: 'file', asset: ref(assetIds.get(path))} : undefined
const media = (entry, index, frame) => ({
  _key: `media-${index + 1}`, _type: 'portfolioMedia',
  kind: entry.video ? 'video' : 'image', image: image(entry.image, entry.alt), video: video(entry.video),
  title: entry.title, legacySize: entry.size, frame: frame && {
    _type: 'portfolioFrame', ...frame,
    orientation: entry.portrait === undefined ? 'auto' : entry.portrait ? 'portrait' : 'landscape',
    ...(entry.full ? {fit: 'framed'} : {}),
  },
})

function detailLayout(item) {
  if (!item.detail) return undefined
  const cover = legacyCover(item)
  const candidates = item.gallery || []
  const distinct = candidates.filter((entry) => entry.video || entry.image !== cover?.image)
  const limit = cover ? 10 : 11
  const firstRows = legacyRows(item.composition, cover, distinct.slice(0, limit))
  const remainder = [...distinct.slice(limit), ...candidates.filter((entry) => !distinct.includes(entry))]
  const extraRows = legacyRows(item.composition, undefined, remainder)
  return [...firstRows, ...extraRows].map((entries, index) => ({
    _key: `row-${index + 1}`, _type: 'portfolioRow',
    label: index === 0 && cover ? 'Openingsbeeld' : undefined,
    hidden: index >= firstRows.length,
    items: entries.map(({entry, format, alignment}, position) => media(entry, position, {format, alignment})),
  }))
}

const records = ordered.map((item, index) => ({
  _id: id(item.id), _type: 'portfolioProject',
  orderRank: `0|${((index + 1) * 10000).toString(36).padStart(6, '0')}:`,
  title: item.title, slug: {_type: 'slug', current: item.id}, year: item.year,
  category: ref(`portfolio.category.${item.category}`), hidden: false, hideFromWork: item.hideFromWork,
  presentation: item.detail ? 'detail' : item.category === 'archive' || item.gallery?.length ? 'gallery' : 'single',
  description: item.description, projectText: item.projectText, role: item.role, client: item.client,
  originalType: item.type, tags: item.tags, standfirst: item.standfirst, detailIntro: item.detailIntro, detailNote: item.detailNote,
  cover: image(item.image, item.alt), overviewCover: image(item.overviewImage, item.overviewAlt),
  homeThumbnail: image(item.thumbnail), overviewThumbnail: image(item.overviewThumbnail),
  importedCoverId: assetIds.get(item.image), importedOverviewId: assetIds.get(item.overviewImage || item.image),
  overviewSize: item.overviewSize, legacyPreviewSize: item.size,
  coverVideo: video(item.video), layout: detailLayout(item),
  gallery: !item.detail && item.gallery?.length ? item.gallery.map((entry, position) => media(entry, position)) : undefined,
}))

const detailCount = records.filter((doc) => doc.presentation === 'detail').length
const countMedia = (predicate) => records.flatMap((doc) => doc.layout || [])
  .filter(predicate).reduce((total, row) => total + row.items.length, 0)
console.log(`${records.length} werken · ${detailCount} detailpagina’s · ${categories.length} categorieën · ${assets.size} unieke mediabestanden`)
console.log(`${countMedia((row) => !row.hidden)} zichtbare items op detailpagina’s · ${countMedia((row) => row.hidden)} extra items bewaard in verborgen rijen`)

if (dryRun) {
  console.log('Lokale migratiecontrole geslaagd. Er is niets naar Sanity gestuurd.')
} else {
  let transaction = client.transaction()
  for (const document of [...categories, ...records, settings]) {
    transaction = transaction.createIfNotExists(JSON.parse(JSON.stringify(document)))
  }
  await transaction.commit({visibility: 'sync'})
  const count = await client.fetch('count(*[_id in $ids])', {ids: records.map((doc) => doc._id)})
  if (count !== records.length) throw new Error(`Sanity bevat ${count}/${records.length} geïmporteerde werken.`)
  console.log('Import voltooid. Bestaande documenten zijn behouden.')
}
