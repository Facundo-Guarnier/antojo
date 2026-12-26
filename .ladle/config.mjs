export default {
  // El registro de puertos es `guarnold-hub/PUERTOS.md`. `hmrPort` propio: sin él, dos Ladle a la vez chocan.
  port: 61004,
  hmrPort: 21004,
  stories: 'src/stories/**/*.stories.{ts,tsx}',
  viteConfig: '.ladle/vite.config.ts',
  addons: { a11y: true },
}
