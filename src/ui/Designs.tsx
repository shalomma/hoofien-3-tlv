import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { activeDesign, suggestedName } from '../model/commands'
import { ORIGINAL } from '../model/original'
import { ORIGINAL_ID, type Design, type DesignExport } from '../model/types'
import { decodeExport, encodeExport } from '../storage/codec'
import { libraryStore, useLibrary } from '../store/library'

type Request =
  | { kind: 'manager' }
  | { kind: 'copy'; source?: Design; edit?: boolean }
  | { kind: 'rename'; design: Design }
  | { kind: 'import'; document: DesignExport }
  | { kind: 'delete'; design: Design }
  | { kind: 'reload' | 'overwrite' | 'reset' }

export type DesignRequest = Extract<Request, { kind: 'manager' | 'copy' }>

export function download(data: string, name: string) {
  const url = URL.createObjectURL(new Blob([data], { type: 'application/json;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function SaveNotice({ open }: { open: () => void }) {
  const status = useLibrary((state) => state.status)
  const message = status.kind === 'failed'
    ? 'Unsaved changes'
    : status.kind === 'stale'
      ? 'Storage changed in another tab'
      : status.kind === 'recovery' ? 'Saved data needs attention' : ''
  return (
    <>
      <span className="save-announcement" role="status">{message}</span>
      {message && <button className="save-warning" type="button" onClick={open}>{message}</button>}
    </>
  )
}

const titles = {
  manager: 'Designs',
  copy: 'Create editable copy',
  rename: 'Rename design',
  import: 'Import design',
  delete: 'Delete design?',
  reload: 'Reload from storage?',
  overwrite: 'Overwrite saved data?',
  reset: 'Reset saved data?',
}

export function DesignsDialog({
  initial,
  close,
  enterEditor,
}: {
  initial: DesignRequest
  close: () => void
  enterEditor: () => void
}) {
  const library = useLibrary((state) => state.library)
  const status = useLibrary((state) => state.status)
  const dirty = useLibrary((state) => state.dirty)
  const formDialog = useRef<HTMLDialogElement>(null)
  const focusTarget = useRef<HTMLElement>(null)
  const firstAction = useRef<HTMLButtonElement>(null)
  const nameInput = useRef<HTMLInputElement>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const fileRead = useRef(0)
  const [request, setRequest] = useState<Request>(initial)
  const [error, setError] = useState('')
  const [name, setName] = useState(() =>
    suggestedName(library, initial.kind === 'copy' ? initial.source?.name : undefined),
  )

  useLayoutEffect(() => {
    focusTarget.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const dialog = formDialog.current!
    dialog.showModal()
    return () => {
      dialog.close()
      focusTarget.current?.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (nameInput.current) {
      nameInput.current.focus()
      nameInput.current.select()
    } else firstAction.current?.focus()
  }, [request])

  function open(next: Request) {
    setError('')
    const snapshot = libraryStore.getState().library
    if (next.kind === 'copy') setName(suggestedName(snapshot, next.source?.name))
    if (next.kind === 'rename') setName(next.design.name)
    if (next.kind === 'import') setName(suggestedName(snapshot, next.document.design.name, true))
    setRequest(next)
  }

  function cancel() {
    if (initial.kind === 'manager' && request.kind !== 'manager') open({ kind: 'manager' })
    else close()
  }

  function apply(event: FormEvent) {
    event.preventDefault()
    const state = libraryStore.getState()
    try {
      switch (request.kind) {
        case 'copy':
          state.create(name, request.source?.id)
          close()
          if (request.edit) enterEditor()
          break
        case 'import':
          state.importDesign(name, request.document.design)
          close()
          break
        case 'rename':
          state.rename(request.design.id, name)
          open({ kind: 'manager' })
          break
        case 'delete':
          state.remove(request.design.id)
          if (state.library.activeId === request.design.id) close()
          else open({ kind: 'manager' })
          break
        case 'reload':
          state.reload()
          open({ kind: 'manager' })
          break
        case 'reset':
          state.reset()
          open({ kind: 'manager' })
          break
        case 'overwrite':
          state.overwrite()
          open({ kind: 'manager' })
          break
      }
    } catch (failure) {
      setError((failure as Error).message)
    }
  }

  async function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const attempt = ++fileRead.current
    try {
      const document = decodeExport(await file.text())
      if (attempt === fileRead.current) open({ kind: 'import', document })
    } catch (failure) {
      if (attempt === fileRead.current) setError((failure as Error).message)
    }
  }

  function exportDesign(design: Design) {
    const fileName = design.name.replace(/[^\p{L}\p{N}_.-]+/gu, '-')
    download(encodeExport(design, library.widthCm), (fileName || 'design') + '.json')
  }

  const active = activeDesign(library)
  const ordered = [ORIGINAL, ...[...library.designs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))]
  const hasName = request.kind === 'copy' || request.kind === 'rename' || request.kind === 'import'
  const explanations = {
    reload: dirty
      ? 'Reload this browser’s saved designs and discard your unsaved edits.'
      : 'Load the designs currently saved by this browser.',
    overwrite:
      'Replace the designs in browser storage with the library in this tab. Export any design you want to keep first.',
    reset:
      'Clear this browser’s saved library and start from Original. Any temporary designs in this tab will also be discarded.',
  }

  return (
    <dialog
      ref={formDialog}
      className="designs-dialog"
      aria-labelledby="designs-title"
      onCancel={(event) => {
        event.preventDefault()
        cancel()
      }}
    >
      <h2 id="designs-title">{titles[request.kind]}</h2>
      {request.kind === 'manager' ? (
        <>
          <p>
            Viewing <strong>{active.name}</strong>. Designs are saved in this browser at this address. Export a
            copy before clearing site data or changing devices.
          </p>
          <div className="row">
            <button ref={firstAction} type="button" onClick={() => open({ kind: 'copy' })}>
              New design
            </button>
            <button type="button" onClick={() => fileInput.current?.click()}>
              Import JSON
            </button>
            <input
              ref={fileInput}
              hidden
              type="file"
              accept=".json,application/json"
              aria-label="Import design file"
              onChange={importFile}
            />
          </div>
          {status.kind === 'saved' && <p role="status">Saved on this device</p>}
          {status.kind === 'failed' && (
            <div className="storage-banner" role="status">
              <strong>Unsaved changes</strong>
              <p>{status.message}</p>
              <div className="row">
                <button onClick={() => libraryStore.getState().retry()}>Retry</button>
                <button onClick={() => exportDesign(active)}>Export active design</button>
              </div>
            </div>
          )}
          {status.kind === 'stale' && (
            <div className="storage-banner" role="status">
              <strong>Storage changed in another tab</strong>
              <p>Automatic saves are paused.</p>
              <div className="row">
                <button onClick={() => open({ kind: 'reload' })}>Reload from storage</button>
                <button onClick={() => open({ kind: 'overwrite' })}>Overwrite saved data</button>
                <button onClick={() => exportDesign(active)}>Export active design</button>
              </div>
            </div>
          )}
          {status.kind === 'recovery' && (
            <div className="storage-banner" role="status">
              <strong>Saved data needs attention</strong>
              <p>{status.message} Changes in this tab are temporary.</p>
              <div className="row">
                {status.raw !== null && (
                  <button onClick={() => download(status.raw!, 'hoofien-3-raw-backup.json')}>
                    Download raw data
                  </button>
                )}
                <button onClick={() => open({ kind: 'reload' })}>Reload from storage</button>
                <button onClick={() => open({ kind: 'reset' })}>Reset saved data</button>
              </div>
            </div>
          )}
          {error && (
            <p className="inline-error" role="alert">
              {error}
            </p>
          )}
          <ul className="design-list">
            {ordered.map((design) => (
              <li key={design.id}>
                <div className="design-list-heading">
                  <button
                    type="button"
                    aria-pressed={design.id === active.id}
                    onClick={() => {
                      libraryStore.getState().activate(design.id)
                      close()
                    }}
                  >
                    {design.name}
                    {design.id === ORIGINAL_ID && <span aria-label="Locked">🔒</span>}
                  </button>
                  {design.id !== ORIGINAL_ID && (
                    <time dateTime={design.updatedAt}>{new Date(design.updatedAt).toLocaleString()}</time>
                  )}
                </div>
                <div className="row" role="group" aria-label={'Actions for ' + design.name}>
                  <button onClick={() => open({ kind: 'copy', source: design })}>Duplicate</button>
                  <button onClick={() => exportDesign(design)}>Export JSON</button>
                  {design.id !== ORIGINAL_ID && (
                    <>
                      <button onClick={() => open({ kind: 'rename', design })}>Rename</button>
                      <button onClick={() => open({ kind: 'delete', design })}>Delete</button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <button type="button" onClick={close}>
            Close
          </button>
        </>
      ) : (
        <form onSubmit={apply}>
          {request.kind === 'copy' && <p>Start with both floors of {request.source?.name ?? 'Original'}.</p>}
          {request.kind === 'import' && request.document.widthCm !== library.widthCm && (
            <p>
              The file uses {request.document.widthCm} cm. This apartment uses {library.widthCm} cm. The imported
              layout keeps its plan proportions at your current scale.
            </p>
          )}
          {request.kind === 'delete' && (
            <p>
              Delete <strong>{request.design.name}</strong> from this browser? This action cannot be undone.
            </p>
          )}
          {(request.kind === 'reload' || request.kind === 'overwrite' || request.kind === 'reset') && (
            <p>{explanations[request.kind]}</p>
          )}
          {hasName && (
            <label className="name-field">
              Design name
              <input
                ref={nameInput}
                value={name}
                aria-invalid={!!error}
                aria-describedby={error ? 'design-error' : undefined}
                onChange={(event) => {
                  setName(event.target.value)
                  setError('')
                }}
              />
            </label>
          )}
          {error && (
            <p id="design-error" role="alert" className="inline-error">
              {error}
            </p>
          )}
          <div className="row">
            <button ref={firstAction} type="button" onClick={cancel}>
              Cancel
            </button>
            <button
              type="submit"
              className={
                request.kind === 'delete' || request.kind === 'overwrite' || request.kind === 'reset'
                  ? 'danger'
                  : ''
              }
            >
              {request.kind === 'copy'
                ? 'Create copy'
                : request.kind === 'rename'
                  ? 'Save name'
                  : request.kind === 'import'
                    ? 'Import copy'
                    : request.kind === 'delete'
                      ? 'Delete design'
                      : request.kind === 'reset'
                        ? 'Reset saved data'
                        : request.kind === 'overwrite'
                          ? 'Overwrite saved data'
                          : 'Reload from storage'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  )
}
