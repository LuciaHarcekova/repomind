import { isBuiltin } from 'node:module'
import { join, relative, resolve, sep } from 'node:path'
import ts from 'typescript'
import { workspacePackages } from './adapters/workspace-packages.ts'

function valueImport(node: ts.ImportDeclaration) {
  const clause = node.importClause
  if (!clause) return true
  if (clause.isTypeOnly) return false
  const bindings = clause.namedBindings
  return !!clause.name || !bindings || ts.isNamespaceImport(bindings) ||
    !bindings.elements.length || bindings.elements.some(element => !element.isTypeOnly)
}

function sortedGraph(edges: Map<string, Set<string>>) {
  return Object.fromEntries([...edges.keys()].sort().map(name => [name, [...edges.get(name)!].sort()]))
}

export function groundTruth(directory: string) {
  const root = resolve(directory)
  const packages = workspacePackages(root)
  const byName = new Map(packages.map(pkg => [pkg.name, pkg]))
  if (!packages.length || byName.size !== packages.length) throw new Error('Expected unique workspace packages')
  const owner = (path: string) => packages.find(pkg => path.startsWith(pkg.dir + sep))
  const direct = new Map(packages.map(pkg => [pkg.name, new Set<string>()]))
  const reverse = new Map(packages.map(pkg => [pkg.name, new Set<string>()]))
  const unresolved: { file: string; line: number; specifier: string }[] = []

  const fail = (error: ts.Diagnostic): never => {
    throw new Error(ts.flattenDiagnosticMessageText(error.messageText, '\n'))
  }
  const config = ts.getParsedCommandLineOfConfigFile(join(root, 'tsconfig.json'), {}, {
    ...ts.sys, onUnRecoverableConfigFileDiagnostic: fail,
  })
  if (!config) throw new Error('Missing tsconfig.json')
  if (config.errors.length) fail(config.errors[0])
  const program = ts.createProgram(config.fileNames, {
    ...config.options, noResolve: true, noLib: true, types: [],
  })
  const errors = program.getSyntacticDiagnostics()
  if (errors.length) fail(errors[0])

  for (const source of program.getSourceFiles()) {
    if (source.isDeclarationFile) continue
    const file = relative(root, source.fileName)
    const from = owner(file)
    if (!from) continue
    for (const node of source.statements) {
      if (!ts.isImportDeclaration(node) || !valueImport(node) || !ts.isStringLiteral(node.moduleSpecifier)) continue
      const specifier = node.moduleSpecifier.text
      if (isBuiltin(specifier)) continue
      const resolved = ts.resolveModuleName(specifier, source.fileName, config.options, ts.sys).resolvedModule
      let target = resolved && owner(relative(root, resolved.resolvedFileName))
      // Unlinked npm workspaces can still expose a concrete local entry point.
      const pkg = byName.get(specifier)
      if (!target && pkg && typeof pkg.entry === 'string') {
        const entry = join(root, pkg.dir, pkg.entry)
        if (owner(relative(root, entry)) === pkg && ts.sys.fileExists(entry)) target = pkg
      }
      if (!target) {
        if (!resolved || !resolved.isExternalLibraryImport || pkg) {
          unresolved.push({ file, line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1, specifier })
        }
        continue
      }
      if (target.name === from.name) continue
      direct.get(from.name)!.add(target.name)
      reverse.get(target.name)!.add(from.name)
    }
  }
  return { direct: sortedGraph(direct), reverse: sortedGraph(reverse), unresolved }
}

if (import.meta.main) {
  const graph = groundTruth(process.argv[2] ?? 'fixtures/typescript-monorepo')
  console.log(JSON.stringify(graph, null, 2))
  if (graph.unresolved.length) process.exitCode = 1
}
