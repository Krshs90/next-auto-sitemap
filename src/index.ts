export { defineConfig } from './types.js'
export type {
  AlternateRef,
  Changefreq,
  ResolvedConfig,
  RobotsPolicy,
  RobotsTxtOptions,
  SitemapConfig,
  SitemapEntry,
} from './types.js'
export { discoverRoutes, type NextBuildInfo } from './discover.js'
export { generateSitemap, type GenerateOptions, type GenerateResult } from './generate.js'
export { loadConfigFile, resolveConfig, findConfigFile } from './config.js'
export { init, type InitResult } from './init.js'
