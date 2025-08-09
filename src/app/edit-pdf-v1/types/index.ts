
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
    id: string;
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
