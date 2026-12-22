import React, {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {PatchEvent, insert, set, setIfMissing, unset} from 'sanity'
import {useDocumentPane} from 'sanity/structure'
import {fileUrl, PortfolioPreview, previewRenderer, usePortfolioClient, usePreviewData} from './preview.jsx'
import {orderProjects} from '../cms/portfolio-data.mjs'
import '../data/layout.js'
import './visual-editor.css'

const {framePosition, unit} = window.PORTFOLIO_LAYOUT
const key = () => crypto.randomUUID()
const keyed = (_key) => ({_key})
const rowPath = (row) => ['layout', keyed(row._key)]
const append = (items, path) => [setIfMissing([], path), insert(items, 'after', [...path, -1])]
const movePatches = (source, target, list, items) => {
  const from = items.findIndex((item) => item._key === source)
  const to = items.findIndex((item) => item._key === target)
  return from < 0 || to < 0 || from === to ? [] : [
    unset([...list, keyed(source)]),
    insert([items[from]], from < to ? 'after' : 'before', [...list, keyed(target)]),
  ]
}
const makeRow = (items) => ({_type: 'portfolioRow', _key: key(), items})

function findPreviewMedia(rows, path) {
  if (typeof path !== 'string') return undefined
  for (const row of rows) {
    if (row.hidden || row._type !== 'portfolioRow') continue
    const base = `layout[_key==${JSON.stringify(row._key)}].items`
    const item = row.items?.find((media) => {
      const field = media.kind === 'video' ? 'video' : 'image'
      return path === `${base}[_key==${JSON.stringify(media._key)}].${field}`
    })
    if (item) return {row, item}
  }
}

function Upload({children, accept, multiple = false, onFiles, className = ''}) {
  const input = useRef(null)
  return <span className={className}>
    <button className="visual-button" type="button" onClick={() => input.current.click()}>{children}</button>
    <input ref={input} hidden type="file" accept={accept} multiple={multiple} onChange={(event) => {
      onFiles(Array.from(event.target.files))
      event.target.value = ''
    }}/>
  </span>
}

function Thumbnail({src, video, alt = ''}) {
  if (src) return <img src={src} alt={alt} loading="lazy" decoding="async" draggable={false}/>
  if (video) return <video src={video} preload="metadata" muted playsInline aria-label="Video"/>
  return <span className="visual-placeholder">{video ? 'Video' : 'Geen beeld'}</span>
}

function Slider({label, value, min = 0, max, onChange}) {
  return <label className="visual-slider">
    <span>{label}</span>
    <input type="range" min={min} max={max} value={value} onChange={(event) => onChange(event.target.valueAsNumber)}/>
  </label>
}

function useDocumentChanges() {
  const pane = useDocumentPane()
  const readOnly = !pane.ready || !pane.permissions?.granted || pane.formState?.readOnly ||
    pane.isDeleting || pane.isDeleted || Boolean(pane.revisionId)
  return {
    readOnly,
    change: (patches) => {
      if (!readOnly && patches.length) pane.onChange(PatchEvent.from(patches))
    },
  }
}

export function VisualProjectView({document, documentId}) {
  return <ProjectEditor key={documentId} project={document.displayed} documentId={documentId}/>
}

function ProjectEditor({project, documentId}) {
  const client = usePortfolioClient()
  const source = usePreviewData(client)
  const {readOnly, change} = useDocumentChanges()
  const {imageInfo} = useMemo(() => previewRenderer(client), [client])
  const latest = useRef(null)
  const dragging = useRef(null)
  const [selected, setSelected] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [feedback, setFeedback] = useState('')
  const isUploading = useRef(false)
  const mode = project.presentation || 'detail'
  const rows = project.layout || []
  const gallery = project.gallery || []
  const galleryUsesRows = mode === 'gallery' && !gallery.length && rows.some((row) => row.items?.length)
  const showRows = mode === 'detail' || galleryUsesRows
  const editing = !readOnly && !uploading

  useLayoutEffect(() => {
    latest.current = {project, change, readOnly}
    return () => { latest.current = null }
  }, [project, change, readOnly])

  const thumbnail = (image) => imageInfo(image, [480]).image
  const update = (path, value) => change([set(value, path)])
  const setFrame = (path, values) => change([
    setIfMissing({_type: 'portfolioFrame'}, path),
    ...Object.entries(values).map(([field, value]) => set(value, [...path, field])),
  ])

  async function upload(files, apply) {
    if (!files.length || isUploading.current || readOnly) return
    isUploading.current = true
    setUploading(true)
    setFeedback(`Uploaden… 0/${files.length}`)
    let uploaded = []
    for (let start = 0; start < files.length; start += 3) {
      const batch = files.slice(start, start + 3)
      const results = await Promise.allSettled(batch.map(async (file) => {
        const video = /\.mp4$/i.test(file.name)
        if (!video && file.type && !file.type.startsWith('image/')) throw new Error('Bestandstype')
        const asset = await client.assets.upload(video ? 'file' : 'image', file, {filename: file.name})
        return {
          _type: 'portfolioMedia', _key: key(), kind: video ? 'video' : 'image',
          [video ? 'video' : 'image']: {_type: video ? 'file' : 'image', asset: {_type: 'reference', _ref: asset._id}},
        }
      }))
      uploaded = uploaded.concat(results.flatMap((item) => item.status === 'fulfilled' ? [item.value] : []))
      if (!latest.current) return
      setFeedback(`Uploaden… ${start + batch.length}/${files.length}`)
    }

    try {
      const current = latest.current
      if (uploaded.length && current?.readOnly) throw new Error('Concept niet bewerkbaar')
      if (uploaded.length && current) current.change(apply(uploaded, current.project))
      setFeedback(uploaded.length === files.length ? '' : `${files.length - uploaded.length} bestand(en) konden niet worden geüpload.`)
    } catch {
      setFeedback('De beelden konden niet worden toegevoegd. Probeer opnieuw.')
    } finally {
      isUploading.current = false
      setUploading(false)
    }
  }

  function addToLayout(files, rowId) {
    upload(files, (items, current) => {
      const target = current.layout?.find((row) => row._key === rowId)
      const room = target ? Math.max(0, 6 - (target.items?.length || 0)) : 0
      const patches = room ? append(items.slice(0, room), [...rowPath(target), 'items']) : []
      const remainder = items.slice(room).map((item) => makeRow([item]))
      if (remainder.length) patches.push(...(target
        ? [insert(remainder, 'after', rowPath(target))]
        : append(remainder, ['layout'])))
      return patches
    })
  }

  function replace(files, path, kind) {
    upload(files, ([media]) => {
      if (!media[kind]) throw new Error('Bestandstype')
      const type = kind === 'video' ? 'file' : 'image'
      return [
        setIfMissing({_type: type}, path),
        set(media[kind].asset, [...path, 'asset']),
        ...(kind === 'image' ? [unset([...path, 'crop']), unset([...path, 'hotspot'])] : []),
      ]
    })
  }

  function startDrag(event, item) {
    if (!editing) {
      event.preventDefault()
      return
    }
    dragging.current = item
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', item.id)
  }

  function allowDrop(event, types) {
    if (!editing || !types.includes(dragging.current?.type)) return
    event.preventDefault()
    event.stopPropagation()
    event.dataTransfer.dropEffect = 'move'
  }

  function drop(event, target) {
    if (!editing || !dragging.current) return
    event.preventDefault()
    event.stopPropagation()
    const source = dragging.current
    dragging.current = null
    if (source.type === 'row' && target.type === 'row') {
      change(movePatches(source.id, target.id, ['layout'], rows))
      return
    }
    if (source.type === 'gallery' && target.type === 'gallery') {
      change(movePatches(source.id, target.id, ['gallery'], gallery))
      return
    }
    if (source.type !== 'media') return
    const from = rows.find((row) => row._key === source.row)
    const to = rows.find((row) => row._key === (target.row || target.id))
    const item = from?.items?.find(({_key}) => _key === source.id)
    if (!item || to?._type !== 'portfolioRow') return
    if (from === to) {
      if (target.type === 'media') change(movePatches(source.id, target.id, [...rowPath(from), 'items'], from.items))
      return
    }
    if (to.items?.length >= 6) {
      setFeedback('Deze rij is vol. Kies een andere rij.')
      return
    }
    const remove = from.items.length === 1 ? rowPath(from) : [...rowPath(from), 'items', keyed(source.id)]
    const path = [...rowPath(to), 'items']
    const add = target.type === 'media' ? [insert([item], 'before', [...path, keyed(target.id)])] : append([item], path)
    change([unset(remove), ...add])
  }

  function arrange(row) {
    const gap = 1
    const items = row.items || []
    const width = Math.floor((24 - gap * (items.length - 1)) / items.length)
    const start = 1 + Math.floor((24 - (width + gap) * items.length + gap) / 2)
    change(items.flatMap((item, index) => {
      const path = [...rowPath(row), 'items', keyed(item._key), 'frame']
      return [
        setIfMissing({_type: 'portfolioFrame'}, path),
        set('custom', [...path, 'format']),
        set(width, [...path, 'width']),
        set(start + (width + gap) * index, [...path, 'column']),
        unset([...path, 'height']),
      ]
    }))
  }

  function editPreviewMedia({type, path, targetPath, column, top, width, height}) {
    if (!editing) return
    const source = findPreviewMedia(rows, path)
    if (!source) return
    const {row, item} = source
    const size = (item.kind === 'video' && item.legacySize) || imageInfo(item.image, [480]).size
    const position = framePosition({size}, item.frame || {})
    const mediaPath = [...rowPath(row), 'items', keyed(item._key)]
    setSelected({id: item._key, fromPreview: true})

    if (type === 'resize') {
      setFrame([...mediaPath, 'frame'], {
        format: 'custom',
        column: position.column,
        width: unit(width, position.width, 1, 25 - position.column),
        height: unit(height, position.height, 1, 48),
      })
      return
    }
    if (type !== 'move') return
    const placement = {
      column: unit(column, position.column, 1, 25 - position.width),
      top: unit(top, position.top, 0, 24),
    }
    if (!targetPath) {
      setFrame([...mediaPath, 'frame'], placement)
      return
    }
    const target = findPreviewMedia(rows, targetPath)
    if (!target || target.row === row) return
    if (target.row.items.length >= 6) {
      setFeedback('Deze rij is vol. Sleep naar een andere rij.')
      return
    }
    const updated = {...item, frame: {_type: 'portfolioFrame', ...item.frame, ...placement}}
    change([
      unset(row.items.length === 1 ? rowPath(row) : mediaPath),
      ...append([updated], [...rowPath(target.row), 'items']),
    ])
  }

  function mediaTile(item, items, list, row) {
    const id = item._key
    const index = items.indexOf(item)
    const path = [...list, keyed(id)]
    const isVideo = item.kind === 'video'
    const type = row ? 'media' : 'gallery'
    const target = {type, id, row: row?._key}
    const frame = item.frame || {}
    const size = (isVideo && item.legacySize) || imageInfo(item.image, [480]).size
    const position = framePosition({size}, frame)
    const isSelected = selected?.id === id
    return <div key={id} className="visual-tile" data-selected={isSelected}
      onDragOver={(event) => allowDrop(event, [type])} onDrop={(event) => drop(event, target)}>
      <button className="visual-image" type="button" aria-pressed={isSelected}
        aria-label={`Bewerk ${isVideo ? 'video' : 'beeld'} ${index + 1}`}
        draggable={editing} onDragStart={(event) => startDrag(event, target)} onDragEnd={() => { dragging.current = null }}
        onClick={() => setSelected(isSelected ? null : {id})}>
        <Thumbnail src={thumbnail(item.image)} video={fileUrl(client, item.video)}/>
        {isVideo && <span className="visual-video-badge">Video</span>}
      </button>
      {isSelected && <div className="visual-tile-tools">
        <div className="visual-tools">
          <Upload accept={isVideo ? 'video/mp4,.mp4' : 'image/*'}
            onFiles={(files) => replace(files, [...path, isVideo ? 'video' : 'image'], isVideo ? 'video' : 'image')}>
            Vervang
          </Upload>
          {isVideo && <Upload accept="image/*" onFiles={(files) => replace(files, [...path, 'image'], 'image')}>Poster</Upload>}
          <button type="button" className="visual-button" aria-label="Verplaats naar links" disabled={index === 0}
            onClick={() => change(movePatches(id, items[index - 1]._key, list, items))}>←</button>
          <button type="button" className="visual-button" aria-label="Verplaats naar rechts" disabled={index === items.length - 1}
            onClick={() => change(movePatches(id, items[index + 1]._key, list, items))}>→</button>
          <button type="button" className="visual-button visual-danger" onClick={() => change([
            unset(row && items.length === 1 ? rowPath(row) : path),
          ])}>Verwijder</button>
        </div>
        {row && <>
          <Slider label="Breedte" min={1} max={24} value={position.width}
            onChange={(width) => setFrame([...path, 'frame'], {
              format: 'custom', width,
              height: Math.max(1, Math.min(48, Math.round(width * position.height / position.width))),
            })}/>
          <Slider label="Hoogte" min={1} max={48} value={position.height}
            onChange={(height) => setFrame([...path, 'frame'], {format: 'custom', width: position.width, height})}/>
          <Slider label="Horizontale positie" min={1} max={25 - position.width} value={position.column}
            onChange={(column) => setFrame([...path, 'frame'], {column})}/>
          <Slider label="Ruimte erboven" max={24} value={position.top}
            onChange={(top) => setFrame([...path, 'frame'], {top})}/>
        </>}
      </div>}
    </div>
  }

  function renderRow(row, index) {
    const path = rowPath(row)
    const text = row._type === 'portfolioTextRow'
    return <section className="visual-row" key={row._key}
      onDragOver={(event) => allowDrop(event, text ? ['row'] : ['row', 'media'])}
      onDrop={(event) => drop(event, {type: 'row', id: row._key})}>
      <div className="visual-row-header">
        <button type="button" className="visual-grip" draggable={editing}
          aria-label={`Versleep ${text ? 'tekstblok' : 'beeldrij'} ${index + 1}`}
          onDragStart={(event) => startDrag(event, {type: 'row', id: row._key})}
          onDragEnd={() => { dragging.current = null }}>⠿</button>
        <strong>{row.label || (text ? 'Tekstblok' : 'Beeldrij')}</strong>
        <div className="visual-tools">
          <button type="button" className="visual-button" disabled={index === 0} aria-label="Rij omhoog"
            onClick={() => change(movePatches(row._key, rows[index - 1]._key, ['layout'], rows))}>↑</button>
          <button type="button" className="visual-button" disabled={index === rows.length - 1} aria-label="Rij omlaag"
            onClick={() => change(movePatches(row._key, rows[index + 1]._key, ['layout'], rows))}>↓</button>
        </div>
      </div>
      {text ? <div className="visual-fields">
        <input aria-label="Tussenkop" placeholder="Tussenkop" value={row.heading || ''} onChange={(event) => update([...path, 'heading'], event.target.value)}/>
        <textarea aria-label="Tekstblok" rows={3} value={row.text || ''} onChange={(event) => update([...path, 'text'], event.target.value)}/>
      </div> : <>
        <div className="visual-thumbnails">
          {(row.items || []).map((item) => mediaTile(item, row.items, [...path, 'items'], row))}
        </div>
        <div className="visual-tools">
          <Upload accept="image/*,video/mp4,.mp4" multiple onFiles={(files) => addToLayout(files, row._key)}>Voeg toe aan rij</Upload>
          {row.items?.length > 1 && <button className="visual-button" type="button" onClick={() => arrange(row)}>Zet naast elkaar</button>}
        </div>
      </>}
      <details className="visual-details">
        <summary>Witruimte en zichtbaarheid</summary>
        <Slider label="Witruimte boven" max={48} value={row.spaceBefore ?? (text ? 2 : 0)}
          onChange={(value) => update([...path, 'spaceBefore'], value)}/>
        <Slider label="Witruimte onder" max={48} value={row.spaceAfter ?? 2}
          onChange={(value) => update([...path, 'spaceAfter'], value)}/>
        <div className="visual-tools">
          <label><input type="checkbox" checked={row.hidden === true} onChange={(event) => update([...path, 'hidden'], event.target.checked)}/> Verberg dit blok</label>
          {!text && <label><input type="checkbox" checked={row.booklet === true} onChange={(event) => update([...path, 'booklet'], event.target.checked)}/> Opnemen in het boekje</label>}
          {text && <button className="visual-button visual-danger" type="button" onClick={() => change([unset(path)])}>Verwijder tekstblok</button>}
        </div>
        {!text && row.booklet === true && <label className="visual-fields">Bijschrift bij het boekje
          <input value={row.bookletCaption || ''} onChange={(event) => update([...path, 'bookletCaption'], event.target.value)}/>
        </label>}
      </details>
    </section>
  }

  function coverField(field, label) {
    return <section className="visual-cover">
      <strong>{label}</strong>
      <div className="visual-cover-image"><Thumbnail src={thumbnail(project[field])}/></div>
      <div className="visual-tools">
        <Upload accept="image/*" onFiles={(files) => replace(files, [field], 'image')}>{project[field]?.asset ? 'Vervang' : 'Voeg beeld toe'}</Upload>
        {project[field]?.asset && <button type="button" className="visual-button visual-danger"
          onClick={() => change([unset([field])])}>Verwijder</button>}
      </div>
    </section>
  }

  function setTitle(event) {
    if (project.slug?.current) return
    const current = event.target.value.normalize('NFKD').replace(/\p{Diacritic}/gu, '').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 96).replace(/-$/, '')
    if (current) update(['slug'], {_type: 'slug', current})
  }

  return <div className="visual-workspace">
    <div className="visual-editor" aria-label="Projecteditor">
      <div className="visual-editor-header">
        <h2>Project bewerken</h2>
        <p>Wijzigingen worden als concept opgeslagen.</p>
      </div>
      {feedback && <p className="visual-feedback" role="status">{feedback}</p>}
      <fieldset disabled={!editing}>
        <div className="visual-fields">
          <label>Titel<input value={project.title || ''} onBlur={setTitle} onKeyDown={(event) => {if (event.key === 'Enter') event.target.blur()}}
            onChange={(event) => update(['title'], event.target.value)}/></label>
          <div className="visual-fields-inline">
            <label>Categorie<select aria-label="Categorie" value={project.category?._ref || ''} onChange={(event) => change(event.target.value
              ? [set({_type: 'reference', _ref: event.target.value}, ['category'])] : [unset(['category'])])}>
              <option value="">Kies categorie</option>
              {source.data?.categories.map(({_id, title}) => <option key={_id} value={_id}>{title}</option>)}
            </select></label>
            <label>Weergave<select aria-label="Weergave" value={mode} onChange={(event) => update(['presentation'], event.target.value)}>
              <option value="detail">Projectpagina</option><option value="gallery">Galerij</option><option value="single">Los beeld / video</option>
            </select></label>
          </div>
          {mode === 'detail' && <label>Inleiding<textarea rows={2} value={project.projectText || ''}
            onChange={(event) => update(['projectText'], event.target.value)}/></label>}
        </div>

        <details className="visual-details visual-cover-section" open={!project.cover?.asset || mode === 'single' || undefined}>
          <summary>Omslagen{thumbnail(project.cover) && <img src={thumbnail(project.cover)} alt="" />}</summary>
          <div className="visual-covers">
            {coverField('cover', 'Hoofdbeeld')}
            {coverField('overviewCover', 'Extra omslag voor Work')}
          </div>
          {mode === 'single' && <div className="visual-tools">
            <Upload accept="video/mp4,.mp4" onFiles={(files) => replace(files, ['coverVideo'], 'video')}>
              {project.coverVideo?.asset ? 'Vervang video' : 'Voeg video toe'}
            </Upload>
            {project.coverVideo?.asset && <button className="visual-button visual-danger" type="button"
              onClick={() => change([unset(['coverVideo'])])}>Verwijder video</button>}
          </div>}
        </details>

        {showRows && <section className="visual-composition">
          <h3>{mode === 'detail' ? 'Compositie' : 'Galerij'}</h3>
          <div className="visual-dropzone" onDragOver={(event) => {
            if (editing && event.dataTransfer.types.includes('Files')) event.preventDefault()
          }} onDrop={(event) => {
            if (!editing || !event.dataTransfer.files.length) return
            event.preventDefault()
            addToLayout(Array.from(event.dataTransfer.files))
          }}>
            <Upload accept="image/*,video/mp4,.mp4" multiple onFiles={addToLayout}>Voeg beelden of video’s toe</Upload>
            <span>of sleep bestanden hierheen</span>
            {mode === 'detail' && <button type="button" className="visual-button"
              onClick={() => change(append([{_type: 'portfolioTextRow', _key: key()}], ['layout']))}>Voeg tekstblok toe</button>}
          </div>
          {rows.map(renderRow)}
        </section>}

        {mode === 'gallery' && !galleryUsesRows && <section className="visual-composition">
          <h3>Galerij</h3>
          <Upload accept="image/*,video/mp4,.mp4" multiple
            onFiles={(files) => upload(files, (items) => append(items, ['gallery']))}>Voeg beelden of video’s toe</Upload>
          <div className="visual-thumbnails">
            {gallery.map((item) => mediaTile(item, gallery, ['gallery']))}
          </div>
        </section>}
      </fieldset>
    </div>
    <PortfolioPreview client={client} source={source} document={project} documentId={documentId}
      focusKey={selected?.id} scrollToFocus={!selected?.fromPreview} onMediaEdit={editing ? editPreviewMedia : undefined}/>
  </div>
}

