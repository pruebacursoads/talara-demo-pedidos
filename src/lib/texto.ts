/** Búsqueda sin importar tildes ni mayúsculas. */
export const simple = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
