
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

    