function WorkOrder({projects, readOnly, onChange, thumbnail}) {
  const dragging = useRef(null)
  const move = (from, to) => {
    if (readOnly || from === to || from < 0 || from >= projects.length || to < 0 || to >= projects.length) return
    const order = projects.map(({_id}) => _id)
    const [item] = order.splice(from, 1)
    order.splice(to, 0, item)
    onChange(order)
  }

  return <section className="visual-composition">
    <h3>Projectvolgorde</h3>
    <p>Versleep de projecten. Sla de volgorde op door dit concept te publiceren.</p>
    <div className="visual-thumbnails">
      {projects.map((project, index) => <article key={project._id} className="visual-order-card"
        draggable={!readOnly} onDragStart={(event) => {
          dragging.current = project._id
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', project._id)
        }} onDragEnd={() => { dragging.current = null }}
        onDragOver={(event) => {
          if (!readOnly && dragging.current) event.preventDefault()
        }} onDrop={(event) => {
          event.preventDefault()
          move(projects.findIndex(({_id}) => _id === dragging.current), index)
          dragging.current = null
        }}>
          <div className="visual-cover-image"><Thumbnail src={thumbnail(project.overviewCover || project.cover)}/></div>
          <strong>{project.title}</strong>
          <div className="visual-tools">
            <button type="button" className="visual-button" disabled={index === 0} onClick={() => move(index, index - 1)}
              aria-label={`Verplaats ${project.title} naar voren`}>←</button>
            <button type="button" className="visual-button" disabled={index === projects.length - 1} onClick={() => move(index, index + 1)}
              aria-label={`Verplaats ${project.title} naar achteren`}>→</button>
          </div>
      </article>)}
    </div>
  </section>
}

