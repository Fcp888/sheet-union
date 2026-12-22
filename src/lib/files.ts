import { readBook, supported, type Book } from './workbook'

export type LocalFile = { path: string; file: File }

async function walk(entry: FileSystemEntry): Promise<LocalFile[]> {
  if (entry.isFile) {
    const path = entry.fullPath.replace(/^\//, '')
    if (!supported(path)) return []
    const file = await new Promise<File>((resolve, reject) =>
      (entry as FileSystemFileEntry).file(resolve, reject),
    )
    return [{ path, file }]
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader()
  const files: LocalFile[] = []
  // Directory readers on Chromium paginate at 100 entries.
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject),
    )
    if (!batch.length) return files
    for (const child of batch) files.push(...(await walk(child)))
  }
}

export function fileList(files: FileList) {
  return Array.from(files, (file) => ({ path: file.webkitRelativePath || file.name, file }))
}

export async function dropped(dt: DataTransfer) {
  const entries = Array.from(dt.items, (item) => item.webkitGetAsEntry?.()).filter((e) => !!e)
  if (!entries.length) return fileList(dt.files)
  return (await Promise.all(entries.map(walk))).flat()
}

export async function parseFiles(files: LocalFile[], current: Book[], progress: (label: string) => void) {
  const names = new Set(current.map((b) => b.file))
  const books: Book[] = []
  for (const { path, file } of files.filter((f) => supported(f.path))) {
    let name = path,
      n = 2
    while (names.has(name)) name = path.replace(/(\.[^.]+)$/, ' (' + n++ + ')$1')
    names.add(name)
    progress(name)
    try {
      books.push({ ...readBook(path, await file.arrayBuffer()), file: name })
    } catch {
      books.push({ file: name, sheets: [], selected: 0, failure: true })
    }
    await new Promise((resolve) => setTimeout(resolve, 0))
  }
  return books
}
