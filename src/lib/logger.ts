export interface LogPayload {
  message: string
  [key: string]: unknown
}

export function logInfo(payload: LogPayload): void {
  console.log(
    JSON.stringify({
      level: 'info',
      timestamp: new Date().toISOString(),
      ...payload,
    })
  )
}

export function logError(payload: LogPayload): void {
  console.error(
    JSON.stringify({
      level: 'error',
      timestamp: new Date().toISOString(),
      ...payload,
    })
  )
}