export function VisualHomeView({document}) {
  const client = usePortfolioClient()
  const source = usePreviewData(client)
  const {readOnly, change} = useDocumentChanges()
  const {imageInfo} = useMemo(() => previewRenderer(client), [client])
  const [page, setPage] = useState('home')
  const settings = document.displayed
  const projects = orderProjects(source.data?.projects || [], settings.workOrder)
  const showsInWork = (project) => !project.hidden && !(project.presentation === 'detail' && project.hideFromWork)
  const workProjects = projects.filter(showsInWork)
  const changeOrder = (order) => {
    let index = 0
    change([set(projects.map((project) => showsInWork(project) ? order[index++] : project._id), ['workOrder'])])
  }

  return <div className="visual-workspace">
    <section className="visual-editor">
      <div className="visual-editor-header">
        <h2>{page === 'home' ? 'Homepage en contact' : 'Work-volgorde'}</h2>
        <p>Wijzigingen worden als concept opgeslagen.</p>
      </div>
      <fieldset className="visual-fields" disabled={readOnly}>
        {page === 'work' ? <WorkOrder projects={workProjects} readOnly={readOnly}
          thumbnail={(image) => imageInfo(image, [480]).image}
          onChange={changeOrder}/> : <>
          {[['homeLead', 'Groot links'], ['homePortrait', 'Staand rechts'], ['homeStudio', 'Onderaan']].map(([field, label]) => (
            <label key={field}>{label}<select aria-label={label} value={settings[field]?._ref || ''} onChange={(event) => change(event.target.value
              ? [set({_type: 'reference', _ref: event.target.value, _weak: true}, [field])] : [unset([field])])}>
              <option value="">Geen project</option>
              {projects.filter(({hidden}) => !hidden).map(({_id, title}) => <option key={_id} value={_id}>{title}</option>)}
            </select></label>
          ))}
          {[['siteName', 'Naam op de site'], ['email', 'E-mail'], ['instagram', 'Instagram-link']].map(([field, label]) => (
            <label key={field}>{label}<input value={settings[field] || ''}
              onChange={(event) => change([set(event.target.value, [field])])}/></label>
          ))}
        </>}
      </fieldset>
    </section>
    <PortfolioPreview client={client} source={source} document={settings} settingsPage={page} setSettingsPage={setPage}/>
  </div>
}
