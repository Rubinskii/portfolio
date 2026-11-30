import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'
import {presentationTool, defineLocations} from 'sanity/presentation'
import {VisualHomeView, VisualProjectView} from './studio/project-editor.jsx'
import {projectList} from './studio/project-list.jsx'
import {schemaTypes} from './studio/schema.mjs'

const siteUrl = process.env.SANITY_STUDIO_PREVIEW_URL || 'http://localhost:8000'
const publicSiteUrl = process.env.SANITY_STUDIO_PUBLIC_URL

export default defineConfig({
  name: 'erde',
  title: 'ERDE Portfolio',
  projectId: process.env.SANITY_STUDIO_PROJECT_ID,
  dataset: process.env.SANITY_STUDIO_DATASET || 'production',
  schema: {
    types: schemaTypes,
    templates: (templates) => templates.filter(({schemaType}) => schemaType !== 'portfolioSettings'),
  },
  document: {
    actions: (actions, {schemaType}) => schemaType === 'portfolioSettings'
      ? actions.filter(({action}) => ['publish', 'discardChanges', 'restore'].includes(action))
      : actions,
    productionUrl: async (previous, {document}) => {
      if (!publicSiteUrl) return previous
      if (document._type === 'portfolioSettings') return publicSiteUrl
      if (document._type !== 'portfolioProject' || document.hidden || !document.slug?.current) return previous
      const id = encodeURIComponent(document.slug.current)
      const path = document.presentation === 'detail' ? `project.html?id=${id}` : `work.html#${id}`
      return new URL(path, publicSiteUrl).href
    },
  },
  plugins: [
    structureTool({
      title: 'Inhoud',
      defaultDocumentNode: (S, {schemaType}) => {
        if (schemaType === 'portfolioProject' || schemaType === 'portfolioSettings') {
          const VisualView = schemaType === 'portfolioProject' ? VisualProjectView : VisualHomeView
          return S.document().views([
            S.view.component(VisualView).id('visual').title('Visueel'),
            S.view.form().title('Gegevens'),
          ])
        }
        return S.document()
      },
      structure: (S) => S.list().title('Portfolio').items([
        projectList(S),
        S.documentTypeListItem('portfolioCategory').title('Categorieën'),
        S.listItem().id('homepage-en-contact').title('Homepage, Work en contact').child(
          S.defaultDocument({schemaType: 'portfolioSettings', documentId: 'portfolio.settings'}).documentId('portfolio.settings'),
        ),
      ]),
    }),
    ...(!publicSiteUrl ? [presentationTool({
      title: 'Live voorbeeld',
      previewUrl: {
        initial: siteUrl,
        previewMode: {enable: '/api/preview/enable', shareAccess: false},
      },
      allowOrigins: [new URL(siteUrl).origin],
      resolve: {
        mainDocuments: [
          {route: '/', filter: '_id == "portfolio.settings"'},
          {route: '/index.html', filter: '_id == "portfolio.settings"'},
        ],
        locations: {
          portfolioProject: defineLocations({
            select: {title: 'title', slug: 'slug.current', presentation: 'presentation'},
            resolve: (doc) => ({
              locations: doc?.slug ? [
                {title: doc.title, href: doc.presentation === 'detail'
                  ? `/project.html?id=${encodeURIComponent(doc.slug)}`
                  : `/work.html#${encodeURIComponent(doc.slug)}`},
              ] : [],
            }),
          }),
          portfolioSettings: defineLocations({locations: [{title: 'Homepage', href: '/'}]}),
        },
      },
    })] : []),
  ],
})
