/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import i18next from 'i18next'
import { beforeAll, expect, test, vi } from 'vitest'

import { getLogRequestDetail } from '../../api'
import type { UsageLog } from '../../data/schema'
import { DetailsDialog } from '../dialogs/details-dialog'

vi.mock('../../api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api')>()),
  getLogRequestDetail: vi.fn(),
}))

const getLogRequestDetailMock = vi.mocked(getLogRequestDetail)

const i18nKeys = {
  'Log Details': 'Log Details',
  Consume: 'Consume',
  'Request JSON Body': 'Request JSON Body',
  'Upstream Response Body': 'Upstream Response Body',
  'Loading request detail bodies...': 'Loading request detail bodies...',
  'Failed to load request detail bodies.':
    'Failed to load request detail bodies.',
  'Invalid JSON; showing raw request body.':
    'Invalid JSON; showing raw request body.',
  'Invalid JSON; showing raw response body.':
    'Invalid JSON; showing raw response body.',
}

function makeLog(overrides: Partial<UsageLog> = {}): UsageLog {
  return {
    id: 1,
    user_id: 1,
    created_at: 1,
    type: 2,
    content: '',
    username: 'user',
    token_name: 'token',
    model_name: 'gpt-4o',
    quota: 5000,
    prompt_tokens: 0,
    completion_tokens: 0,
    use_time: 0,
    is_stream: false,
    channel: 1,
    channel_name: '',
    token_id: 1,
    group: 'default',
    ip: '',
    other: JSON.stringify({}),
    request_id: 'req-1',
    upstream_request_id: '',
    request_body: '',
    response_body: '',
    ...overrides,
  }
}

function renderDetails(log: UsageLog) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const freshAt = Date.now() + 60_000
  queryClient.setQueryData(['status'], {}, { updatedAt: freshAt })
  queryClient.setQueryData(
    ['pricing'],
    { data: [], vendors: [] },
    { updatedAt: freshAt }
  )

  render(
    <QueryClientProvider client={queryClient}>
      <DetailsDialog
        log={log}
        isAdmin={false}
        isRoot={false}
        open
        onOpenChange={() => undefined}
      />
    </QueryClientProvider>
  )
  return queryClient
}

// CodeMirror renders plain text nodes, so the visible payload is the rendered
// text of the dialog body.
function dialogText(): string {
  return document.body.textContent ?? ''
}

beforeAll(() => {
  i18next.addResourceBundle('en', 'translation', i18nKeys)
})

test('loads the recorded request and upstream response bodies by request id', async () => {
  getLogRequestDetailMock.mockResolvedValue({
    success: true,
    data: {
      request_id: 'req-1',
      request_body: '{"model":"gpt-4o","messages":[{"role":"user"}]}',
      response_body: 'data: {"id":"chatcmpl-1","choices":[]}\n\ndata: [DONE]\n',
      is_stream: true,
    },
  })
  const queryClient = renderDetails(makeLog())

  await screen.findByText('Request JSON Body')

  expect(getLogRequestDetailMock).toHaveBeenCalledWith('req-1', false)
  // JSON request bodies are pretty-printed for reading.
  expect(dialogText()).toContain('"model": "gpt-4o"')
  // Stream responses stay as the upstream sent them.
  expect(dialogText()).toContain('data: [DONE]')
  expect(screen.getByText('Upstream Response Body')).toBeVisible()
  queryClient.clear()
})

test('keeps the log row body when detail files are unavailable', async () => {
  getLogRequestDetailMock.mockResolvedValue({
    success: false,
    message: 'request detail log directory unavailable',
  })
  const queryClient = renderDetails(
    makeLog({ request_body: '{"prompt":"from row"}' })
  )

  await screen.findByText('Request JSON Body')

  expect(dialogText()).toContain('"prompt": "from row"')
  // A disabled detail log is a normal answer; it must not look like a failure.
  expect(screen.queryByText('Failed to load request detail bodies.')).toBeNull()
  queryClient.clear()
})

test('shows a load failure without hiding the rest of the details', async () => {
  getLogRequestDetailMock.mockRejectedValue(new Error('network down'))
  const queryClient = renderDetails(makeLog())

  await screen.findByText('Failed to load request detail bodies.')

  expect(screen.getByText('Log Details')).toBeVisible()
  expect(screen.queryByText('Request JSON Body')).toBeNull()
  queryClient.clear()
})

test('does not request bodies for logs without a request id', async () => {
  const queryClient = renderDetails(makeLog({ request_id: '' }))

  await screen.findByText('Log Details')

  expect(getLogRequestDetailMock).not.toHaveBeenCalled()
  expect(screen.queryByText('Request JSON Body')).toBeNull()
  queryClient.clear()
})
