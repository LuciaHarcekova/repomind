import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { parseProcesses, sampler, storage } from '../src/resources.ts'

test('macOS counters preserve spaces in paths and convert KiB and CPU time', () => {
  assert.deepEqual(parseProcesses('  12  9  100  1:02.03 /tool with spaces'), [
    { pid: 12, parent: 9, rssBytes: 102400, cpuMs: 62030, command: '/tool with spaces' },
  ])
})

test('sample simultaneous memory and cumulative CPU without counting unrelated processes', () => {
  const meter = sampler(10, new Set([10, 11]), '/tool')
  meter.add(parseProcesses(`
  13 12 15 0:00.03 /worker
  12 10 10 0:00.02 /tool
  11 1 800 0:08.00 /tool
  14 10 100 0:00.01 /bin/ps
  15 1 100 0:00.02 /other`))
  meter.add(parseProcesses(`
  12 10 5 0:00.04 /tool
  16 1 10 0:00.02 /tool`))
  assert.deepEqual(meter.result(), {
    samples: 2, processes: 3, detachedSeen: true, peakRssBytes: 25 * 1024, cpuMs: 90,
  })
})

test('missing samples fail instead of reporting zero memory', () => {
  assert.throws(() => sampler(1, new Set()).result(), /No tool processes/)
})

test('storage distinguishes graph files from activity databases and logs', t => {
  const dir = mkdtempSync(join(tmpdir(), 'repomind-storage-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'activity.db'), '12345')
  assert.throws(() => storage(dir), /index not found/)
  writeFileSync(join(dir, 'daemon.log'), '1')
  writeFileSync(join(dir, 'workspace-fixture.db'), '123')
  writeFileSync(join(dir, 'workspace-fixture.db-wal'), '12')
  assert.deepEqual(storage(dir), { indexBytes: 5, cacheBytes: 11 })
})
