// Node 24 development adapter. Each server/test owns a fresh database.
import { DatabaseSync } from 'node:sqlite'
import { readdirSync, readFileSync } from 'node:fs'

export function localDatabase() {
  const sqlite = new DatabaseSync(':memory:')
  const folder = new URL('.', import.meta.url)
  for (const file of readdirSync(folder).sort()) {
    if (/^\d{4}-.+\.sql$/.test(file)) sqlite.exec(readFileSync(new URL(file, folder), 'utf8'))
  }

  // Implement only the D1 calls used by the Worker. SQLite's changes()
  // reports the last write even after a read, so skip it for SELECTs.
  const changes = sqlite.prepare('SELECT changes() AS n')
  function prepare(sql) {
    const query = sqlite.prepare(sql)
    function bind(...args) {
      function execute() {
        const results = query.all(...args).map(row => ({...row}))
        const count = /^\s*SELECT\b/i.test(sql) ? 0 : changes.get().n
        return { success: true, results, meta: { changes: count } }
      }
      return {
        bind, execute,
        async first(column) {
          const row = query.get(...args)
          if (!row) return null
          return column === undefined ? {...row} : row[column]
        },
        async run() { return execute() },
        async all() { return execute() }
      }
    }
    return bind()
  }
  return {
    prepare,
    async batch(statements) {
      sqlite.exec('BEGIN')
      try {
        const results = statements.map(statement => statement.execute())
        sqlite.exec('COMMIT')
        return results
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    },
    close() { sqlite.close() }
  }
}
