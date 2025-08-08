
"use client";

import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist/types/src/display/api';
import type { PageInfo } from '../types';

export async function createThumbnail(page: PDFPageProxy, rotation: number = 0): Promise<string> {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not get 2D context for thumbnail canvas');
  }

  const viewport = page.getViewport({ scale: 0.2, rotation }); // Low scale for performance
  const outputScale = window.devicePixelRatio || 1;

  canvas.width = Math.floor(viewport.width * outputScale);
  canvas.height = Math.floor(viewport.height * outputScale);
  canvas.style.width = `${Math.floor(viewport.width)}px`;
  canvas.style.height = `${Math.floor(viewport.height)}px`;
  
  const transform = outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined;

  const renderContext = {
    canvasContext: ctx,
    viewport: viewport,
    transform: transform,
  };

  await page.render(renderContext).promise;
  return canvas.toDataURL('image/png');
}

export async function extractPageInfos(pdfDoc: PDFDocumentProxy): Promise<PageInfo[]> {
  const pagesInfo: PageInfo[] = [];
  const numPages = pdfDoc.numPages;

  for (let i = 1; i <= numPages; i++) {
    // We get the page to extract metadata, but don't render the thumbnail yet.
    const page = await pdfDoc.getPage(i);
    // Use scale of 2 for better quality info, matching the viewer's render scale
    const viewport = page.getViewport({ scale: 2 * (window.devicePixelRatio || 1) });

    pagesInfo.push({
      pageNumber: i,
      rotation: page.rotate,
      width: viewport.width,
      height: viewport.height,
      thumbnailDataUrl: null, // Set to null initially
    });
    // Destroy the page object to free up memory.
    page.cleanup();
  }

  return pagesInfo;
}
