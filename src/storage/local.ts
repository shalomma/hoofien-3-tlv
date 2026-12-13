import { emptyLibrary } from '../model/commands'
import type { Library } from '../model/types'
import { decodeLibrary } from './codec'

export const STORAGE_KEY = 'hoofien3.designs.v1'
export type StorageAccess = () => Pick<Storage, 'getItem' | 'setItem'>
export type Reading =
  | { ok: true; library: Library; raw: string | null }
  | { ok: false; message: string; raw: string | null }

export function peek(storage: StorageAccess) {
  return storage().getItem(STORAGE_KEY)
}

export function read(storage: StorageAccess): Reading {
  let raw: string | null = null
  try {
    raw = peek(storage)
  } catch {
    return { ok: false, raw, message: 'This browser blocked access to saved designs.' }
  }
  try {
    return { ok: true, raw, library: raw === null ? emptyLibrary() : decodeLibrary(raw) }
  } catch (error) {
    return { ok: false, raw, message: (error as Error).message }
  }
}

export function write(storage: StorageAccess, library: Library) {
  const raw = JSON.stringify(library)
  storage().setItem(STORAGE_KEY, raw)
  return raw
}
