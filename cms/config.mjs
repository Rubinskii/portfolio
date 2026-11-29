import {createClient} from '@sanity/client'

export const apiVersion = '2025-06-30'
export const projectId = process.env.SANITY_STUDIO_PROJECT_ID?.trim()
export const dataset = process.env.SANITY_STUDIO_DATASET?.trim() || 'production'

export function sanityClient(token) {
  if (!projectId || !token) throw new Error('Vul het Sanity-project-ID en de bijbehorende API-token in.')
  return createClient({projectId, dataset, token, apiVersion, useCdn: false, perspective: 'published'})
}
