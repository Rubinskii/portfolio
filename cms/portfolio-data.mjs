import imageUrlBuilder from '@sanity/image-url'

const query = `{
  "settings": *[_id == "portfolio.settings"][0] {
    _id, siteName, copyright, email, instagram, experience, education, exhibitions, homeLead, homePortrait, homeStudio, workOrder
  },
  "projects": *[_type == "portfolioProject" && defined(slug.current)] | order(orderRank asc, _id asc) {
    _id, title, "id": slug.current, year, role, client, description, projectText, presentation, hidden, hideFromWork,
    "categoryLabel": category->title, cover, overviewCover, homeThumbnail, overviewThumbnail,
    importedCoverId, importedOverviewId, overviewSize, legacyPreviewSize, homeStyle, workStyle,
    "coverVideo": coverVideo.asset->url,
    "gallery": gallery[]{_key, kind, image, title, legacySize, "video": video.asset->url},
    "layout": layout[]{
      _type, _key, hidden, booklet, bookletCaption, heading, text, width, column, spaceBefore, spaceAfter,
      "items": items[]{_key, kind, image, title, frame, legacySize, "video": video.asset->url}
    }
  }
}`

export async function portfolioContent(client, preview, options) {
  return client.withConfig({perspective: preview ? 'drafts' : 'published'}).fetch(query, {}, options)
}

export function orderProjects(projects, order) {
  if (!order?.length) return projects
  const rank = new Map(order.map((id, index) => [id, index]))
  return [...projects].sort((a, b) => (rank.get(a._id) ?? order.length) - (rank.get(b._id) ?? order.length))
}

