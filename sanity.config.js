import {defineConfig} from 'sanity'
import {structureTool} from 'sanity/structure'
import {presentationTool, defineLocations} from 'sanity/presentation'
import {orderableDocumentListDeskItem} from '@sanity/orderable-document-list'
import {schemaTypes} from './studio/schema.mjs'

const siteUrl = process.env.SANITY_STUDIO_PREVIEW_URL || 'http://localhost:8000'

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
  },
  plugins: [
    structureTool({
      title: 'Inhoud',
      structure: (S, context) => S.list().title('Portfolio').items([
        orderableDocumentListDeskItem({type: 'portfolioProject', title: 'Projecten · versleep voor volgorde', S, context}),
        S.documentTypeListItem('portfolioCategory').title('Categorieën'),
        S.listItem().title('Homepage en contact').child(
          S.document().schemaType('portfolioSettings').documentId('portfolio.settings'),
        ),
      ]),
    }),
    presentationTool({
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
    }),
  ],
})
