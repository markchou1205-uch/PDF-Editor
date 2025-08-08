import type { PageInfo } from '../types';

export function rotatePage(
  pages: PageInfo[],
  pageIndex: number,
  degrees: 90 | -90
): PageInfo[] {
  return pages.map((page, index) => {
    if (index === pageIndex) {
      const newRotation = (page.rotation + degrees + 360) % 360;
      return {
        ...page,
        rotation: newRotation,
      };
    }
    return page;
  });
}
