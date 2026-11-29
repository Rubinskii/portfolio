import {defineCliConfig} from 'sanity/cli'

export default defineCliConfig({
  project: {basePath: process.env.SANITY_STUDIO_PUBLIC_URL ? '/' : '/studio'},
  api: {
    projectId: process.env.SANITY_STUDIO_PROJECT_ID,
    dataset: process.env.SANITY_STUDIO_DATASET || 'production',
  },
  deployment: {autoUpdates: false},
})
