
"use client";

import * as React from "react";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";
import * as pdfjs from "pdfjs-dist/build/pdf";

import { useToast } from "@/hooks/use-toast";
import { Toaster } from "@/components/ui/toaster";
import { ThumbnailSidebar } from "./components/ThumbnailSidebar";
import { EditorHeader } from "./components/EditorHeader";
import { extractPageInfos } from "./lib/pdf-loader";
import { rotatePage as rotatePageLogic } from "./lib/page-rotator";
import type { Annotation, PageInfo, TextBox, Shape, ImageObject } from "./types";
import { Loader2, UploadCloud } from "lucide-react";
import { PaginationControls } from "./components/PaginationControls";
import { EditorToolbar } from "./components/EditorToolbar";
import { ThumbnailGrid } from "./components/ThumbnailGrid";
import { DraggableTextBox } from "./components/DraggableTextBox";
import { FloatingToolbar } from "./components/FloatingToolbar";
import { FloatingShapeToolbar } from "./components/FloatingShapeToolbar";
import { FloatingImageToolbar } from "./components/FloatingImageToolbar";
import { DraggableShape } from "./components/DraggableShape";
import { DraggableImage } from "./components/DraggableImage";
import { FloatingAnnotationToolbar } from "./components/FloatingAnnotationToolbar";
import { AnnotationObject } from "./components/AnnotationObject";
import { useCallback } from "react";
import { useInView } from "react-intersection-observer";
import { cn } from "@/lib/utils";


if (typeof window !== "undefined") {
    pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;
    pdfjs.GlobalWorkerOptions.cMapUrl = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/cmaps/`;
    pdfjs.GlobalWorkerOptions.cMapPacked = true;
    pdfjs.GlobalWorkerOptions.standardFontDataUrl = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/standard_fonts/`;
    // @ts-ignore
    pdfjs.GlobalWorkerOptions.disableFontFace = false;
    (window as any).pdfjsLib = pdfjs;
}

export type EditorMode = "select" | "pan" | "text" | "shape" | "image";

type SelectionToolbarState = {
  show: boolean;
  rect: DOMRect | null;
  pageIndex: number;
}

type EditorState = {
  pdfDoc: PDFDocumentProxy | null;
  pageInfos: PageInfo[];
  pageProxies: Map<number, PDFPageProxy>;
  activePageIndex: number;
  scale: number;
  isLoading: boolean;
  fileName: string | null;
  viewMode: 'editor' | 'thumbnail';
  selectedPages: Set<number>;
  editorMode: EditorMode;
  textBoxes: TextBox[];
  activeTextBoxId: string | null;
  shapes: Shape[];
  activeShapeId: string | null;
  drawingShape: Shape | null;
  images: ImageObject[];
  activeImageId: string | null;
  pendingImage: { src: string; width: number; height: number; } | null;
  isDrawing: boolean;
  selectionToolbar: SelectionToolbarState;
  annotations: Annotation[];
};

type EditorAction =
  | { type: 'SET_PDF'; payload: { doc: PDFDocumentProxy | null; infos: PageInfo[]; file: File | null } }
  | { type: 'START_LOADING' }
  | { type: 'FINISH_LOADING' }
  | { type: 'SET_SCALE'; payload: number }
  | { type: 'SET_ACTIVE_PAGE'; payload: number }
  | { type: 'SET_VIEW_MODE'; payload: 'editor' | 'thumbnail' }
  | { type: 'SET_PAGE_INFOS'; payload: PageInfo[] }
  | { type: 'SET_PAGE_INFO'; payload: { index: number; info: PageInfo } }
  | { type: 'SET_EDITOR_MODE'; payload: { mode: EditorMode; shapeType?: Shape['type'] } }
  | { type: 'START_DRAWING_SHAPE'; payload: { pageIndex: number; x: number; y: number } }
  | { type: 'UPDATE_DRAWING_SHAPE'; payload: { pageIndex: number; x: number; y: number } }
  | { type: 'FINISH_DRAWING_SHAPE' }
  | { type: 'ADD_TEXTBOX'; payload: { pageIndex: number; x: number; y: number } }
  | { type: 'UPDATE_TEXTBOX'; payload: { id: string; props: Partial<TextBox> } }
  | { type: 'DELETE_TEXTBOX'; payload: string }
  | { type: 'SET_ACTIVE_TEXTBOX'; payload: string | null }
  | { type: 'UPDATE_SHAPE'; payload: { id: string; props: Partial<Shape> } }
  | { type: 'DELETE_SHAPE'; payload: string }
  | { type: 'SET_ACTIVE_SHAPE'; payload: string | null }
  | { type: 'SET_PENDING_IMAGE'; payload: { src: string; width: number; height: number; } | null }
  | { type: 'ADD_IMAGE'; payload: { pageIndex: number; x: number; y: number } }
  | { type: 'UPDATE_IMAGE'; payload: { id: string; props: Partial<ImageObject> } }
  | { type: 'DELETE_IMAGE'; payload: string }
  | { type: 'SET_ACTIVE_IMAGE'; payload: string | null }
  | { type: 'DESELECT_ALL' }
  | { type: 'TOGGLE_PAGE_SELECTION'; payload: number }
  | { type: 'SET_PAGE_PROXIES'; payload: Map<number, PDFPageProxy> }
  | { type: 'SHOW_SELECTION_TOOLBAR'; payload: SelectionToolbarState }
  | { type: 'HIDE_SELECTION_TOOLBAR' }
  | { type: 'ADD_ANNOTATION'; payload: Annotation }
  | { type: 'DELETE_ANNOTATION'; payload: string };


