import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { catalog, variants, type CatalogId } from '../model/catalog'
import { HISTORY_LIMIT, useLibrary } from '../store/library'
import { CEILING, LIMIT, fromCm, toCm, type Floor } from '../model/plan'
import type { Design, Item } from '../model/types'

export type EditorPanel = 'catalog' | 'items' | 'inspector' | 'help' | null
type Patch = Partial<Pick<Item, 'width' | 'depth' | 'height' | 'yawDeg' | 'color'>>
type Action = 'undo' | 'redo'

const swatches = [
  ['Ivory', '#e7e1d6'],
  ['Oak', '#d8b78e'],
  ['Rust', '#b35439'],
  ['Rose', '#e4c6b9'],
  ['Sage', '#93b0a6'],
  ['Navy', '#506875'],
  ['Charcoal', '#303337'],
  ['Teal', '#2e6d76'],
]

export function EditorToolbar({
  design,
  floor,
  setFloor,
  panel,
  setPanel,
  designs,
  done,
  history,
}: {
  design: Design
  floor: Floor
  setFloor: (floor: Floor) => void
  panel: EditorPanel
  setPanel: (panel: EditorPanel) => void
  designs: () => void
  done: () => void
  history: (action: Action) => void
}) {
  const past = useLibrary((state) => state.past.length)
  const future = useLibrary((state) => state.future.length)
  const status = useLibrary((state) => state.status.kind)
  const statusText =
    status === 'saved'
      ? 'Saved on this device'
      : status === 'failed'
        ? 'Unsaved changes'
        : status === 'stale'
          ? 'Saves paused'
          : status === 'recovery'
            ? 'Temporary session'
            : 'Stored locally'
  return (
    <header className="editor-toolbar" aria-label="Furniture editor">
      <div className="editor-title">
        <button
          type="button"
          onClick={designs}
          aria-label={'Designs. Active design ' + design.name}
          title="Designs"
        >
          {design.name}
        </button>
        <span role="status" className="editor-save">
          {statusText}
        </span>
      </div>
      <div className="editor-floors" role="group" aria-label="Editing floor">
        <button
          type="button"
          aria-label="Lower floor"
          aria-pressed={floor === 'lower'}
          onClick={() => setFloor('lower')}
        >
          Lower<span> floor</span>
        </button>
        <button
          type="button"
          aria-label="Upper floor"
          aria-pressed={floor === 'upper'}
          onClick={() => setFloor('upper')}
        >
          Upper<span> floor</span>
        </button>
      </div>
      <div className="editor-actions">
        <button
          type="button"
          aria-pressed={panel === 'catalog'}
          aria-label="Add furniture"
          onClick={() => setPanel(panel === 'catalog' ? null : 'catalog')}
        >
          Add<span> furniture</span>
        </button>
        <button
          type="button"
          aria-pressed={panel === 'items'}
          onClick={() => setPanel(panel === 'items' ? null : 'items')}
        >
          Items
        </button>
        <button
          type="button"
          className="editor-icon"
          aria-label="Undo"
          title="Undo"
          disabled={!past}
          onClick={() => history('undo')}
        >
          <HistoryIcon />
        </button>
        <button
          type="button"
          className="editor-icon"
          aria-label="Redo"
          title="Redo"
          disabled={!future}
          onClick={() => history('redo')}
        >
          <HistoryIcon redo />
        </button>
        <button
          type="button"
          className="editor-icon"
          aria-label="Editor help"
          title="Editor help"
          aria-pressed={panel === 'help'}
          onClick={() => setPanel(panel === 'help' ? null : 'help')}
        >
          ?
        </button>
        <button type="button" className="editor-done" onClick={done}>
          Done
        </button>
      </div>
    </header>
  )
}

function HistoryIcon({ redo = false }: { redo?: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" style={redo ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="m9 5-5 5 5 5M4 10h10a6 6 0 0 1 6 6v2" />
    </svg>
  )
}

export function itemLabels(items: readonly Item[]) {
  const totals = new Map<CatalogId, number>()
  const seen = new Map<CatalogId, number>()
  const labels = new Map<string, string>()
  for (const item of items) totals.set(item.catalogId, (totals.get(item.catalogId) ?? 0) + 1)
  for (const item of items) {
    const index = (seen.get(item.catalogId) ?? 0) + 1
    seen.set(item.catalogId, index)
    labels.set(item.id, catalog[item.catalogId].label + (totals.get(item.catalogId)! > 1 ? ' ' + index : ''))
  }
  return labels
}

