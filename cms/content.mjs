import {portfolioRenderer} from './portfolio-data.mjs'
import {dataset, projectId} from './config.mjs'

export {portfolioContent} from './portfolio-data.mjs'
export const {publicPortfolio} = portfolioRenderer(projectId, dataset)
