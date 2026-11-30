import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {getPublishedId, useClient} from 'sanity'
import {portfolioContent, portfolioRenderer} from '../cms/portfolio-data.mjs'
import home from '../index.html?raw'
import work from '../work.html?raw'
import project from '../project.html?raw'
import styles from '../styles.css?raw'
import layout from '../data/layout.js?raw'
import script from '../script.js?raw'
import previewDrag from './preview-drag.js?raw'
import previewDragStyles from './preview-drag.css?raw'

const templates = {home, work, project}
const clientOptions = {apiVersion: '2025-06-30'}

export function usePortfolioClient() {
  const client = useClient(clientOptions)
  return useMemo(() => client.withConfig({useCdn: false, perspective: 'drafts'}), [client])
}

export function previewRenderer(client) {
  const {projectId, dataset} = client.config()
  return portfolioRenderer(projectId, dataset)
}

export function fileUrl(client, source) {
  const id = source?.asset?._ref?.match(/^file-([a-f0-9]+)-mp4$/i)?.[1]
  const {projectId, dataset} = client.config()
  return id ? `https://cdn.sanity.io/files/${projectId}/${dataset}/${id}.mp4` : undefined
}

function previewProject(client, project, documentId, categories) {
  const mapMedia = (media) => ({...media, video: fileUrl(client, media.video)})
  return {
    ...project,
    _id: getPublishedId(documentId),
    id: project.slug?.current || `__studio-${getPublishedId(documentId)}`,
    title: project.title || 'Naamloos project',
    categoryLabel: categories.find(({_id}) => _id === project.category?._ref)?.title,
    presentation: project.presentation || 'detail',
    coverVideo: fileUrl(client, project.coverVideo),
    gallery: project.gallery?.map(mapMedia),
    layout: project.layout?.map((row) => ({...row, items: row.items?.map(mapMedia)})),
  }
}

function frameDocument(page, nonce) {
  const policy = [
    "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'",
    'img-src https://cdn.sanity.io', 'media-src https://cdn.sanity.io',
    "base-uri 'none'", "form-action 'none'",
  ].join('; ')
  const dragStyles = page === 'project' ? previewDragStyles : ''
  const dragScript = page === 'project' ? `<script>${previewDrag}</script>` : ''
  return templates[page]
    .replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${policy}"><meta name="referrer" content="no-referrer">`)
    .replace(/<link rel="stylesheet" href="styles\.css">/, () => `<style>${styles}
${dragStyles}</style>`)
    .replace(/<script src="[^"]+" defer><\/script>/g, '')
    .replace('</body>', () => `<script>${layout}</script>${dragScript}<script data-studio-preview="${nonce}">${script}</script></body>`)
}

function PreviewFrame({page, payload, device, onMediaEdit}) {
  const [nonce] = useState(() => crypto.randomUUID())
  const [rendered, setRendered] = useState(false)
  const [width, setWidth] = useState(0)
  const viewport = useRef(null)
  const frame = useRef(null)
  const port = useRef(null)
  const latest = useRef(payload)
  const editHandler = useRef(onMediaEdit)
  useLayoutEffect(() => { editHandler.current = onMediaEdit }, [onMediaEdit])
  const doc = useMemo(() => frameDocument(page, nonce), [page, nonce])

  useLayoutEffect(() => {
    latest.current = payload
    if (payload) port.current?.postMessage(payload)
  }, [payload])

  useLayoutEffect(() => {
    function connect(event) {
      const target = frame.current?.contentWindow
      if (!target || event.source !== target || event.origin !== 'null' || event.data?.ready !== nonce) return
      port.current?.close()
      const channel = new MessageChannel()
      port.current = channel.port1
      channel.port1.onmessage = ({data}) => {
        if (data?.rendered === true) setRendered(true)
        if (data?.mediaEdit) editHandler.current?.(data.mediaEdit)
      }
      target.postMessage({connect: nonce}, '*', [channel.port2])
      if (latest.current) channel.port1.postMessage(latest.current)
    }

    window.addEventListener('message', connect)
    return () => {
      window.removeEventListener('message', connect)
      port.current?.close()
      port.current = null
    }
  }, [nonce])

  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(viewport.current)
    return () => observer.disconnect()
  }, [])

  const deviceWidth = device === 'mobile' ? 390 : 1280
  const scale = Math.min(1, (width || 1) / deviceWidth)
  return <div className="visual-preview-viewport" ref={viewport}>
    <div className="visual-preview-device" style={{width: deviceWidth * scale, '--preview-scale': scale}}>
      <iframe ref={frame} srcDoc={doc} width={deviceWidth} height={780} title="Websitevoorbeeld"
        sandbox="allow-scripts" referrerPolicy="no-referrer" aria-busy={!rendered}/>
    </div>
    {!rendered && <span className="visual-preview-loading" role="status">Voorbeeld laden…</span>}
  </div>
}