export function portfolioRenderer(projectId, dataset) {
  const builder = projectId ? imageUrlBuilder({projectId, dataset}) : null
  const slots = {homeLead: 'lead', homePortrait: 'portrait', homeStudio: 'studio'}
  const videoUrl = (value) => {
    if (!value || typeof value !== 'string') return undefined
    const path = `https://cdn.sanity.io/files/${projectId}/${dataset}/`
    return value.startsWith(path) && /^[a-f0-9]+\.mp4$/i.test(value.slice(path.length)) ? value : undefined
  }

  function imageInfo(source, widths) {
    const asset = source?.asset?._ref
    const match = typeof asset === 'string' && asset.match(/^image-[a-f0-9]+-(\d+)x(\d+)-[a-z0-9]+$/i)
    if (!match) return {}
    const crop = source.crop || {}
    const width = Math.max(1, Math.round(Number(match[1]) * (1 - (crop.left || 0) - (crop.right || 0))))
    const height = Math.max(1, Math.round(Number(match[2]) * (1 - (crop.top || 0) - (crop.bottom || 0))))
    const original = builder.image(source).fit('max').auto('format').quality(83)
    const sizes = [...new Set(widths.map((size) => Math.min(width, size)))]
    const url = (size) => original.width(size).url()
    const hotspot = source.hotspot
    return {
      image: url(sizes[Math.floor((sizes.length - 1) / 2)]),
      srcset: sizes.map((size) => `${url(size)} ${size}w`).join(', '),
      size: [width, height],
      alt: source.alt,
      focus: hotspot ? [
        Math.max(0, Math.min(100, (hotspot.x - (crop.left || 0)) * Number(match[1]) / width * 100)),
        Math.max(0, Math.min(100, (hotspot.y - (crop.top || 0)) * Number(match[2]) / height * 100)),
      ] : undefined,
    }
  }

  function projectMedia(entry, path) {
    const image = imageInfo(entry.image, [360, 640, 1000, 1440, 1920])
    const video = entry.kind === 'video' ? videoUrl(entry.video) : undefined
    if (entry.kind === 'video' ? !video : !image.image) return null
    return {
      ...image, title: entry.title, video, frame: entry.frame,
      size: video ? entry.legacySize || image.size : image.size,
      editPath: `${path}[_key==${JSON.stringify(entry._key)}].${video ? 'video' : 'image'}`,
    }
  }

  function projectLayout(project) {
    return (project.layout || []).filter((row) => !row.hidden).map((row) => {
      const editPath = `layout[_key==${JSON.stringify(row._key)}]`
      if (row._type === 'portfolioTextRow') return {
        type: 'text', heading: row.heading, text: row.text, width: row.width, column: row.column,
        spaceBefore: row.spaceBefore, spaceAfter: row.spaceAfter, editPath: `${editPath}.text`,
      }
      const items = (row.items || []).map((entry) => projectMedia(entry, `${editPath}.items`)).filter(Boolean)
      const booklet = row.booklet === true && items.every((item) => !item.video)
      const bookletCaption = booklet ? row.bookletCaption?.trim() || undefined : undefined
      return {type: 'row', items, booklet: booklet || undefined, bookletCaption, spaceBefore: row.spaceBefore, spaceAfter: row.spaceAfter}
    }).filter((row) => row.type === 'text' ? row.text : row.items.length)
  }

  function entry(project, isCurrentProject, preview) {
    const cover = imageInfo(project.cover, [400, 720, 1100, 1600, 1920])
    const workCover = project.overviewCover || project.cover
    const workImage = imageInfo(workCover, [180, 320, 480, 740, 1024])
    const originalCover = project.cover?.asset?._ref === project.importedCoverId
    const originalWork = workCover?.asset?._ref === project.importedOverviewId
    const uneditedCover = originalCover && !project.cover?.crop && !project.cover?.hotspot
    const uneditedWork = originalWork && !workCover?.crop && !workCover?.hotspot
    const homeThumb = uneditedCover && imageInfo(project.homeThumbnail, [400, 740]).image
    const workThumb = uneditedWork
      ? imageInfo(project.overviewThumbnail || (originalCover && project.homeThumbnail), [180, 320, 480, 740])
      : {}
    const detail = project.presentation === 'detail'
    const galleryMode = project.presentation === 'gallery'
    const layout = (detail && isCurrentProject) || galleryMode ? projectLayout(project) : []
    if (detail && isCurrentProject && !project.layout?.length) {
      if (workImage.image) layout.push({
        type: 'row', items: [{...workImage, frame: {format: 'large', alignment: 'left'}, editPath: project.overviewCover ? 'overviewCover' : 'cover'}],
      })
      for (const media of project.gallery || []) {
        const item = projectMedia(media, 'gallery')
        if (item) layout.push({type: 'row', items: [item]})
      }
    }
    const gallery = galleryMode
      ? (project.gallery || []).map((media) => projectMedia(media, 'gallery')).filter(Boolean)
      : undefined
    const video = videoUrl(project.coverVideo)

    return {
      id: project.id, title: project.title, year: project.year,
      role: project.role, client: project.client, description: project.description, projectText: project.projectText,
      categoryLabel: project.categoryLabel,
      detail, galleryMode, video,
      hideFromWork: detail && project.hideFromWork === true ? true : undefined,
      ...cover, thumbnail: homeThumb || undefined, size: project.legacyPreviewSize || cover.size,
      overviewImage: workThumb.image || workImage.image, overviewSrcset: workThumb.srcset || workImage.srcset,
      overviewSize: (uneditedWork && project.overviewSize) || workImage.size,
      overviewAlt: workImage.alt, overviewFocus: workImage.focus,
      homeStyle: project.homeStyle, workStyle: project.workStyle,
      gallery: galleryMode && (gallery.length ? gallery : layout.flatMap((row) => row.items || [])),
      layout: detail && isCurrentProject ? layout : undefined,
      hidden: preview && project.hidden, editId: preview ? project._id : undefined,
      workCoverPath: preview && (project.overviewCover ? 'overviewCover' : 'cover'),
    }
  }

  function publicPortfolio(data, preview, slug) {
    const visible = orderProjects(data.projects, data.settings?.workOrder)
      .filter((item) => !item.hidden || (preview && item.id === slug))
    const projects = visible.map((item) => entry(item, item.id === slug, preview))
    const {settings} = data
    const known = new Map(visible.map((item) => [item._id, item]))
    const homeSlots = Object.entries(slots).flatMap(([key, slot]) => {
      const item = known.get(settings?.[key]?._ref)
      return item && !item.hidden ? [{id: item.id, slot, editPath: key}] : []
    })
    return {
      source: 'sanity', projects, homeSlots, preview,
      settings: settings ? {
        siteName: settings.siteName, copyright: settings.copyright, email: settings.email,
        instagram: settings.instagram, experience: settings.experience, education: settings.education,
        exhibitions: (settings.exhibitions || []).flatMap((exhibition) => {
          const project = known.get(exhibition.project?._ref)
          if (exhibition.project && (!project || project.hidden)) return []
          return [{title: exhibition.title, id: project?.presentation === 'detail' ? project.id : undefined}]
        }),
        editId: preview ? settings._id : undefined,
      } : null,
    }
  }

  return {publicPortfolio, imageInfo}
}
