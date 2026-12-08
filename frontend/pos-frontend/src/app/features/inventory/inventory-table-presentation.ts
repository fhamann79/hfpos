import type { TablePassThrough } from 'primeng/types/table';

export function inventoryTablePresentation(label: string): TablePassThrough {
  return {
    table: { 'aria-label': label },
    tableContainer: { tabindex: 0, role: 'region', 'aria-label': label },
    pcPaginator: {
      root: { role: 'navigation', 'aria-label': 'Paginación: ' + label },
      first: { 'aria-label': 'Primera página' },
      prev: { 'aria-label': 'Página anterior' },
      next: { 'aria-label': 'Página siguiente' },
      last: { 'aria-label': 'Última página' },
      pcRowPerPageDropdown: { label: { 'aria-label': 'Filas por página' } },
    },
  };
}