export function usePreviewData(client) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setError(false)
    Promise.all([
      portfolioContent(client, true, {signal: controller.signal}),
      client.fetch('*[_type == "portfolioCategory"] | order(title asc) {_id, title}', {}, {signal: controller.signal}),
    ]).then(([catalog, categories]) => {
      if (!controller.signal.aborted) setData({...catalog, categories})
    }).catch(() => {
      if (!controller.signal.aborted) setError(true)
    })
    return () => controller.abort()
  }, [client, reload])

  return {data, error, retry: () => setReload((count) => count + 1)}
}

export function PortfolioPreview({
  client, source, document, documentId, focusKey, scrollToFocus, onMediaEdit, settingsPage, setSettingsPage,
}) {
  const [projectPage, setProjectPage] = useState('project')
  const settings = Boolean(settingsPage)
  const selection = settingsPage || projectPage
  const setSelection = setSettingsPage || setProjectPage
  const [device, setDevice] = useState('desktop')
  const [dragEnabled, setDragEnabled] = useState(true)
  const render = useMemo(() => previewRenderer(client), [client])
  const isDetail = (document.presentation || 'detail') === 'detail'
  const page = selection === 'project' && !isDetail ? 'work' : selection
  const openGallery = selection === 'project' && document.presentation === 'gallery'
  const canDrag = page === 'project' && Boolean(onMediaEdit)
  const editMedia = canDrag && dragEnabled

  const payload = useMemo(() => {
    if (!source.data) return null
    if (settings) return {content: render.publicPortfolio({...source.data, settings: document}, false)}

    const current = previewProject(client, document, documentId, source.data.categories)
    const projects = source.data.projects.filter(({_id, id}) => _id !== current._id && id !== current.id)
    const index = source.data.projects.findIndex(({_id}) => _id === current._id)
    projects.splice(index < 0 ? projects.length : index, 0, current)
    return {
      content: render.publicPortfolio({...source.data, projects}, selection === 'project', current.id),
      slug: current.id,
      openGallery, focusKey: selection === 'project' ? focusKey : null, scrollToFocus, editMedia,
    }
  }, [client, source.data, render, document, documentId, selection, openGallery, focusKey, scrollToFocus, editMedia, settings])

  return <section className="visual-preview" aria-label="Live voorbeeld">
    <header className="visual-preview-toolbar">
      <div className="visual-controls" aria-label="Pagina" role="group">
        {!settings && <button aria-pressed={selection === 'project'} onClick={() => setSelection('project')}>Project</button>}
        <button aria-pressed={selection === 'home'} onClick={() => setSelection('home')}>Home</button>
        <button aria-pressed={selection === 'work'} onClick={() => setSelection('work')}>Work</button>
      </div>
      <div className="visual-controls" aria-label="Scherm" role="group">
        <button aria-pressed={device === 'desktop'} onClick={() => setDevice('desktop')}>Desktop</button>
        <button aria-pressed={device === 'mobile'} onClick={() => setDevice('mobile')}>Mobiel</button>
      </div>
    </header>
    {canDrag && <div className="visual-preview-tools">
      <button className="visual-button" type="button" aria-pressed={editMedia}
        onClick={() => setDragEnabled((value) => !value)}>Verslepen</button>
      {editMedia && <span>Sleep een beeld of trek aan de hoek.</span>}
    </div>}
    {source.error ? <div className="visual-preview-error" role="alert">
      Het voorbeeld kon niet worden geladen. <button onClick={source.retry}>Opnieuw proberen</button>
    </div> : <PreviewFrame key={page} page={page} payload={payload} device={device} onMediaEdit={editMedia ? onMediaEdit : undefined}/>}
  </section>
}
