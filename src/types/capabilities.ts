export interface BenchmarkTask {
  readonly kind: 'direct-importers'
  /** Full workspace manifest name, including scope. */
  readonly packageName: string
}

export type Evidence = 'imports' | 'calls' | 'impact' | 'manifest'

// Only imports can fully support a direct-importer query.
export type Support =
  | { status: 'supported'; evidence: 'imports' }
  | { status: 'partial'; evidence: Evidence; reason: string }
  | { status: 'unsupported'; reason: string }

export type Capabilities = Readonly<Record<BenchmarkTask['kind'], Support>>