const formatNumber = (value: number) => String(Number(value.toFixed(2)))

function NumericField({
  label,
  value,
  unit,
  apply,
  clear,
}: {
  label: string
  value: number
  unit: string
  apply: (raw: number) => boolean
  clear: () => void
}) {
  const display = formatNumber(value)
  const [draft, setDraft] = useState(display)
  const [invalid, setInvalid] = useState(false)
  useEffect(() => {
    setDraft(display)
    setInvalid(false)
  }, [display])
  function commit() {
    if (draft === display) {
      setInvalid(false)
      return
    }
    const raw = draft.trim()
    const number = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) ? Number(raw) : NaN
    const success = apply(number)
    setInvalid(!success)
    if (success) setDraft(display)
  }
  function keyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault()
      commit()
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      setDraft(display)
      setInvalid(false)
      clear()
    }
  }
  return (
    <label className="measurement-field">
      <span>{label}</span>
      <span>
        <input
          aria-label={label + ' (' + unit + ')'}
          inputMode="decimal"
          value={draft}
          aria-invalid={invalid}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={keyDown}
        />
        <span aria-hidden="true">{unit}</span>
      </span>
    </label>
  )
}

function FinishPicker({ item, label, apply }: { item: Item; label: string; apply: (color: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const input = ref.current!
    input.value = item.color
    const change = () => apply(input.value)
    input.addEventListener('change', change)
    return () => input.removeEventListener('change', change)
  }, [apply, item.color])
  return (
    <fieldset className="finish-picker">
      <legend>{label} color</legend>
      <div className="swatches">
        {swatches.map(([name, color]) => (
          <button
            type="button"
            key={color}
            className="swatch"
            title={name}
            aria-label={name}
            aria-pressed={item.color === color}
            onClick={() => apply(color)}
            style={{ backgroundColor: color }}
          />
        ))}
      </div>
      <label className="custom-color">
        Custom color
        <input ref={ref} type="color" defaultValue={item.color} />
      </label>
    </fieldset>
  )
}

