import type { TablePassThrough } from 'primeng/types/table';

export function administrationTablePresentation(label: string): TablePassThrough {
  return {
    table: { 'aria-label': label },
    tableContainer: { tabindex: 0, role: 'region', 'aria-label': 'Tabla de ' + label.toLowerCase() },
    pcPaginator: {
      root: { role: 'navigation', 'aria-label': 'Paginación de ' + label.toLowerCase() },
      first: { 'aria-label': 'Primera página' },
      prev: { 'aria-label': 'Página anterior' },
      next: { 'aria-label': 'Página siguiente' },
      last: { 'aria-label': 'Última página' },
      pcRowPerPageDropdown: {
        label: { 'aria-label': 'Filas por página' },
      },
    },
  };
}
