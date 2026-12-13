import { useEffect, useRef, useState } from 'react'
import { catalog, defaultSize, measuredPieces, variants, type CatalogId } from '../model/catalog'
import { toCm } from '../model/plan'

const categories = [...new Set(variants.map(id => catalog[id].category))]
export type Thumbnail = (id: CatalogId) => string

function Preview({ id, thumbnail }: { id: CatalogId; thumbnail: Thumbnail }) {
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
  add: (id: CatalogId) => void
  thumbnail: Thumbnail
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const filters = useRef<HTMLDivElement>(null)
  useEffect(() => {
    filters.current?.closest('.furniture-scroll')?.scrollTo(0, 0)
  }, [query, category])
  const term = query.trim().toLowerCase()
  const matches = variants.filter(id => {
    const entry = catalog[id]
    const inCategory = category === 'custom' ? Object.hasOwn(measuredPieces, id) : !category || category === entry.category
    if (!inCategory) return false
    return (entry.label + ' ' + entry.category).toLowerCase().includes(term)
  })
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
      {!matches.length && <p role="status">No matching furniture. Try another name or category.</p>}
      {sections.map(({ name, ids }) => (
        <section key={name} className="catalog-category">
          {name && <h3>{name}</h3>}
          <div className="catalog-grid">
            {ids.map(id => {
              const entry = catalog[id]
              const size = defaultSize(id, width)
              return (
                <button className="catalog-entry" key={id} onClick={() => add(id)}
                  type="button" aria-label={'Add ' + entry.label}>
                  <Preview id={id} thumbnail={thumbnail} />
                  <span>{entry.label}</span>
                  <small>
                    {[toCm(size.width, width), toCm(size.depth, width), toCm(size.height)]
                      .map(Math.round).join(' × ')} cm
                  </small>
                </button>
              )
            })}
          </div>
        </section>
      ))}
    </>
  )
}
