export { defineConfig } from './types.js'
export type {
  AlternateRef,
  Changefreq,
  ResolvedConfig,
  RobotsPolicy,
  RobotsTxtOptions,
  SitemapConfig,
  SitemapEntry,
  SitemapImage,
  SitemapNews,
  SitemapVideo,
  LlmsTxtOptions,
} from './types.js'
export { buildLlmsTxt, readPageMeta } from './llms.js'
export { buildUrlset, buildIndex } from './xml.js'
export { discoverRoutes, type NextBuildInfo } from './discover.js'
export { generateSitemap, type GenerateOptions, type GenerateResult } from './generate.js'
export {
  checkSitemap,
  extractSitemapLocs,
  hasNoindexHeader,
  hasNoindexMeta,
  type CheckIssue,
  type CheckIssueKind,
  type CheckOptions,
  type CheckResult,
} from './check.js'
export { loadConfigFile, resolveConfig, findConfigFile } from './config.js'
export { init, type InitResult } from './init.js'
