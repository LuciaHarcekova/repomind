Which internal workspace packages are reachable from both Compass Electron
(<electron-root>) and Data Explorer Web (<web-root>) through manifests?

Follow direct and transitive dependencies declared in package.json
under dependencies. Exclude development and external packages.

For each shared package, give its name, repository path, and one
dependency chain from each application. Cite the manifest path and
line number for each link. Flag any unresolved dependencies.

Do not modify files.
