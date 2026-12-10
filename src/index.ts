import { createApp } from './app.js'
import { logInfo } from './lib/logger.js'

const app = createApp()

export default {
  fetch: app.fetch,
  async scheduled(controller, _env, _ctx) {
    logInfo({
      message: 'scheduled reconciliation tick',
      cron: controller.cron,
      scheduledTime: controller.scheduledTime,
    })
  },
} satisfies ExportedHandler<Env>
