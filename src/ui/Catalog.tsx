import { useEffect, useRef, useState } from 'react'
import { catalog, defaultSize, measuredPieces, variants, kidsSet, type CatalogChoice, type CatalogId } from '../model/catalog'
import { toCm } from '../model/plan'

const categories = [...new Set(variants.map(id => catalog[id].category))]
export type Thumbnail = (id: CatalogChoice) => string

function dimensions(id: CatalogId, width: number) {
  const size = defaultSize(id, width)
  if (catalog[id].estimatedHeight) {
    return Math.round(toCm(size.width, width)) + ' × ' + Math.round(toCm(size.depth, width)) +
      ' cm · H ≈ ' + Math.round(toCm(size.height)) + ' cm'
  }
  return [toCm(size.width, width), toCm(size.depth, width), toCm(size.height)]
    .map(Math.round).join(' × ') + ' cm'
}

function searchText(text: string) {
  return text.toLowerCase().replace(/['’]/g, '')
}

function Preview({ id, thumbnail }: { id: CatalogChoice; thumbnail: Thumbnail }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [src, setSrc] = useState('')
  useEffect(() => {
    let active = true
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || !active) return
      observer.disconnect()
      setSrc(thumbnail(id))
    }, { root: ref.current!.closest('.furniture-scroll'), rootMargin: '100px' })
    observer.observe(ref.current!)
    return () => {
      active = false
      observer.disconnect()
    }
  }, [id, thumbnail])
  return (
    <span className="catalog-preview" ref={ref}>
      {src && <img alt="" src={src} />}
    </span>
  )
}

export function Catalog({ width, add, thumbnail }: {
  width: number
  add: (id: CatalogChoice) => void
  thumbnail: Thumbnail
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const filters = useRef<HTMLDivElement>(null)
  useEffect(() => {
    filters.current?.closest('.furniture-scroll')?.scrollTo(0, 0)
  }, [query, category])
  const term = searchText(query.trim())
  const matches = variants.filter(id => {
    const entry = catalog[id]
    const inCategory = category === 'custom' ? Object.hasOwn(measuredPieces, id) : !category || category === entry.category
    if (!inCategory) return false
    return searchText([entry.label, entry.category, entry.fabric].join(' ')).includes(term)
  })
  const showSet = (!category || category === 'custom' || category === 'Tables and desks' || category === 'Seating') &&
    searchText(kidsSet.label + ' wooden set').includes(term)
  const sections = category || term
    ? [{ name: '', ids: matches }]
    : categories.map(name => ({ name, ids: variants.filter(id => catalog[id].category === name) }))
  return (
    <>
      <div className="catalog-filters" ref={filters}>
        <input type="search" aria-label="Search furniture" placeholder="Search furniture" value={query}
          onChange={event => setQuery(event.target.value)} />
        <select aria-label="Furniture category" value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">All categories</option>
          <option value="custom">Custom pieces</option>
          {categories.map(name => <option key={name}>{name}</option>)}
        </select>
      </div>
      {showSet && (
        <button className="catalog-entry catalog-set" type="button" aria-label={'Add ' + kidsSet.label}
          onClick={() => add(kidsSet.id)}>
          <Preview id={kidsSet.id} thumbnail={thumbnail} />
          <span>
            {kidsSet.label}
            <small>Table {dimensions('kids-table', width)}</small>
            <small>Chairs {dimensions('kids-chair', width)}</small>
            <small>Seat height {kidsSet.seatHeightCm} cm</small>
          </span>
        </button>
      )}
      {!showSet && !matches.length && <p role="status">No matching furniture. Try another name or category.</p>}
      {sections.map(({ name, ids }) => (
        <section key={name} className="catalog-category">
          {name && <h3>{name}</h3>}
          <div className="catalog-grid">
            {ids.map(id => {
              const entry = catalog[id]
              return (
                <button className="catalog-entry" key={id} onClick={() => add(id)}
                  type="button" aria-label={'Add ' + entry.label}>
                  <Preview id={id} thumbnail={thumbnail} />
                  <span>{entry.label}</span>
                  {entry.fabric && <small>{entry.fabric}</small>}
                  <small>{dimensions(id, width)}</small>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </>
  )
}
