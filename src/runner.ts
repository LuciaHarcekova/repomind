import { readdirSync, readFileSync } from 'node:fs'

function files(dir: string, suffix: string) {
  return readdirSync(new URL('../' + dir, import.meta.url))
    .filter(name => name.endsWith(suffix)).sort().map(name => dir + '/' + name)
}

export function plan(seed: number) {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)
    throw new Error('Provide a seed from 0 to 4294967295.')
  const tasks = files('tasks', '.md').filter(path => /^tasks\/T0[1-5]-/.test(path))
  const configs = files('configurations', '.json').map(path => {
    const { id } = JSON.parse(readFileSync(new URL('../' + path, import.meta.url), 'utf8'))
    return { id, path }
  }).filter(c => ['A','B','C'].includes(c.id))
  if (tasks.map(t => t.slice(6,9)).join() !== 'T01,T02,T03,T04,T05' ||
      configs.map(c => c.id).sort().join() !== 'A,B,C')
    throw new Error('Expected one prompt per pilot task and one configuration per ID.')
  let state = seed
  const runs = []
  for (let repetition = 1; repetition <= 3; repetition++) {
    for (const task of tasks) {
      const order = [...configs]
      for (let i = order.length - 1; i > 0; i--) {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0
        const j = Math.floor(state / 2 ** 32 * (i + 1))
        ;[order[i], order[j]] = [order[j], order[i]]
      }
      for (const configuration of order)
        runs.push({ run: runs.length + 1, repetition, task, configuration })
    }
  }
  return { seed, runs }
}

if (import.meta.main) console.log(JSON.stringify(plan(Number(process.argv[2])), null, 2))
