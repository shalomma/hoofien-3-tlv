export const routes = {
  lower: { name: 'Lower floor', floor: 'lower', file: 'apt.jpeg' },
  upper: { name: 'Upper floor', floor: 'upper', file: 'apt.jpeg' },
  living: { name: 'Living room', floor: 'lower', file: 'floor-1-window.jpeg' },
  kitchen: { name: 'Kitchen', floor: 'lower', file: 'floor-1-kitchen.jpeg' },
  bedroom: { name: 'Primary bedroom', floor: 'upper', file: 'floor-2-parents.jpeg' },
  room1: { name: 'Room 1', floor: 'upper', file: 'floor-2-room-2.jpeg' },
  room2: { name: 'Room 2', floor: 'upper', file: 'floor-2-room-1.jpeg' },
} as const
export type Route = keyof typeof routes

export function routeFromHash(): Route {
  const name = location.hash.slice(1)
  return Object.hasOwn(routes, name) ? name as Route : 'lower'
}
