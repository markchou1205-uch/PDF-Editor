
import type { TextContent as PdfjsTextContent, TextItem } from 'pdfjs-dist/types/src/display/api';
import type { PageViewport } from 'pdfjs-dist/types/src/display/display_utils';

export interface PageInfo {
  pageNumber: number;
  rotation: number;
  width: number;
  height: number;
  thumbnailDataUrl: string | null;
}

export interface TextStyle {
    fontSize: number;
    fontFamily: string;
    color: string;
    bold: boolean;
    italic: boolean;
    underline: boolean;
    strikethrough: boolean;
    highlight: string;
}

export interface TextBox {
    id: string;
    pageIndex: number;
    x: number;
    y: number;
    width: number;
    height: number;
    content: string;
    styles: TextStyle;
}

export interface Shape {
    id:string;
    type: 'line' | 'arrow' | 'rectangle' | 'circle' | 'triangle' | 'freehand';
    pageIndex: number;
    points: {x: number, y: number}[];
    x: number;
    y: number;
    width: number;
    height: number;
    stroke: string;
    fill: string;
    strokeWidth: number;
}

export interface ImageObject {
  id: string;
  pageIndex: number;
  src: string;
  x: number;
  y: number;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
}

// Base TextContent from pdf.js
export interface TextContent extends PdfjsTextContent {
  viewport: PageViewport;
}

// TextContent that includes style information for baseline correction.
export interface TextContentWithStyles extends TextContent {
  styles?: Record<string, {
      ascent?: number;
      descent?: number;
      fontSize?: number;
      [key: string]: any;
  }>
}

export interface Annotation {
    id: string;
    pageIndex: number;
    type: 'highlight' | 'redact' | 'underline' | 'strikethrough' | 'encircle' | 'erase';
    rect: {
        x: number;
        y: number;
        width: number;
        height: number;
        unionRect?: { x: number, y: number, width: number, height: number };
    }
    scale?: number;
}

    
