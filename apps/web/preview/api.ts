const port = process.env.SPOOL_API_PORT ?? process.env.FREE_FLOW_API_PORT ?? '3817'

export const apiOrigin = 'http://127.0.0.1:' + port
