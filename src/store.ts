import { createStore, get, update } from 'idb-keyval'

const store = createStore('coffee-journal', 'journal')
export function journalStore<T>(empty: () => T) {
  return {
    async read() {
      return await get<T>('journal', store) ?? empty()
    },
    async change(apply: (journal: T) => T) {
      let saved!: T
      await update<T>('journal', current => {
        saved = apply(current ?? empty())
        return saved
      }, store)
      return saved
    },
  }
}
