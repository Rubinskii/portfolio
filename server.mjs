import {createServer} from 'node:http'
import {createHmac, timingSafeEqual} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {stat} from 'node:fs/promises'
import {extname} from 'node:path'
import {pipeline} from 'node:stream/promises'
import {validatePreviewUrl} from '@sanity/preview-url-secret'
import {portfolioContent, publicPortfolio} from './cms/content.mjs'
import {projectId, sanityClient} from './cms/config.mjs'

const token = process.env.SANITY_READ_TOKEN?.trim()
const client = projectId ? sanityClient(token) : null
const port = Number(process.env.PORT || 8000)
const origin = new URL(process.env.SANITY_STUDIO_PREVIEW_URL || `http://localhost:${port}`).origin
const studioUrl = new URL(process.env.SANITY_STUDIO_DEV_URL || '/studio', origin)
const root = new URL('./', import.meta.url)
const cookieName = 'erde-preview'
const cookieAge = 60 * 60
const isSecure = origin.startsWith('https:')
const pages = new Set(['index.html', 'work.html', 'project.html', 'about.html', 'archive.html', 'styles.css', 'script.js', 'data/layout.js'])
const legacyFiles = new Set(['data/projects.js', 'data/archive.js'])
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.woff': 'font/woff', '.woff2': 'font/woff2', '.json': 'application/json',
  '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.mjs': 'text/javascript; charset=utf-8',
}

function signedPreview(expires) {
  return `${expires}.${createHmac('sha256', token).update(`erde:preview:${expires}`).digest('base64url')}`
}

function hasPreview(request) {
  if (!client) return false
  const cookie = request.headers.cookie?.split(';').map((value) => value.trim())
    .find((value) => value.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1)
  if (!cookie || !/^\d{10}\.[a-zA-Z0-9_-]{43}$/.test(cookie)) return false
  const expires = Number(cookie.split('.')[0])
  if (expires <= Math.floor(Date.now() / 1000)) return false
  return timingSafeEqual(Buffer.from(cookie), Buffer.from(signedPreview(expires)))
}

function cookieHeader(value, age) {
  return `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${isSecure ? '; Secure' : ''}`
}

function json(response, value, status = 200) {
  response.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'private, no-store'})
  response.end(JSON.stringify(value))
}

async function file(request, response, filePath) {
  const url = new URL(filePath, root)
  const info = await stat(url).catch(() => null)
  if (!info?.isFile()) return false
  const headers = {'Content-Type': types[extname(url.pathname)] || 'application/octet-stream', 'Cache-Control': 'no-cache'}
  let start = 0
  let end = info.size - 1
  const rangeHeader = request.headers.range
  const supportsRange = extname(url.pathname) === '.mp4'
  const range = supportsRange && rangeHeader?.match(/^bytes=(\d*)-(\d*)$/)
  if (supportsRange) headers['Accept-Ranges'] = 'bytes'
  if (range) {
    if (range[1]) {
      start = Number(range[1])
      if (range[2]) end = Math.min(end, Number(range[2]))
    } else if (range[2]) start = Math.max(0, info.size - Number(range[2]))
    if ((!range[1] && !range[2]) || start > end || !Number.isSafeInteger(start)) {
      response.writeHead(416, {'Content-Range': `bytes */${info.size}`})
      response.end()
      return true
    }
    headers['Content-Range'] = `bytes ${start}-${end}/${info.size}`
  }
  headers['Content-Length'] = Math.max(0, end - start + 1)
  response.writeHead(range ? 206 : 200, headers)
  if (request.method === 'HEAD' || info.size === 0) response.end()
  else await pipeline(createReadStream(url, {start, end}), response)
  return true
}

let published
let publishedUntil = 0
function fetchPublished() {
  if (!published || Date.now() >= publishedUntil) {
    publishedUntil = Date.now() + 15_000
    published = portfolioContent(client, false).catch((error) => {
      publishedUntil = 0
      throw error
    })
  }
  return published
}

const server = createServer(async (request, response) => {
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Referrer-Policy', 'same-origin')
  response.setHeader('Content-Security-Policy', `frame-ancestors 'self' ${studioUrl.origin}`)

  try {
    if (request.method !== 'GET' && request.method !== 'HEAD') return json(response, {error: 'Method not allowed'}, 405)
    const url = new URL(request.url, origin)
    if (url.origin !== origin) return json(response, {error: 'Invalid request'}, 400)
    const preview = hasPreview(request)
    if (url.pathname === '/api/portfolio') {
      if (!client) return json(response, {source: 'legacy'})
      const data = preview ? await portfolioContent(client, true) : await fetchPublished()
      const portfolio = publicPortfolio(data, preview, url.searchParams.get('id'))
      return json(response, {...portfolio, ...(preview ? {studioUrl: studioUrl.href} : {})})
    }
    if (url.pathname === '/api/preview/enable') {
      if (!client) return json(response, {error: 'Configure Sanity first'}, 503)
      const result = await validatePreviewUrl(client, url.href)
      if (!result.isValid) return json(response, {error: 'Invalid or expired preview link'}, 401)
      const destination = new URL(result.redirectTo || '/', origin)
      if (destination.origin !== origin || !['/', '/index.html', '/work.html', '/project.html', '/photography.html'].includes(destination.pathname)) {
        return json(response, {error: 'Invalid preview destination'}, 400)
      }
      for (const key of [...destination.searchParams.keys()]) {
        if (key !== 'id') destination.searchParams.delete(key)
      }
      response.writeHead(303, {
        Location: destination.pathname + destination.search + destination.hash,
        'Set-Cookie': cookieHeader(signedPreview(Math.floor(Date.now() / 1000) + cookieAge), cookieAge),
        'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
      })
      return response.end()
    }
    if (url.pathname === '/api/preview/disable') {
      response.writeHead(303, {Location: '/', 'Set-Cookie': cookieHeader('', 0), 'Cache-Control': 'no-store'})
      return response.end()
    }
    if (url.pathname === '/photography.html') {
      response.writeHead(308, {Location: `/work.html${url.search}`})
      return response.end()
    }
    const path = (url.pathname === '/' ? 'index.html' : url.pathname.slice(1))
    if (path === 'studio') {
      response.writeHead(308, {Location: '/studio/'})
      return response.end()
    }
    if (pages.has(path) || (!client && (legacyFiles.has(path) || /^assets\/portfolio\/[a-z0-9_-]+\.(webp|mp4)$/i.test(path)))) {
      if (await file(request, response, path)) return
    }
    if (client && path.startsWith('studio/')) {
      const asset = path.slice(7)
      if (/^static\/[a-z\d_@.-]+$/i.test(asset) || asset === 'favicon.ico') {
        if (await file(request, response, `dist/${asset}`)) return
      } else if (!asset.startsWith('static/') && await file(request, response, 'dist/index.html')) return
    }
    if (path === 'preview/visual-editing.js' || path === 'preview/visual-editing.css') {
      if (preview && await file(request, response, `.generated/${path.slice(8)}`)) return
    }
    json(response, {error: 'Not found'}, 404)
  } catch (error) {
    if (response.headersSent) return response.destroy()
    console.error('Portfolio request failed', error.statusCode || error.code || error.name)
    json(response, {error: 'Portfolio temporarily unavailable'}, 503)
  }
})

server.listen(port, () => console.log(`Portfolio · ${origin}`))
