import axios from 'axios'
import type { ActionResult, Actor, Command, ErrorResponse, Snapshot } from './domain'

const http = axios.create({ baseURL: '/api/', headers: { 'X-Hub': 'demo' }, timeout: 20000 })
const actorHeaders = (id: number) => ({ 'X-Actor': String(id) })

export const api = {
  people: async () => (await http.get<Actor[]>('people')).data,
  snapshot: async (id: number) => (await http.get<Snapshot>('snapshot', { headers: actorHeaders(id) })).data,
  async execute(id: number, command: Command, token: string) {
    const response = await http.post<ActionResult>('actions', command, {
      headers: { ...actorHeaders(id), 'Idempotency-Key': token },
    })
    if (!Number.isSafeInteger(response.data.id)) throw Error('无法确认提交结果，请重试。')
    return response.data.id
  },
  async download(id: number, file: number) {
    return (await http.get<Blob>('materials/' + file, { headers: actorHeaders(id), responseType: 'blob' }))
      .data
  },
}

export function message(error: unknown) {
  if (axios.isAxiosError<ErrorResponse>(error))
    return error.response?.data?.message || '连接失败，请检查服务并重试。'
  return error instanceof Error ? error.message : '请求失败，请重试。'
}
