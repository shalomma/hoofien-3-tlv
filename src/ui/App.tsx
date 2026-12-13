import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type FormEvent,
} from 'react'
import { createViewerScene, type Pose, type ViewerScene } from '../scene/viewer'
import { routes, routeFromHash, type Route } from '../scene/routes'
import { activeDesign, addItem, duplicateItem, patchItem, removeItem, type ItemEdit } from '../model/commands'
import { ORIGINAL_ID, type Item } from '../model/types'
import { libraryStore, useLibrary } from '../store/library'
import { STORAGE_KEY } from '../storage/local'
import { DesignsDialog, SaveNotice, type DesignRequest } from './Designs'
import './viewer.css'
import { EditorToolbar, FurniturePanel, type EditorPanel } from './Editor'
import { fromCm, type Floor } from '../model/plan'
import type { CatalogChoice } from '../model/catalog'
import './designs.css'
import './editor.css'

const compact = '(max-width:740px), (max-height:540px) and (orientation:landscape)'
const finishColors = ['#bdb8b1', '#dbba90', '#79543c']
type Panel = '' | 'rooms' | 'settings'

export function App() {
  const [view, setView] = useState(routeFromHash)
  const [editorFloor, setEditorFloor] = useState<Floor | null>(null)
  const [editorPanel, setEditorPanel] = useState<EditorPanel>(null)
  const [problem, showProblem] = useState('')
  const [notice, setNotice] = useState('')
  const editing = editorFloor !== null
  const entry = useRef<{ view: Route; walking: boolean; panning: boolean; expanded: boolean; pose: Pose }>(null)
  const restorePose = useRef<Pose>(null)
  const width = useLibrary((state) => state.library.widthCm)
  const design = useLibrary((state) => activeDesign(state.library))
  const dirty = useLibrary((state) => state.dirty)
  const [designRequest, setDesignRequest] = useState<DesignRequest | null>(null)
  const seenDesign = useRef(design.id)
  const [expanded, setExpanded] = useState(false)
  const [walking, setWalking] = useState(false)
  const [panning, setPanning] = useState(false)
  const [furniture, setFurniture] = useState(true)
  const [finishes, setFinishes] = useState({ lower: 0, upper: 1 })
  const [panel, setPanel] = useState<Panel>('')
  const [reference, setReference] = useState<{ file: string; alt: string } | null>(null)
  const [graphicsError, setGraphicsError] = useState('')
  const scene = useRef<ViewerScene>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const stickRef = useRef<HTMLButtonElement>(null)
  const thumbRef = useRef<HTMLSpanElement>(null)
  const dockRef = useRef<HTMLDivElement>(null)
  const scaleRef = useRef<HTMLDialogElement>(null)
  const widthRef = useRef<HTMLInputElement>(null)
  const floor = editorFloor ?? routes[view].floor
  const inner = !editing && (walking || view !== floor)
  const selectedId = useLibrary((state) => state.selectedId)
  const selected = design.items.find((item) => item.id === selectedId && item.floor === floor)
  const activeRoute = editorFloor ?? view
  const finish = finishes[floor]
  const expandLabel = expanded ? 'Restore view' : 'Expand view'
  const action = inner ? 'look around' : 'orbit'
  const hint = panning
    ? 'Drag to pan · Turn off Pan to ' + action
    : 'Drag to ' + action + ' · Right-drag to pan · Scroll to zoom'
  const canvasLabel = walking
    ? 'Walk through the apartment. Drag to look around. Move with the joystick, WASD or arrow keys.'
    : '3D apartment. Drag to ' + (panning ? 'pan' : action) + '. Use two fingers to pan and pinch to zoom.'

  useLayoutEffect(() => {
    try {
      const controller = createViewerScene(
        canvasRef.current!,
        stickRef.current!,
        thumbRef.current!,
        activeDesign(libraryStore.getState().library),
        {
          select(item, inspect) {
            libraryStore.getState().select(item?.id ?? null)
            showProblem('')
            if (inspect) setEditorPanel('inspector')
            else if (!item) setEditorPanel((current) => (current === 'inspector' ? null : current))
          },
          move(item) {
            try {
              libraryStore.getState().edit((items) => patchItem(items, item.id, { x: item.x, z: item.z }))
            } catch (error) {
              showProblem((error as Error).message)
            }
          },
          notice: setNotice,
        },
      )
      scene.current = controller
      return () => {
        controller.dispose()
        scene.current = null
      }
    } catch (error) {
      console.error(error)
      setGraphicsError('The 3D view needs WebGL. The reference plan and photos are still available.')
    }
  }, [])

  useLayoutEffect(() => {
    document.body.classList.toggle('expanded', expanded && !editing)
    document.body.classList.toggle('editing', editing)
    return () => document.body.classList.remove('expanded', 'editing')
  }, [expanded, editing])

  const latestFinish = useRef(finish)
  latestFinish.current = finish
  useLayoutEffect(() => {
    scene.current?.change(activeRoute, walking && !editing, width, latestFinish.current, false, editing)
    const saved = restorePose.current
    if (!editing && saved) {
      scene.current?.restore(saved)
      scene.current?.setPan(entry.current?.panning ?? false)
      entry.current = null
      restorePose.current = null
    } else setPanning(false)
  }, [activeRoute, walking, width, editing])
  useLayoutEffect(() => {
    scene.current?.setDesign(design)
  }, [design])
  useLayoutEffect(() => {
    if (editing) scene.current?.select(selected)
  }, [editing, activeRoute, selected])
  useLayoutEffect(() => {
    if (seenDesign.current !== design.id) {
      setReference(null)
      showProblem('')
      setNotice('')
      if (editing && design.id === ORIGINAL_ID) {
        entry.current = null
        setView(floor)
        if (location.hash !== '#' + floor) history.replaceState(null, '', '#' + floor)
        setEditorFloor(null)
        setEditorPanel(null)
      }
      seenDesign.current = design.id
    }
  }, [design.id, editing, floor])
  useEffect(() => {
    const storage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return
      try {
        if (event.storageArea !== window.localStorage) return
      } catch {
        return
      }
      libraryStore.getState().externalChange(event.newValue)
    }
    addEventListener('storage', storage)
    return () => removeEventListener('storage', storage)
  }, [])
  useEffect(() => {
    if (!dirty) return
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    addEventListener('beforeunload', beforeUnload)
    return () => removeEventListener('beforeunload', beforeUnload)
  }, [dirty])
  useLayoutEffect(() => {
    scene.current?.setFinish(finish)
  }, [finish])
  useLayoutEffect(() => {
    scene.current?.setFurniture(editing || furniture)
  }, [furniture, editing])
  useLayoutEffect(() => {
    scene.current?.setBlocked(!!reference || !!panel || !!designRequest)
    if (panel === 'rooms')
      dockRef.current
        ?.querySelector('footer [aria-pressed=true]')
        ?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [reference, panel, designRequest])

  useEffect(() => {
    const media = matchMedia(compact)
    const close = () => {
      if (!media.matches) {
        setPanel('')
        setExpanded(false)
      }
    }
    media.addEventListener('change', close)
    return () => media.removeEventListener('change', close)
  }, [])

  useEffect(() => {
    const hash = () => {
      const next = routeFromHash()
      if (editing) {
        scene.current?.plan.cancel()
        setEditorFloor(null)
        setEditorPanel(null)
        libraryStore.getState().select(null)
      } else if (next === view) {
        scene.current?.reset()
        setPanning(false)
      }
      entry.current = null
      setView(next)
      setReference(null)
      setPanel('')
    }
    addEventListener('hashchange', hash)
    return () => removeEventListener('hashchange', hash)
  }, [view, editing])
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (panel && !dockRef.current?.contains(event.target as Node)) setPanel('')
    }
    const escape = (event: KeyboardEvent) => {
      if (editing || event.key !== 'Escape' || event.defaultPrevented || document.querySelector('dialog[open]'))
        return
      if (panel) {
        dockRef.current?.querySelector<HTMLButtonElement>('[aria-controls="' + panel + '"]')?.focus()
        setPanel('')
      } else if (expanded) setExpanded(false)
      else if (reference) setReference(null)
      else if (walking) setWalking(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [expanded, panel, reference, walking, editing])

  function navigate(next: Route) {
    if (panel === 'rooms')
      dockRef.current?.querySelector<HTMLButtonElement>('[aria-controls=rooms]')?.focus({ preventScroll: true })
    setPanel('')
    setReference(null)
    if (!walking) setExpanded(false)
    if (view === next) {
      scene.current?.reset()
      setPanning(false)
    }
    setView(next)
    if (location.hash !== '#' + next) history.replaceState(null, '', '#' + next)
  }

  function toggleReference() {
    setPanel('')
    const file = walking ? 'apt.jpeg' : routes[view].file
    setReference(
      reference
        ? null
        : {
            file,
            alt: file === 'apt.jpeg' ? 'Original two-floor apartment plan' : routes[view].name + ' photograph',
          },
    )
  }

  function toggleWalk() {
    setReference(null)
    setWalking(!walking)
  }

  function togglePan() {
    scene.current?.setPan(!panning)
    setPanning(!panning)
  }

  function togglePanel(next: Panel) {
    setPanel(panel === next ? '' : next)
  }

  function toggleExpanded() {
    setPanel('')
    setExpanded(!expanded)
  }

  function changeFinish(event: ChangeEvent<HTMLSelectElement>) {
    setReference(null)
    setFinishes({ ...finishes, [floor]: Number(event.currentTarget.value) })
  }

  function toggleFurniture() {
    setReference(null)
    setFurniture(!furniture)
  }

  function openScale() {
    widthRef.current!.value = String(width)
    scaleRef.current?.showModal()
  }

  function applyScale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    libraryStore.getState().setWidth(widthRef.current!.valueAsNumber)
    scaleRef.current?.close()
  }

  function beginEditing() {
    const controller = scene.current
    if (!controller) return
    entry.current = { view, walking, panning, expanded, pose: controller.pose() }
    setReference(null)
    setPanel('')
    setWalking(false)
    setExpanded(false)
    setEditorPanel(null)
    setNotice('')
    setEditorFloor(routes[view].floor)
  }

  function doneEditing() {
    scene.current?.plan.cancel()
    const saved = entry.current
    if (saved && routes[saved.view].floor === floor) {
      restorePose.current = saved.pose
      setView(saved.view)
      setWalking(saved.walking)
      setPanning(saved.panning)
      setExpanded(saved.expanded)
    } else {
      setView(floor)
      if (location.hash !== '#' + floor) history.replaceState(null, '', '#' + floor)
      entry.current = null
    }
    setEditorFloor(null)
    setEditorPanel(null)
    libraryStore.getState().select(null)
  }

  function switchEditorFloor(next: Floor) {
    if (next === floor) return
    scene.current?.plan.cancel()
    libraryStore.getState().select(null)
    setEditorPanel((current) => (current === 'inspector' ? null : current))
    showProblem('')
    setNotice('')
    setEditorFloor(next)
  }

  function run(edit: ItemEdit) {
    showProblem('')
    setNotice('')
    try {
      libraryStore.getState().edit(edit)
      return true
    } catch (error) {
      showProblem((error as Error).message)
      return false
    }
  }

  function focus(item: Item) {
    libraryStore.getState().select(item.id)
    showProblem('')
    setNotice('')
    scene.current?.plan.focus(item)
  }

  function newItem(command: (id: string) => ItemEdit) {
    const id = crypto.randomUUID()
    if (!run(command(id))) return
    const item = activeDesign(libraryStore.getState().library).items.find((candidate) => candidate.id === id)
    if (!item) return
    focus(item)
    setEditorPanel('inspector')
  }

  function addFurniture(catalogId: CatalogChoice) {
    const center = scene.current!.plan.center()
    newItem((id) => (items) => addItem(items, catalogId, floor, center, width, id))
  }

  function duplicate() {
    if (selected) newItem((id) => (items) => duplicateItem(items, selected.id, width, id))
  }

  function patch(changes: Parameters<typeof patchItem>[2]) {
    return !!selected && run((items) => patchItem(items, selected.id, changes))
  }

  function nudge(x: number, z: number) {
    if (selected) patch({ x: selected.x + fromCm(x, width), z: selected.z + fromCm(z, width) })
  }

  function remove() {
    if (selected) run((items) => removeItem(items, selected.id))
  }

  function historyAction(action: 'undo' | 'redo') {
    scene.current?.plan.cancel()
    libraryStore.getState()[action]()
    showProblem('')
    setNotice('')
  }

  useEffect(() => {
    if (!editing) return
    function shortcut(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        document.querySelector('dialog[open]') ||
        (event.target instanceof Element && event.target.closest('input,select,textarea,[contenteditable]'))
      )
        return
      if (event.key === 'Escape') {
        event.preventDefault()
        if (scene.current?.plan.cancel()) return
        if (editorPanel) setEditorPanel(null)
        else libraryStore.getState().select(null)
        setNotice('')
        return
      }
      if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())) {
        event.preventDefault()
        historyAction(event.shiftKey || event.key.toLowerCase() === 'y' ? 'redo' : 'undo')
        return
      }
      if (!selected || event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'Backspace' || event.key === 'Delete') {
        event.preventDefault()
        remove()
        return
      }
      const offsets: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      }
      const offset = offsets[event.key]
      if (offset) {
        event.preventDefault()
        const step = event.shiftKey ? 10 : 1
        nudge(offset[0] * step, offset[1] * step)
      }
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  })

  function openDesigns() {
    setPanel('')
    setDesignRequest({ kind: 'manager' })
  }

  return (
    <>
      <header hidden={expanded || editing}>
        <h1>
          <svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M2 9 16 2l14 7v14l-14 7L2 23zM2 9l14 7 14-7M16 16v14M2 16l14 7 14-7M9 5.5l14 7v7" />
          </svg>
          Hoofien 3
        </h1>
        <nav aria-label="Floor">
          <button data-view="lower" aria-pressed={floor === 'lower'} onClick={() => navigate('lower')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="m2 8 10-5 10 5-10 5z" />
              <path fill="currentColor" d="m2 15 4-2 6 3 6-3 4 2-10 5z" />
            </svg>
            Lower floor
          </button>
          <button data-view="upper" aria-pressed={floor === 'upper'} onClick={() => navigate('upper')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path fill="currentColor" d="m2 8 10-5 10 5-10 5z" />
              <path d="m2 15 4-2 6 3 6-3 4 2-10 5z" />
            </svg>
            Upper floor
          </button>
        </nav>
        <button id="reference" onClick={toggleReference}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 3h18v18H3zM3 14h5m4 0h9M12 3v5m0 4v2" />
          </svg>
          <span>{reference ? 'Back to 3D' : inner && !walking ? 'View photo' : 'View plan'}</span>
        </button>
      </header>
      {editing && (
        <EditorToolbar
          design={design}
          floor={floor}
          setFloor={switchEditorFloor}
          panel={editorPanel}
          setPanel={(next) => {
            setEditorPanel(next)
            showProblem('')
            setNotice('')
          }}
          designs={openDesigns}
          done={doneEditing}
          history={historyAction}
        />
      )}
      <main className={`${inner ? 'interior' : ''} ${walking ? 'walking' : ''} ${editing ? 'plan-editor' : ''}`}>
        <div id="stage">
          <canvas
            ref={canvasRef}
            aria-label={editing ? 'Overhead furniture plan. Select an item or use the Items list.' : canvasLabel}
          />
          {editing && (
            <>
              <div className="plan-tools">
                <button
                  type="button"
                  className="editor-icon"
                  aria-label="Zoom in plan"
                  title="Zoom in plan"
                  onClick={() => scene.current?.zoom(1.18)}
                >
                  +
                </button>
                <button
                  type="button"
                  className="editor-icon"
                  aria-label="Zoom out plan"
                  title="Zoom out plan"
                  onClick={() => scene.current?.zoom(1 / 1.18)}
                >
                  −
                </button>
                <button
                  type="button"
                  aria-label="Fit floor"
                  title="Fit floor"
                  onClick={() => {
                    scene.current?.reset()
                    scene.current?.select(selected)
                  }}
                >
                  Fit
                </button>
                {selected && !editorPanel && (
                  <button type="button" onClick={() => setEditorPanel('inspector')}>
                    Inspect
                  </button>
                )}
              </div>
              {(notice || (!editorPanel && problem)) && (
                <p className="plan-notice" role="status">
                  {notice || problem}
                </p>
              )}
            </>
          )}
        </div>
        <section id="spec" hidden={editing || !!reference || expanded}>
          <h2>{routes[view].name}</h2>
          <span id="dims" role="status">
            ≈ {(width / 100).toFixed(2)} m wide · {floor === 'upper' ? '2.47' : '2.44'} m ceiling
          </span>
          <button id="scale" onClick={openScale} title="Adjust estimated scale">
            Adjust scale
          </button>
        </section>
        <div id="tools" hidden={editing || !!reference}>
          <button id="plus" onClick={() => scene.current?.zoom(1.18)} aria-label="Zoom in" title="Zoom in">
            <svg viewBox="0 0 24 24">
              <path d="M5 12h14M12 5v14" />
            </svg>
          </button>
          <button id="minus" onClick={() => scene.current?.zoom(1 / 1.18)} aria-label="Zoom out" title="Zoom out">
            <svg viewBox="0 0 24 24">
              <path d="M5 12h14" />
            </svg>
          </button>
          <button
            id="reset"
            onClick={() => {
              scene.current?.reset()
              setPanning(false)
            }}
            aria-label="Reset view"
            title="Reset view"
          >
            <svg viewBox="0 0 24 24">
              <path d="M3 4v6h6M3.5 10a8.5 8.5 0 1 1 1 7" />
            </svg>
          </button>
        </div>
        <div id="guide" hidden={editing || !!reference}>
          <b>Move with WASD or arrow keys</b>
          <span>Drag to look around</span>
        </div>
        <button
          id="stick"
          hidden={editing || !!reference}
          ref={stickRef}
          aria-label="Drag to move"
          title="Drag to move"
          tabIndex={-1}
        >
          <svg aria-hidden="true" viewBox="0 0 96 96">
            <path d="m43 14 5-5 5 5M43 82l5 5 5-5M14 43l-5 5 5 5m68-10 5 5-5 5" />
          </svg>
          <span id="thumb" ref={thumbRef}></span>
        </button>
        <div id="modes" hidden={editing || !!reference}>
          <button
            id="pan"
            aria-pressed={panning}
            onClick={() => togglePan()}
            title="Pan with one finger or left drag"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="M3 12h18M6 9l-3 3 3 3m12-6 3 3-3 3M12 3v18M9 6l3-3 3 3M9 18l3 3 3-3" />
            </svg>
            Pan
          </button>
          <button id="walk" onClick={toggleWalk}>
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <circle cx="13" cy="4" r="2" />
              <path d="m5 13 2-4 5-1 4 5h3m-7-5-2 7 5 3 1 4m-6-7-2 4-4 2" />
            </svg>
            <svg aria-hidden="true" viewBox="0 0 24 24">
              <path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10" />
            </svg>
            <span>{walking ? 'Explore' : 'Walk'}</span>
          </button>
        </div>
        <div id="hint" hidden={editing || !!reference}>
          <span>{hint}</span>
        </div>
        <img
          hidden={!reference}
          id="photo"
          src={reference ? '/assets/images/' + reference.file : undefined}
          alt={reference?.alt ?? ''}
        />
        <div id="design-actions" hidden={editing}>
          <button
            type="button"
            onClick={openDesigns}
            aria-label={'Designs. Active design ' + design.name}
            title="Designs"
          >
            <span className="design-action-label">Designs</span>
            <strong>{design.name}</strong>
          </button>
          <button
            type="button"
            aria-label="Edit furniture"
            title="Edit furniture"
            onClick={() => {
              if (design.id === ORIGINAL_ID) setDesignRequest({ kind: 'copy', edit: true })
              else beginEditing()
            }}
          >
            <span>
              Edit<span className="design-action-label"> furniture</span>
            </span>
          </button>
        </div>
        {!editing && <SaveNotice open={openDesigns} />}
        {editing && editorPanel && (
          <FurniturePanel
            panel={editorPanel}
            floor={floor}
            items={design.items.filter((item) => item.floor === floor)}
            selected={selected}
            width={width}
            problem={problem}
            showProblem={showProblem}
            close={() => setEditorPanel(null)}
            thumbnail={scene.current!.thumbnail}
            add={addFurniture}
            focus={focus}
            inspect={() => setEditorPanel('inspector')}
            patch={patch}
            nudge={nudge}
            duplicate={duplicate}
            remove={remove}
          />
        )}
      </main>
      <div id="dock" hidden={editing} ref={dockRef} data-open={panel}>
        <div id="actions">
          <button aria-expanded={panel === 'rooms'} aria-controls="rooms" onClick={() => togglePanel('rooms')}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z" />
            </svg>
            Rooms
          </button>
          <button
            aria-expanded={panel === 'settings'}
            aria-controls="settings"
            onClick={() => togglePanel('settings')}
            hidden={editing || !!reference}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M3 7h4m6 0h8M3 17h8m6 0h4" />
              <circle cx="10" cy="7" r="3" />
              <circle cx="14" cy="17" r="3" />
            </svg>
            Customize
          </button>
          <button
            id="expand"
            hidden={editing || !!reference}
            aria-label={expandLabel}
            title={expandLabel}
            aria-pressed={expanded}
            onClick={toggleExpanded}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6" />
            </svg>
          </button>
        </div>
        <div
          id="settings"
          hidden={editing || !!reference}
          style={{ '--finish': finishColors[finish] } as CSSProperties}
        >
          <label>
            <select id="finish" aria-label="Floor finish" value={finish} onChange={changeFinish}>
              <option value={0}>Grey tile</option>
              <option value={1}>Light oak</option>
              <option value={2}>Walnut</option>
            </select>
            <svg viewBox="0 0 24 24">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </label>
          <button id="furniture" aria-pressed={furniture} onClick={toggleFurniture}>
            Furniture
          </button>
        </div>
        <footer id="rooms" aria-label="Room views">
          <button data-view="living" aria-pressed={view === 'living'} onClick={() => navigate('living')}>
            <img src="/assets/images/floor-1-window.jpeg" alt="" />
            <span>Living room</span>
          </button>
          <button data-view="kitchen" aria-pressed={view === 'kitchen'} onClick={() => navigate('kitchen')}>
            <img src="/assets/images/floor-1-kitchen.jpeg" alt="" />
            <span>Kitchen</span>
          </button>
          <button data-view="bedroom" aria-pressed={view === 'bedroom'} onClick={() => navigate('bedroom')}>
            <img src="/assets/images/floor-2-parents.jpeg" alt="" />
            <span>Primary bedroom</span>
          </button>
          <button data-view="room1" aria-pressed={view === 'room1'} onClick={() => navigate('room1')}>
            <img src="/assets/images/floor-2-room-2.jpeg" alt="" />
            <span>Room 1</span>
          </button>
          <button data-view="room2" aria-pressed={view === 'room2'} onClick={() => navigate('room2')}>
            <img src="/assets/images/floor-2-room-1.jpeg" alt="" />
            <span>Room 2</span>
          </button>
        </footer>
      </div>
      <dialog ref={scaleRef} id="modal" aria-labelledby="scaleTitle">
        <h2 id="scaleTitle">Calibrate the plan</h2>
        <p>
          The balcony opening spans about 650 pixels across and 376 pixels high in the photo. Assuming it reaches
          the 2.44 m ceiling and spans the room, that suggests a width of about 4.2 m.
        </p>
        <p>
          The drawing marks 2.44 m and 2.47 m ceilings and a 2.70 m floor rise. The JPEG has no reliable print
          size. Horizontal dimensions are estimates.
        </p>
        <form onSubmit={applyScale}>
          <label htmlFor="width">Living room width in centimetres</label>
          <div className="row">
            <input
              type="number"
              name="width"
              id="width"
              ref={widthRef}
              defaultValue={420}
              min="250"
              max="700"
              required
              aria-describedby="note"
            />
            <button type="submit">Apply</button>
            <button type="button" id="cancel" onClick={() => scaleRef.current?.close()}>
              Cancel
            </button>
          </div>
          <p id="note">
            Measure between the finished side walls. This changes the estimated widths, depths and distances in
            every design. Furniture keeps its place on the plan and heights stay fixed.
          </p>
        </form>
      </dialog>
      {designRequest && (
        <DesignsDialog initial={designRequest} close={() => setDesignRequest(null)} enterEditor={beginEditing} />
      )}
      {graphicsError && (
        <p className="graphics-error" role="alert">
          {graphicsError}
        </p>
      )}
    </>
  )
}
