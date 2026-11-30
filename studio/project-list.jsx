import React, {useEffect, useMemo, useState} from 'react'
import {usePaneRouter} from 'sanity/structure'
import {useRouter} from 'sanity/router'
import {orderProjects} from '../cms/portfolio-data.mjs'
import {previewRenderer, usePortfolioClient} from './preview.jsx'

function VisualProjectList() {
  const {ChildLink} = usePaneRouter()
  const {navigateIntent} = useRouter()
  const client = usePortfolioClient()
  const {imageInfo} = useMemo(() => previewRenderer(client), [client])
  const [projects, setProjects] = useState(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    let refresh
    const load = () => client.fetch(`{
      "projects": *[_type == "portfolioProject"] | order(orderRank asc, _id asc) {_id, title, cover, overviewCover},
      "order": *[_id == "portfolio.settings"][0].workOrder
    }`).then(({projects, order}) => {
      if (active) {
        setProjects(orderProjects(projects, order || []))
        setFailed(false)
      }
    }).catch(() => { if (active) setFailed(true) })
    load()
    const subscription = client.listen('*[_type in ["portfolioProject", "portfolioSettings"]]', {}, {
      includeResult: false, visibility: 'query',
    }).subscribe({
      next: () => { clearTimeout(refresh); refresh = setTimeout(load, 250) },
      error: () => {}, // The snapshot remains usable if the live connection closes.
    })
    return () => {
      active = false
      clearTimeout(refresh)
      subscription.unsubscribe()
    }
  }, [client, attempt])

  return <div className="visual-project-list">
    <div className="visual-project-list-header">
      <button className="visual-button" type="button" onClick={() => navigateIntent('create', {
        type: 'portfolioProject',
        id: `portfolio.project.${crypto.randomUUID()}`,
      })}>Nieuw project</button>
    </div>
    {failed && <p role="alert">Projecten laden is mislukt. <button onClick={() => setAttempt((count) => count + 1)}>Opnieuw</button></p>}
    {!projects && !failed && <p role="status">Projecten laden…</p>}
    <ul className="visual-project-links">
      {projects?.map(({_id, title, cover, overviewCover}) => {
        const image = imageInfo(overviewCover || cover, [160]).image
        return <li key={_id}><ChildLink childId={_id}>
          {image ? <img src={image} alt="" loading="lazy"/> : <span aria-hidden="true"/>}
          {title || 'Naamloos project'}
        </ChildLink></li>
      })}
    </ul>
  </div>
}

export function projectList(S) {
  return S.listItem().id('orderable-portfolioProject').title('Projecten').schemaType('portfolioProject').child(
    S.component(VisualProjectList).id('orderable-portfolioProject').title('Projecten')
      .canHandleIntent((intent, {type}) => ['create', 'edit'].includes(intent) && type === 'portfolioProject')
      .child((id) => S.defaultDocument({schemaType: 'portfolioProject', documentId: id}).documentId(id)),
  )
}