const initialState: EditorState = {
  pdfDoc: null,
  pageInfos: [],
  pageProxies: new Map(),
  activePageIndex: 0,
  scale: 1,
  isLoading: false,
  fileName: null,
  viewMode: 'editor',
  selectedPages: new Set(),
  editorMode: "select",
  textBoxes: [],
  activeTextBoxId: null,
  shapes: [],
  activeShapeId: null,
  drawingShape: null,
  images: [],
  activeImageId: null,
  pendingImage: null,
  isDrawing: false,
  selectionToolbar: { show: false, rect: null, pageIndex: -1 },
  annotations: [],
};

function editorReducer(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case 'START_LOADING':
      return { ...state, isLoading: true };
    case 'FINISH_LOADING':
      return { ...state, isLoading: false };
    case 'SET_PDF': {
      const { doc, infos, file } = action.payload;
      if (state.pdfDoc) {
        state.pdfDoc.destroy();
      }
      return {
        ...initialState,
        pdfDoc: doc,
        pageInfos: infos,
        fileName: file?.name ?? null,
      };
    }
    case 'SET_SCALE':
      return { ...state, scale: action.payload };
    case 'SET_ACTIVE_PAGE':
      return { ...state, activePageIndex: action.payload };
    case 'SET_VIEW_MODE':
      return { ...state, viewMode: action.payload };
    case 'SET_PAGE_INFOS': {
        return { ...state, pageInfos: action.payload };
    }
    case 'SET_PAGE_INFO': {
        const newPageInfos = [...state.pageInfos];
        newPageInfos[action.payload.index] = action.payload.info;
        return { ...state, pageInfos: newPageInfos };
    }
    case 'SET_PAGE_PROXIES':
        return { ...state, pageProxies: action.payload };
    case 'SET_EDITOR_MODE': {
      const { mode, shapeType } = action.payload;
      return {
        ...state,
        editorMode: mode,
        activeTextBoxId: null,
        activeShapeId: null,
        activeImageId: null,
        drawingShape: mode === 'shape' && shapeType
          ? {
              id: `shape-preview-${Date.now()}`,
              type: shapeType,
              pageIndex: -1,
              points: [], x: 0, y: 0, width: 0, height: 0,
              stroke: '#000000', fill: 'transparent', strokeWidth: 2,
            }
          : null,
      };
    }
    case 'ADD_TEXTBOX': {
        const { pageIndex, x, y } = action.payload;
        const newTextBox: TextBox = {
            id: `text-${Date.now()}`,
            pageIndex, x, y, width: 150, height: 40,
            content: "Type here...",
            styles: {
                fontSize: 16, fontFamily: "Arial", color: "#000000",
                bold: false, italic: false, underline: false, strikethrough: false, highlight: "transparent"
            }
        };
        return {
            ...state,
            textBoxes: [...state.textBoxes, newTextBox],
            activeTextBoxId: newTextBox.id,
            activeShapeId: null,
            activeImageId: null,
            editorMode: 'select',
        };
    }
    case 'UPDATE_TEXTBOX': {
        return { ...state, textBoxes: state.textBoxes.map(tb => tb.id === action.payload.id ? {...tb, ...action.payload.props} : tb) };
    }
    case 'DELETE_TEXTBOX': {
        return { ...state, textBoxes: state.textBoxes.filter(tb => tb.id !== action.payload), activeTextBoxId: null };
    }
    case 'SET_ACTIVE_TEXTBOX': {
        return { ...state, activeTextBoxId: action.payload, activeShapeId: null, activeImageId: null, editorMode: 'select' };
    }
     case 'UPDATE_SHAPE': {
        return { ...state, shapes: state.shapes.map(s => s.id === action.payload.id ? {...s, ...action.payload.props} : s) };
    }
    case 'DELETE_SHAPE': {
        return { ...state, shapes: state.shapes.filter(s => s.id !== action.payload), activeShapeId: null };
    }
    case 'SET_ACTIVE_SHAPE': {
        return { ...state, activeShapeId: action.payload, activeTextBoxId: null, activeImageId: null, editorMode: 'select' };
    }
    case 'SET_PENDING_IMAGE': {
        return { ...state, pendingImage: action.payload };
    }
    case 'ADD_IMAGE': {
        if (!state.pendingImage) return state;
        const { pageIndex, x, y } = action.payload;
        const newImage: ImageObject = {
            id: `image-${Date.now()}`,
            pageIndex,
            ...state.pendingImage,
            originalWidth: state.pendingImage.width,
            originalHeight: state.pendingImage.height,
            x: x - state.pendingImage.width / 2,
            y: y - state.pendingImage.height / 2,
        };
        return {
            ...state,
            images: [...state.images, newImage],
            activeImageId: newImage.id,
            activeShapeId: null,
            activeTextBoxId: null,
            editorMode: 'select',
            pendingImage: null,
        };
    }
    case 'UPDATE_IMAGE': {
        return { ...state, images: state.images.map(img => img.id === action.payload.id ? {...img, ...action.payload.props} : img) };
    }
    case 'DELETE_IMAGE': {
        return { ...state, images: state.images.filter(img => img.id !== action.payload), activeImageId: null };
    }
    case 'SET_ACTIVE_IMAGE': {
        return { ...state, activeImageId: action.payload, activeShapeId: null, activeTextBoxId: null, editorMode: 'select' };
    }
     case 'DESELECT_ALL': {
        return { ...state, activeTextBoxId: null, activeShapeId: null, activeImageId: null };
    }
     case 'START_DRAWING_SHAPE': {
      if (!state.drawingShape) return state;
      const { pageIndex, x, y } = action.payload;
      return {
        ...state,
        isDrawing: true,
        drawingShape: {
          ...state.drawingShape,
          pageIndex,
          x,
          y,
          width: 0,
          height: 0,
          points: [{ x, y }],
        },
      };
    }
    case 'UPDATE_DRAWING_SHAPE': {
        if (!state.drawingShape || !state.isDrawing || state.drawingShape.points.length === 0) return state;
        const { x, y } = action.payload;
        
        const newShape = { ...state.drawingShape };
      
        if (newShape.type === 'freehand') {
          const newPoints = [...newShape.points, { x, y }];
          const minX = Math.min(...newPoints.map(p => p.x));
          const minY = Math.min(...newPoints.map(p => p.y));
          const maxX = Math.max(...newPoints.map(p => p.x));
          const maxY = Math.max(...newPoints.map(p => p.y));
          return { ...state, drawingShape: { ...newShape, points: newPoints, x: minX, y: minY, width: maxX - minX, height: maxY - minY }};
        }
  
        const startPoint = newShape.points[0];
        const newWidth = Math.abs(x - startPoint.x);
        const newHeight = Math.abs(y - startPoint.y);
        const newX = Math.min(x, startPoint.x);
        const newY = Math.min(y, startPoint.y);
        let updatedPoints = (newShape.type === 'line' || newShape.type === 'arrow') ? [startPoint, { x, y }] : newShape.points;
  
        return { ...state, drawingShape: { ...newShape, x: newX, y: newY, width: newWidth, height: newHeight, points: updatedPoints }};
      }
    case 'FINISH_DRAWING_SHAPE': {
        if (!state.drawingShape || !state.isDrawing || state.drawingShape.points.length === 0 || state.drawingShape.pageIndex === -1) {
            return { ...state, drawingShape: null, editorMode: 'select', isDrawing: false };
        }

        const finalShape = { ...state.drawingShape };
        if (finalShape.width < 5 && finalShape.height < 5 && finalShape.type !== 'freehand') {
            return { ...state, drawingShape: null, editorMode: 'select', isDrawing: false };
        }

        const newShape: Shape = { ...finalShape, id: `shape-${Date.now()}` };
        return {
            ...state,
            shapes: [...state.shapes, newShape],
            activeShapeId: newShape.id,
            drawingShape: null,
            editorMode: 'select',
            isDrawing: false,
        };
    }
    case 'TOGGLE_PAGE_SELECTION': {
        const newSelected = new Set(state.selectedPages);
        if (newSelected.has(action.payload)) {
            newSelected.delete(action.payload);
        } else {
            newSelected.add(action.payload);
        }
        return { ...state, selectedPages: newSelected };
    }
    case 'SHOW_SELECTION_TOOLBAR':
      return { ...state, selectionToolbar: action.payload };
    case 'HIDE_SELECTION_TOOLBAR':
      return { ...state, selectionToolbar: { show: false, rect: null, pageIndex: -1 } };
    case 'ADD_ANNOTATION':
      return { ...state, annotations: [...state.annotations, action.payload] };
    case 'DELETE_ANNOTATION':
      return { ...state, annotations: state.annotations.filter(a => a.id !== action.payload) };
    default:
      return state;
  }
}

