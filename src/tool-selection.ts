import { parseArgs } from 'node:util'
import { modes, primaryModes } from './tool-registry.ts'

export function selectTools(args = process.argv.slice(2)) {
  const { values } = parseArgs({ args, options: { tools: { type: 'string', multiple: true } } })
  const requested = (values.tools ?? ['all']).flatMap(value => value.split(',').map(id => id.trim()))
  const available = primaryModes.map(mode => mode.tool.id)
  const all = requested.length === 1 && requested[0] === 'all'
  if (!all && requested.some(id => !available.some(tool => tool === id)))
    throw new Error('Choose --tools all or comma-separated tool IDs from ' + available.join(', '))
  const selected = primaryModes.filter(mode => all || requested.includes(mode.tool.id))
  const ids = selected.map(mode => mode.tool.id)
  return { ids, primary: selected, modes: modes.filter(mode => ids.includes(mode.tool.id)) }
}