export function FurniturePanel({
  panel,
  close,
  floor,
  items,
  selected,
  width,
  problem,
  showProblem,
  add,
  focus,
  inspect,
  patch,
  nudge,
  duplicate,
  remove,
}: {
  panel: Exclude<EditorPanel, null>
  close: () => void
  floor: Floor
  items: readonly Item[]
  selected?: Item
  width: number
  problem: string
  showProblem: (problem: string) => void
  add: (id: CatalogId) => void
  focus: (item: Item) => void
  inspect: () => void
  patch: (patch: Patch) => boolean
  nudge: (x: number, z: number) => void
  duplicate: () => void
  remove: () => void
}) {
  const labels = itemLabels(items)
  const headings = {
    catalog: 'Add furniture',
    items: 'Items',
    inspector: selected ? (labels.get(selected.id) ?? 'Selected item') : 'Selection',
    help: 'Editor help',
  }
  const categories = [...new Set(variants.map((id) => catalog[id].category))]
  const maxHeight = CEILING[floor]

  function dimension(key: 'width' | 'depth' | 'height', value: number) {
    const calibration = key === 'height' ? undefined : width
    const units = fromCm(value, calibration)
    const max = key === 'height' ? maxHeight : LIMIT.horizontalMax
    if (!Number.isFinite(value) || units < LIMIT.min - 0.00001 || units > max + 0.00001) {
      showProblem(
        'Enter a size between ' +
          formatNumber(toCm(LIMIT.min, calibration)) +
          ' and ' +
          formatNumber(toCm(max, calibration)) +
          ' cm.',
      )
      return false
    }
    return patch({ [key]: units })
  }

  return (
    <aside className="furniture-panel" aria-label={headings[panel]}>
      <div className="furniture-heading">
        <h2>{headings[panel]}</h2>
        <button
          type="button"
          className="editor-icon"
          aria-label="Collapse panel"
          title="Collapse panel"
          onClick={close}
        >
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="m5 9 7 7 7-7" />
          </svg>
        </button>
      </div>
      <div className="furniture-scroll" key={panel + (panel === 'inspector' ? (selected?.id ?? '') : '')}>
        {problem && (
          <p className="inline-error" role="alert">
            {problem}
          </p>
        )}
        {panel === 'catalog' &&
          categories.map((category) => (
            <section key={category} className="catalog-category">
              <h3>{category}</h3>
              {variants
                .filter((id) => catalog[id].category === category)
                .map((id) => {
                  const entry = catalog[id]
                  return (
                    <button
                      className="catalog-entry"
                      key={id}
                      onClick={() => add(id)}
                      type="button"
                      aria-label={'Add ' + entry.label}
                    >
                      <span className="catalog-swatch" style={{ backgroundColor: entry.color }} />
                      <span>
                        {entry.label}
                        <small>
                          {[toCm(entry.width, width), toCm(entry.depth, width), toCm(entry.height)]
                            .map(Math.round)
                            .join(' × ')}{' '}
                          cm
                        </small>
                      </span>
                    </button>
                  )
                })}
            </section>
          ))}
        {panel === 'items' && (
          <div className="item-list">
            {items.map((item) => (
              <button
                type="button"
                key={item.id}
                aria-pressed={selected?.id === item.id}
                onClick={() => {
                  focus(item)
                  inspect()
                }}
              >
                <span className="catalog-swatch" style={{ backgroundColor: item.color }} />
                {labels.get(item.id)}
              </button>
            ))}
            {!items.length && <p>This floor is empty. Add furniture to get started.</p>}
          </div>
        )}
        {panel === 'inspector' && selected && (
          <div className="inspector">
            <p className="item-dimension-note">Estimated dimensions</p>
            <div className="measurements">
              <NumericField
                clear={() => showProblem('')}
                label="Width"
                unit="cm"
                value={toCm(selected.width, width)}
                apply={(value) => dimension('width', value)}
              />
              <NumericField
                clear={() => showProblem('')}
                label="Depth"
                unit="cm"
                value={toCm(selected.depth, width)}
                apply={(value) => dimension('depth', value)}
              />
              <NumericField
                clear={() => showProblem('')}
                label="Height"
                unit="cm"
                value={toCm(selected.height)}
                apply={(value) => dimension('height', value)}
              />
              <NumericField
                clear={() => showProblem('')}
                label="Angle"
                unit="°"
                value={selected.yawDeg}
                apply={(value) => {
                  if (!Number.isFinite(value)) {
                    showProblem('Enter a finite angle in degrees.')
                    return false
                  }
                  return patch({ yawDeg: value })
                }}
              />
            </div>
            {catalog[selected.catalogId].footprint === 'circle' && (
              <p className="item-dimension-note">Width and depth stay equal for round pieces.</p>
            )}
            <div className="row">
              <button
                type="button"
                onClick={() => patch({ yawDeg: selected.yawDeg - 15 })}
                aria-label="Rotate counterclockwise 15 degrees"
                title="Rotate counterclockwise 15 degrees"
              >
                −15°
              </button>
              <button
                type="button"
                onClick={() => patch({ yawDeg: selected.yawDeg + 15 })}
                aria-label="Rotate clockwise 15 degrees"
                title="Rotate clockwise 15 degrees"
              >
                +15°
              </button>
            </div>
            <FinishPicker
              item={selected}
              label={catalog[selected.catalogId].slot}
              apply={(color) => patch({ color })}
            />
            <fieldset className="nudges">
              <legend>Move 1 cm</legend>
              {(
                [
                  ['left', '←', -1, 0],
                  ['up', '↑', 0, -1],
                  ['down', '↓', 0, 1],
                  ['right', '→', 1, 0],
                ] as const
              ).map(([label, icon, x, z]) => (
                <button
                  type="button"
                  className="editor-icon"
                  key={label}
                  onClick={() => nudge(x, z)}
                  aria-label={'Nudge ' + label}
                  title={'Nudge ' + label}
                >
                  {icon}
                </button>
              ))}
            </fieldset>
            <div className="row">
              <button type="button" onClick={duplicate}>
                Duplicate
              </button>
              <button type="button" className="delete-item" onClick={remove}>
                Delete
              </button>
            </div>
          </div>
        )}
        {panel === 'inspector' && !selected && <p>Select a piece on the plan or in Items.</p>}
        {panel === 'help' && (
          <>
            <p>
              Drag furniture to move it. Drag empty space to pan. Scroll or pinch to zoom. Select a piece from
              Items if another piece covers it.
            </p>
            <p>
              Keep the entire piece on the floor. The editor allows overlaps. Check walls, doors and walking
              clearance when comparing designs.
            </p>
            <p>
              Arrow keys move the selected piece by 1 cm. Hold Shift to move it by 10 cm. Delete removes it. Use
              Undo and Redo for the last {HISTORY_LIMIT} item changes.
            </p>
          </>
        )}
      </div>
    </aside>
  )
}