const GRACE_MS = 150;

function getSelectionRect(sel: Selection): DOMRect | null {
    if (!sel.rangeCount) return null;
    const r = sel.getRangeAt(0);
    const rects = Array.from(r.getClientRects());
    if (!rects.length) return r.getBoundingClientRect() || null;
    
    const initialRect = rects[0];
    const unionRect = rects.reduce((acc, t) => {
      const left = Math.min(acc.left, t.left);
      const top = Math.min(acc.top, t.top);
      const right = Math.max(acc.right, t.right);
      const bottom = Math.max(acc.bottom, t.bottom);
      return new DOMRect(left, top, right - left, bottom - top);
    }, initialRect);
    
    return unionRect;
}

interface PdfPageProps {
  pdfDoc: PDFDocumentProxy;
  pageInfo: PageInfo;
  scale: number;
  children: React.ReactNode;
}

function PdfPage({ pdfDoc, pageInfo, scale, children }: PdfPageProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const textLayerRef = React.useRef<HTMLDivElement>(null);
  const [isRendering, setIsRendering] = React.useState(false);
  const [hasBeenRendered, setHasBeenRendered] = React.useState(false);
  const renderTaskRef = React.useRef<any | null>(null);

  const { ref: inViewRef, inView } = useInView({
    threshold: 0,
    rootMargin: "500px 0px"
  });

  const pageNumber = pageInfo.pageNumber;
  const rotation = pageInfo.rotation;

  React.useEffect(() => {
    let isCancelled = false;
    
    const renderPage = async () => {
      setIsRendering(true);
      let pageProxy: PDFPageProxy | null = null;
      try {
        pageProxy = await pdfDoc.getPage(pageNumber);
        if (isCancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        
        const renderScale = 2 * (window.devicePixelRatio || 1);
        const viewport = pageProxy.getViewport({ scale: renderScale, rotation: 0 }); // Always render with 0 rotation
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        const renderContext = {
          canvasContext: ctx,
          viewport: viewport,
        };
        
        if (renderTaskRef.current?.canvas) {
            renderTaskRef.current.canvas.cancel();
        }
        if (renderTaskRef.current?.text) {
             renderTaskRef.current.text.cancel();
        }
        
        const canvasRenderTask = pageProxy.render(renderContext);
        
        const textLayer = textLayerRef.current;
        let textRenderTask;
        if (textLayer) {
            const textContent = await pageProxy.getTextContent();
            if(isCancelled) return;
            textLayer.innerHTML = '';
            textLayer.style.setProperty('--scale-factor', String(viewport.scale));
            textRenderTask = (window as any).pdfjsLib.renderTextLayer({
                container: textLayer,
                textContent,
                viewport,
            });
        }
        
        renderTaskRef.current = { canvas: canvasRenderTask, text: textRenderTask };

        await Promise.all([canvasRenderTask.promise, textRenderTask?.promise]);

        if (!isCancelled) {
          setIsRendering(false);
          setHasBeenRendered(true);
        }
      } catch (error: any) {
        if (error.name !== 'RenderingCancelledException') {
            console.error(`Failed to render page ${pageNumber}`, error);
        }
      } finally {
        if (pageProxy) {
          pageProxy.cleanup();
        }
        if (isCancelled) {
          renderTaskRef.current?.canvas?.cancel();
          renderTaskRef.current?.text?.cancel();
          renderTaskRef.current = null;
        }
      }
    };
    
    if (inView) {
        renderPage();
    }


    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.canvas?.cancel();
        renderTaskRef.current.text?.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [inView, pdfDoc, pageNumber, scale, rotation]); // Re-render when scale or rotation changes
  

  const isRotated = pageInfo.rotation % 180 !== 0;
  
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const originalWidth = pageInfo.width / (2 * dpr);
  const originalHeight = pageInfo.height / (2 * dpr);
  
  const displayWidth = originalWidth * scale;
  const displayHeight = originalHeight * scale;

  const containerWidth = isRotated ? displayHeight : displayWidth;
  const containerHeight = isRotated ? displayWidth : displayHeight;

  return (
    <div 
      ref={inViewRef}
      id={`page-${pageNumber}`}
      className="relative bg-white shadow-lg page"
      style={{
        width: `${containerWidth}px`,
        height: `${containerHeight}px`,
      }}
    >
        <div 
          className="layer-group"
          style={{ 
            width: displayWidth,
            height: displayHeight,
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
            transformOrigin: 'center center',
          }}
        >
          <canvas 
            ref={canvasRef} 
            className="canvasLayer"
          />
          <div ref={textLayerRef} className="textLayer" />
          <div className="annotationLayer">
            {children}
          </div>
        </div>
      {isRendering && (
          <div className="absolute inset-0 bg-white/50 flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
      )}
    </div>
  );
}

export default function EditPdfPage() {
  const [state, dispatch] = React.useReducer(editorReducer, initialState);
  const {
    pdfDoc, pageInfos, pageProxies, activePageIndex, scale, isLoading, fileName, viewMode,
    selectedPages, editorMode, textBoxes, activeTextBoxId, shapes, activeShapeId, drawingShape,
    images, activeImageId, pendingImage, isDrawing, selectionToolbar, annotations
  } = state;

  const editorRef = React.useRef<HTMLDivElement>(null);
  const mainContainerRef = React.useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const lastShowRef = React.useRef(0);

  const handleFileSelect = async (file: File | null) => {
    if (!file) return;
    if (file.type !== "application/pdf") {
      toast({ variant: "destructive", title: "Invalid File Type", description: "Please select a PDF file." });
      return;
    }
    
    dispatch({ type: 'START_LOADING' });

    try {
      const arrayBuffer = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({ 
          data: arrayBuffer,
          fontExtraProperties: true,
       }).promise;
      const infos = await extractPageInfos(doc);
      dispatch({ type: 'SET_PDF', payload: { doc, infos, file } });
      const proxies = await Promise.all(Array.from({length: doc.numPages}, (_, i) => doc.getPage(i + 1)))
      const pageProxiesMap = new Map(proxies.map((p, i) => [i, p]));
      dispatch({ type: 'SET_PAGE_PROXIES', payload: pageProxiesMap });

    } catch (error) {
      console.error("Failed to load PDF:", error);
      toast({ variant: "destructive", title: "Error Loading PDF", description: "Could not read the selected PDF file. It might be corrupted or protected." });
      dispatch({ type: 'SET_PDF', payload: { doc: null, infos: [], file: null } });
    } finally {
      dispatch({ type: 'FINISH_LOADING' });
    }
  };

  const handlePageInfoChange = (index: number, info: PageInfo) => {
    dispatch({ type: 'SET_PAGE_INFO', payload: { index, info } });
  }

  const handleRotatePage = (pageIndex: number) => {
    if(!pdfDoc) return;
    const newPageInfos = pageInfos.map((p, i) => 
        i === pageIndex ? { ...p, rotation: (p.rotation + 90) % 360 } : p
    );
    dispatch({ type: 'SET_PAGE_INFOS', payload: newPageInfos });
  }

  const handleRotateActivePage = () => {
    handleRotatePage(activePageIndex);
  };
  
  const handleThumbnailClick = (index: number) => {
    dispatch({ type: 'SET_ACTIVE_PAGE', payload: index });
    if (viewMode === 'thumbnail') {
        dispatch({ type: 'SET_VIEW_MODE', payload: 'editor' });
        setTimeout(() => scrollToPage(index), 0)
    } else {
        scrollToPage(index);
    }
  };

  const scrollToPage = (index: number) => {
     const pageElement = document.querySelector(`[id="page-${index + 1}"]`);
    if (pageElement && mainContainerRef.current) {
        const scrollableContainer = mainContainerRef.current;
        if (scrollableContainer) {
            scrollableContainer.scrollTo({
                top: (pageElement as HTMLElement).offsetTop - 20,
                behavior: 'smooth'
            });
        }
    }
  }

  const handlePageMouseDown = (e: React.MouseEvent<HTMLDivElement>, pageIndex: number) => {
    const target = e.target as HTMLElement;
    const isObjectInteraction = target.closest('[data-draggable-image], [data-draggable-shape], [data-draggable-textbox], [data-annotation-object], .textLayer span');
    if (isObjectInteraction) {
        return; 
    }
    
    const isObjectMode = editorMode === 'select' || editorMode === 'pan';
    if(isObjectMode) {
      dispatch({ type: 'DESELECT_ALL' });
      return;
    };

    const pageContainer = e.currentTarget.querySelector('.page');
    if (!pageContainer) return;

    const pageCanvasContainer = e.currentTarget.querySelector('.layer-group');
    if(!pageCanvasContainer) return;
    
    const rect = pageCanvasContainer.getBoundingClientRect();
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;

    if (editorMode === 'text') {
      dispatch({ type: 'ADD_TEXTBOX', payload: { pageIndex, x, y } });
    } else if (editorMode === 'shape' && drawingShape) {
      dispatch({ type: 'START_DRAWING_SHAPE', payload: { pageIndex, x, y } });
    } else if (editorMode === 'image' && pendingImage) {
      dispatch({ type: 'ADD_IMAGE', payload: { pageIndex, x, y } });
    }
  };
  
  const handlePageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawing) return;
    
    const pageCanvasContainer = (e.target as HTMLElement).closest('.layer-group');
    if (!pageCanvasContainer) return;

    const rect = pageCanvasContainer.getBoundingClientRect();
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;

    dispatch({ type: 'UPDATE_DRAWING_SHAPE', payload: { pageIndex: activePageIndex, x, y } });
  };
  
  const handlePageMouseUp = () => {
     if(isDrawing) {
       dispatch({ type: 'FINISH_DRAWING_SHAPE' });
     }
  };
  
  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
          dispatch({ 
            type: 'SET_PENDING_IMAGE', 
            payload: { src: event.target?.result as string, width: img.width, height: img.height }
          });
          toast({ title: "Place Image", description: "Click on the page to place your image." });
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    }
    if (e.target) e.target.value = ""; 
  };
  
    const handleAddAnnotation = (type: Annotation['type']) => {
        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0) return;

        const range = selection.getRangeAt(0);
        const pageDiv = (range.startContainer.parentElement as HTMLElement)?.closest('div[id^="page-"]');
        
        if (!pageDiv) return;
        
        const pageIndex = parseInt(pageDiv.id.split('-')[1], 10) - 1;
        const pageRect = pageDiv.getBoundingClientRect();
        
        if (type === 'encircle') {
            const selRect = getSelectionRect(selection);
            if (!selRect) return;

            const newAnnotation: Annotation = {
                id: `anno-${Date.now()}`,
                pageIndex,
                type,
                rect: {
                    x: (selRect.x - pageRect.left) / scale,
                    y: (selRect.y - pageRect.top) / scale,
                    width: selRect.width / scale,
                    height: selRect.height / scale,
                    unionRect: {
                        x: (selRect.x - pageRect.left) / scale,
                        y: (selRect.y - pageRect.top) / scale,
                        width: selRect.width / scale,
                        height: selRect.height / scale
                    }
                }
            };
            dispatch({ type: 'ADD_ANNOTATION', payload: newAnnotation });

        } else {
            const rects = range.getClientRects();
            for (let i = 0; i < rects.length; i++) {
                const rect = rects[i];
                const newAnnotation: Annotation = {
                    id: `anno-${Date.now()}-${i}`,
                    pageIndex,
                    type,
                    rect: {
                        x: (rect.x - pageRect.left) / scale,
                        y: (rect.y - pageRect.top) / scale,
                        width: rect.width / scale,
                        height: rect.height / scale,
                    }
                };
                dispatch({ type: 'ADD_ANNOTATION', payload: newAnnotation });
            }
        }

        selection.removeAllRanges();
        dispatch({ type: 'HIDE_SELECTION_TOOLBAR' });
    };

    const handleGlobalMouseUp = useCallback((e: MouseEvent) => {
        setTimeout(() => {
            const sel = window.getSelection();
            if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
                 if (Date.now() - lastShowRef.current < GRACE_MS) {
                    return;
                }
                dispatch({ type: 'HIDE_SELECTION_TOOLBAR' });
                return;
            }

            const range = sel.getRangeAt(0);
            const pageDiv = (range.startContainer.parentElement as HTMLElement)?.closest('div[id^="page-"]');
            if (!pageDiv) return;

            const pageIndex = parseInt(pageDiv.id.split('-')[1], 10) - 1;
            const rect = getSelectionRect(sel);

            if (!rect) return;
            
            const payload = { show: true, rect, pageIndex };
            dispatch({ type: 'SHOW_SELECTION_TOOLBAR', payload });
            lastShowRef.current = Date.now();
        }, 0);
    }, [dispatch]);
    
  React.useEffect(() => {
    const onDocPointerDown = (ev: PointerEvent) => {
        const target = ev.target as HTMLElement | null;
        if (!target) return;
        if (target.closest('.textLayer span') || target.closest('[data-role="selection-toolbar"]')) {
          return;
        }
        dispatch({ type: 'HIDE_SELECTION_TOOLBAR' });
        
        let shouldDeselect = true;
        let parent = target;
        while(parent) {
            if(parent.dataset && (parent.dataset.draggableTextbox || parent.dataset.draggableShape || parent.dataset.draggableImage || parent.dataset.floatingToolbar || parent.dataset.floatingShapeToolbar || parent.dataset.floatingImageToolbar)) {
                shouldDeselect = false;
                break;
            }
            parent = parent.parentElement;
        }

        if(shouldDeselect) {
            dispatch({ type: 'DESELECT_ALL' });
        }
      };
      document.addEventListener('pointerdown', onDocPointerDown, true);
      document.addEventListener('mouseup', handleGlobalMouseUp);
      return () => {
        document.removeEventListener('pointerdown', onDocPointerDown, true);
        document.removeEventListener('mouseup', handleGlobalMouseUp);
      }
  }, [dispatch, handleGlobalMouseUp]);

  React.useEffect(() => {
    const container = mainContainerRef.current;
    if (!container || pageInfos.length === 0 || viewMode !== 'editor') return;
    let timeoutId: NodeJS.Timeout;
    const handleScroll = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        const containerRect = container.getBoundingClientRect();
        const containerTop = containerRect.top;
        let mostVisiblePageIndex = -1;
        let maxVisibility = -1;
        pageInfos.forEach((_, index) => {
          const pageElement = document.getElementById(`page-${index + 1}`);
          if (pageElement) {
            const pageRect = pageElement.getBoundingClientRect();
            const visibleTop = Math.max(pageRect.top, containerTop);
            const visibleBottom = Math.min(pageRect.bottom, containerRect.bottom);
            const visibleHeight = Math.max(0, visibleBottom - visibleTop);
            const visibility = visibleHeight / pageRect.height;
            if (visibility > maxVisibility) {
              maxVisibility = visibility;
              mostVisiblePageIndex = index;
            }
          }
        });
        if (mostVisiblePageIndex !== -1 && activePageIndex !== mostVisiblePageIndex) {
           dispatch({ type: 'SET_ACTIVE_PAGE', payload: mostVisiblePageIndex });
        }
      }, 100); 
    };
    container.addEventListener('scroll', handleScroll);
    handleScroll();
    return () => {
      clearTimeout(timeoutId);
      container.removeEventListener('scroll', handleScroll);
    };
  }, [pageInfos, activePageIndex, viewMode]);


  const activeTextBox = React.useMemo(() => textBoxes.find(tb => tb.id === activeTextBoxId) || null, [textBoxes, activeTextBoxId]);
  const activeShape = React.useMemo(() => shapes.find(s => s.id === activeShapeId) || null, [shapes, activeShapeId]);
  const activeImage = React.useMemo(() => images.find(img => img.id === activeImageId) || null, [images, activeImageId]);

  const getCursor = () => {
    if (editorMode === 'text') return 'text';
    if (editorMode === 'shape') return 'crosshair';
    if (editorMode === 'image' && pendingImage) return 'crosshair';
    if (editorMode === 'pan') return 'grab';
    return 'default';
  }
  
  return (
    <div className="flex h-screen w-full bg-slate-50 text-foreground overflow-hidden font-sans">
       <Toaster />
      <div className="flex flex-1 flex-col overflow-hidden" onMouseUp={handlePageMouseUp}>
        <EditorHeader 
            onFileSelect={handleFileSelect} 
            fileName={fileName}
            isPdfLoaded={!!pdfDoc}
        />
        <main className="flex-1 flex overflow-hidden">
          {viewMode === 'editor' && (
            <ThumbnailSidebar
              pdfDoc={pdfDoc}
              pageInfos={pageInfos}
              activePageIndex={activePageIndex}
              onThumbnailClick={handleThumbnailClick}
              onPageInfoChange={handlePageInfoChange}
              onRotatePage={handleRotatePage}
              isPdfLoaded={!!pdfDoc}
            />
          )}
          <div className="flex-1 flex flex-col relative">
            {pdfDoc ? (
              <>
                <EditorToolbar 
                    onRotate={handleRotateActivePage} 
                    canRotate={!!pdfDoc}
                    viewMode={viewMode}
                    onViewModeChange={(mode) => dispatch({ type: 'SET_VIEW_MODE', payload: mode })}
                    editorMode={editorMode}
                    onEditorModeChange={(mode, shapeType) => dispatch({ type: 'SET_EDITOR_MODE', payload: { mode, shapeType } })}
                    onImageSelect={handleImageSelect}
                />
                
                <div className="flex-1 relative" ref={mainContainerRef}>
                    {viewMode === 'editor' ? (
                        <div 
                            className="absolute inset-0 overflow-auto bg-secondary p-4 md:p-8"
                            style={{ overscrollBehavior: 'contain' }}
                        >
                             {selectionToolbar.show && (
                                <FloatingAnnotationToolbar
                                    containerRef={mainContainerRef}
                                    selectionRect={selectionToolbar.rect}
                                    onAction={handleAddAnnotation}
                                />
                            )}
                            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50">
                                {activeTextBox && (
                                    <FloatingToolbar
                                        textBox={activeTextBox}
                                        onStyleChange={() => {
                                            if (!activeTextBoxId || !editorRef.current) return;
                                            const newContent = editorRef.current.innerHTML;
                                            dispatch({ type: 'UPDATE_TEXTBOX', payload: { id: activeTextBoxId, props: { content: newContent } } });
                                        }}
                                        editorRef={editorRef}
                                    />
                                )}
                                {activeShape && (
                                    <FloatingShapeToolbar
                                        shape={activeShape}
                                        onStyleChange={(newStyles) => dispatch({ type: 'UPDATE_SHAPE', payload: { id: activeShape.id, props: newStyles } })}
                                    />
                                )}
                                {activeImage && (
                                    <FloatingImageToolbar
                                        image={activeImage}
                                        onUpdate={(props) => dispatch({ type: 'UPDATE_IMAGE', payload: { id: activeImage.id, props } })}
                                    />
                                )}
                            </div>
                            <div 
                                className="flex flex-col items-center gap-4"
                                style={{cursor: getCursor()}}
                                onMouseMove={handlePageMouseMove}
                                onMouseDown={(e) => {
                                    const target = e.target as HTMLElement;
                                    if (target.closest('.page')) return;
                                    dispatch({ type: 'DESELECT_ALL' });
                                }}
                            >
                            {pageInfos.map((pageInfo, index) => (
                                <div key={`${pageInfo.pageNumber}-${pageInfo.rotation}`} className="mb-4" onMouseDown={(e) => handlePageMouseDown(e, index)}>
                                    <PdfPage
                                        pdfDoc={pdfDoc}
                                        pageInfo={pageInfo}
                                        scale={scale}
                                    >
                                        
                                        {drawingShape && drawingShape.pageIndex === index && (
                                        <DraggableShape shape={drawingShape} scale={scale} onUpdate={()=>{}} onSelect={()=>{}} onDelete={()=>{}} isActive={false} />
                                        )}
                                        {images.filter(img => img.pageIndex === index).map(img => (
                                            <DraggableImage
                                            key={img.id}
                                            image={img}
                                            scale={scale}
                                            onUpdate={(id, props) => dispatch({ type: 'UPDATE_IMAGE', payload: { id, props } })}
                                            onSelect={() => dispatch({ type: 'SET_ACTIVE_IMAGE', payload: img.id })}
                                            onDelete={(id) => dispatch({ type: 'DELETE_IMAGE', payload: id })}
                                            isActive={img.id === activeImageId}
                                            />
                                        ))}
                                        {shapes.filter(s => s.pageIndex === index).map(s => (
                                            <DraggableShape
                                            key={s.id}
                                            shape={s}
                                            scale={scale}
                                            onUpdate={(id, props) => dispatch({ type: 'UPDATE_SHAPE', payload: { id, props } })}
                                            onSelect={() => dispatch({ type: 'SET_ACTIVE_SHAPE', payload: s.id })}
                                            onDelete={(id) => dispatch({ type: 'DELETE_SHAPE', payload: id })}
                                            isActive={s.id === activeShapeId}
                                            />
                                        ))}
                                        {annotations.filter(a => a.pageIndex === index).map(a => (
                                            <AnnotationObject
                                                key={a.id}
                                                annotation={a}
                                                scale={scale}
                                                onDelete={(id) => dispatch({ type: 'DELETE_ANNOTATION', payload: id })}
                                            />
                                        ))}
                                        {textBoxes.filter(tb => tb.pageIndex === index).map(tb => (
                                            <DraggableTextBox
                                                key={tb.id}
                                                textBox={tb}
                                                scale={scale}
                                                onUpdate={(id, props) => dispatch({ type: 'UPDATE_TEXTBOX', payload: { id, props }})}
                                                onSelect={() => dispatch({ type: 'SET_ACTIVE_TEXTBOX', payload: tb.id })}
                                                onDelete={(id) => dispatch({ type: 'DELETE_TEXTBOX', payload: id })}
                                                isActive={tb.id === activeTextBoxId}
                                                editorRef={tb.id === activeTextBoxId ? editorRef : undefined}
                                            />
                                        ))}
                                    </PdfPage>
                                </div>
                            ))}
                            </div>
                        </div>
                    ) : (
                        <ThumbnailGrid
                            pdfDoc={pdfDoc}
                            pageInfos={pageInfos}
                            onThumbnailClick={handleThumbnailClick}
                            onPageInfoChange={handlePageInfoChange}
                            onRotatePage={handleRotatePage}
                            selectedPages={selectedPages}
                            onTogglePageSelection={(index) => dispatch({ type: 'TOGGLE_PAGE_SELECTION', payload: index })}
                        />
                    )}
                </div>

                 <PaginationControls
                    currentPage={activePageIndex + 1}
                    totalPages={pageInfos.length}
                    onPageChange={(page) => handleThumbnailClick(page - 1)}
                    scale={scale}
                    onScaleChange={(s) => dispatch({ type: 'SET_SCALE', payload: s })}
                 />
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-secondary">
                {isLoading ? (
                  <>
                    <Loader2 className="h-12 w-12 animate-spin text-blue-600 mb-4" />
                    <h2 className="text-2xl font-bold tracking-tight">Loading PDF...</h2>
                    <p className="text-muted-foreground">Please wait while we process your document.</p>
                  </>
                ) : (
                  <>
                    <UploadCloud className="h-16 w-16 text-muted-foreground mb-4" />
                    <h2 className="text-2xl font-bold tracking-tight">Upload your PDF</h2>
                    <p className="text-muted-foreground max-w-sm mx-auto mt-2">
                      Click the 'Upload' button to get started. Open, view, and rotate your documents with ease.
                    </p>
                  </>
                )}
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
