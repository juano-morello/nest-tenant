import { defineConfig } from 'vitepress'
import { withMermaid } from 'vitepress-plugin-mermaid'

export default withMermaid(defineConfig({
  title: '@juanomorello/nest-tenant',
  description: 'PostgreSQL multi-tenant isolation for NestJS',

  themeConfig: {
    search: {
      provider: 'local',
    },

    nav: [
      { text: 'Getting Started', link: '/getting-started/installation' },
      { text: 'Guides', link: '/guides/resolvers' },
      { text: 'API Reference', link: '/api/tenant-module' },
      { text: 'Architecture', link: '/architecture/overview' },
    ],

    sidebar: {
      '/getting-started/': [
        {
          text: 'Getting Started',
          items: [
            { text: 'Installation', link: '/getting-started/installation' },
            { text: 'Quick Start', link: '/getting-started/quick-start' },
            { text: 'Configuration', link: '/getting-started/configuration' },
          ],
        },
      ],
      '/guides/': [
        {
          text: 'Guides',
          items: [
            { text: 'Resolvers', link: '/guides/resolvers' },
            { text: 'Tenant Guard', link: '/guides/guard' },
            { text: 'Bypass RLS', link: '/guides/bypass-rls' },
            { text: 'Events', link: '/guides/events' },
            { text: 'Multi-Strategy', link: '/guides/multi-strategy' },
            { text: 'CLI', link: '/guides/cli' },
          ],
        },
        {
          text: 'ORM Adapters',
          collapsed: false,
          items: [
            { text: 'Overview', link: '/guides/orm-adapters/' },
            { text: 'TypeORM', link: '/guides/orm-adapters/typeorm' },
            { text: 'Prisma', link: '/guides/orm-adapters/prisma' },
            { text: 'Drizzle', link: '/guides/orm-adapters/drizzle' },
          ],
        },
      ],
      '/api/': [
        {
          text: 'API Reference',
          items: [
            { text: 'TenantModule', link: '/api/tenant-module' },
            { text: 'TenantContext', link: '/api/tenant-context' },
            { text: 'Decorators', link: '/api/decorators' },
            { text: 'Errors', link: '/api/errors' },
            { text: 'Events', link: '/api/events' },
          ],
        },
      ],
      '/architecture/': [
        {
          text: 'Architecture',
          items: [
            { text: 'Overview', link: '/architecture/overview' },
          ],
        },
      ],
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/juanomorello/nest-tenant' },
    ],
  },

  mermaid: {},
}))

