
"use client";

import * as React from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import * as pdfjs from "pdfjs-dist";

import { useToast } from "@/hooks/use-toast";
import { Toaster } from "@/components/ui/toaster";
import { ThumbnailSidebar } from "./components/ThumbnailSidebar";
import { EditorHeader } from "./components/EditorHeader";
import { PdfPage } from "./components/PdfPage";
import { extractPageInfos } from "./lib/pdf-loader";
import { rotatePage as rotatePageLogic } from "./lib/page-rotator";
import type { PageInfo, TextBox, Shape, ImageObject, TextContentWithStyles } from "./types";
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
import { useInView } from "react-intersection-observer";

if (typeof window !== "undefined") {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;
  pdfjs.GlobalWorkerOptions.cMapUrl = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/cmaps/`;
  pdfjs.GlobalWorkerOptions.cMapPacked = true;
  pdfjs.GlobalWorkerOptions.standardFontDataUrl = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/standard_fonts/`;
  // @ts-ignore
  pdfjs.GlobalWorkerOptions.disableFontFace = false;
}

export type EditorMode = "select" | "pan" | "text" | "shape" | "image";

type EditorState = {
  pdfDoc: PDFDocumentProxy | null;
  pageInfos: PageInfo[];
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
  isManipulatingObject: boolean;
  textContentCache: Map<number, TextContentWithStyles>;
};

type EditorAction =
  | { type: 'SET_PDF'; payload: { doc: PDFDocumentProxy | null; infos: PageInfo[]; file: File | null } }
  | { type: 'START_LOADING' }
  | { type: 'FINISH_LOADING' }
  | { type: 'SET_SCALE'; payload: number }
  | { type: 'SET_ACTIVE_PAGE'; payload: number }
  | { type: 'SET_VIEW_MODE'; payload: 'editor' | 'thumbnail' }
  | { type: 'ROTATE_PAGE'; payload: { pageIndex: number; degrees: 90 } }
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
  | { type: 'START_MANIPULATING_OBJECT' }
  | { type: 'STOP_MANIPULATING_OBJECT' }
  | { type: 'SET_TEXT_CONTENT'; payload: { pageIndex: number; content: TextContentWithStyles } };


const initialState: EditorState = {
  pdfDoc: null,
  pageInfos: [],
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
  isManipulatingObject: false,
  textContentCache: new Map(),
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
      return { ...state, scale: action.payload, textContentCache: new Map() }; // Invalidate cache on scale change
    case 'SET_ACTIVE_PAGE':
      return { ...state, activePageIndex: action.payload };
    case 'SET_VIEW_MODE':
      return { ...state, viewMode: action.payload };
    case 'ROTATE_PAGE': {
        const { pageIndex, degrees } = action.payload;
        return { 
            ...state, 
            pageInfos: rotatePageLogic(state.pageInfos, pageIndex, degrees),
            textContentCache: new Map(), // Invalidate cache on rotation
        };
    }
    case 'SET_PAGE_INFO': {
        const { index, info } = action.payload;
        const newPageInfos = [...state.pageInfos];
        newPageInfos[index] = info;
        return { ...state, pageInfos: newPageInfos };
    }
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
     case 'START_MANIPULATING_OBJECT': {
      return { ...state, isManipulatingObject: true };
    }
    case 'STOP_MANIPULATING_OBJECT': {
      return { ...state, isManipulatingObject: false };
    }
    case 'SET_TEXT_CONTENT': {
      const newCache = new Map(state.textContentCache);
      newCache.set(action.payload.pageIndex, action.payload.content);
      return { ...state, textContentCache: newCache };
    }
    default:
      return state;
  }
}

export default function EditPdfPage() {
  const [state, dispatch] = React.useReducer(editorReducer, initialState);
  const {
    pdfDoc, pageInfos, activePageIndex, scale, isLoading, fileName, viewMode,
    selectedPages, editorMode, textBoxes, activeTextBoxId, shapes, activeShapeId, drawingShape,
    images, activeImageId, pendingImage, isDrawing, isManipulatingObject, textContentCache
  } = state;

  const editorRef = React.useRef<HTMLDivElement>(null);
  const mainContainerRef = React.useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const handleFileSelect = async (file: File | null) => {
    if (!file) return;
    if (file.type !== "application/pdf") {
      toast({ variant: "destructive", title: "Invalid File Type", description: "Please select a PDF file." });
      return;
    }
    
    dispatch({ type: 'START_LOADING' });

    try {
      const arrayBuffer = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: arrayBuffer, useSystemFonts: true }).promise;
      const infos = await extractPageInfos(doc);
      dispatch({ type: 'SET_PDF', payload: { doc, infos, file } });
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

  const handleRotatePage = (index: number) => {
    if(!pdfDoc) return;
    dispatch({ type: 'ROTATE_PAGE', payload: { pageIndex: index, degrees: 90 } });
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
     const pageElement = document.getElementById(`page-container-${index + 1}`);
    if (pageElement && mainContainerRef.current) {
        const containerTop = mainContainerRef.current.offsetTop;
        const offset = 20;
        mainContainerRef.current.scrollTo({
            top: pageElement.offsetTop - containerTop - offset,
            behavior: 'smooth'
        });
    }
  }

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    let target = e.target as HTMLElement | null;
    let isClickOnObject = false;
    while(target) {
        if (target.dataset && (target.dataset.draggableTextbox || target.dataset.draggableShape || target.dataset.draggableImage || target.dataset.floatingToolbar || target.dataset.floatingShapeToolbar || target.dataset.floatingImageToolbar)) {
            isClickOnObject = true;
            break;
        }
        if (target.closest('.textLayer span')) {
            isClickOnObject = true;
            break;
        }
        target = target.parentElement;
    }
    if(!isClickOnObject) {
       dispatch({ type: 'DESELECT_ALL' });
    }
  }

  const handlePageMouseDown = (e: React.MouseEvent<HTMLDivElement>, pageIndex: number) => {
    const isObjectMode = editorMode === 'select' || editorMode === 'pan';
    if(isObjectMode) return;

    const pageContainer = e.currentTarget;
    if (!pageContainer) return;
    
    const rect = pageContainer.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (editorMode === 'text') {
      dispatch({ type: 'ADD_TEXTBOX', payload: { pageIndex, x: x / scale, y: y / scale } });
    } else if (editorMode === 'shape' && drawingShape) {
      dispatch({ type: 'START_DRAWING_SHAPE', payload: { pageIndex, x: x / scale, y: y / scale } });
    } else if (editorMode === 'image' && pendingImage) {
      dispatch({ type: 'ADD_IMAGE', payload: { pageIndex, x: x / scale, y: y / scale } });
    }
  };
  
  const handlePageMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDrawing) return;
    
    const pageContainer = e.currentTarget;
    const rect = pageContainer.getBoundingClientRect();
    const x = (e.clientX - rect.left) / scale;
    const y = (e.clientY - rect.top) / scale;

    dispatch({ type: 'UPDATE_DRAWING_SHAPE', payload: { pageIndex: activePageIndex, x, y } });
  };
  
  const handlePageMouseUp = () => {
     if(isDrawing) {
       dispatch({ type: 'FINISH_DRAWING_SHAPE' });
     }
     dispatch({ type: 'STOP_MANIPULATING_OBJECT' });
  }
  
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
          const pageElement = document.getElementById(`page-container-${index + 1}`);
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
  
  const handleObjectManipulationStart = () => {
    dispatch({ type: 'START_MANIPULATING_OBJECT' });
  };

  const isTextSelectable = editorMode === 'select' && !isManipulatingObject;

  const handleSetTextContent = React.useCallback((pageIndex: number, content: TextContentWithStyles) => {
    dispatch({ type: 'SET_TEXT_CONTENT', payload: { pageIndex, content } });
  }, []);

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
          <div className="flex-1 flex flex-col relative" onClick={handleContainerClick}>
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
                
                <div className="flex-1 relative">
                    {viewMode === 'editor' ? (
                        <div 
                            ref={mainContainerRef} 
                            className="absolute inset-0 overflow-auto bg-secondary p-4 md:p-8"
                            style={{ overscrollBehavior: 'contain' }}
                        >
                            <div 
                                className="flex flex-col items-center gap-4"
                                style={{cursor: getCursor()}}
                            >
                            {pageInfos.map((pageInfo, index) => (
                                <PageContainer
                                    key={pageInfo.pageNumber}
                                    pdfDoc={pdfDoc}
                                    pageInfo={pageInfo}
                                    index={index}
                                    scale={scale}
                                    isTextSelectable={isTextSelectable}
                                    textContent={textContentCache.get(index)}
                                    onTextContentLoad={handleSetTextContent}
                                    onMouseDown={(e) => handlePageMouseDown(e, index)}
                                    onMouseMove={handlePageMouseMove}
                                >
                                    <div className="absolute top-0 left-0 w-full h-full pointer-events-none z-30">
                                        {drawingShape && drawingShape.pageIndex === index && (
                                        <DraggableShape shape={drawingShape} scale={scale} onUpdate={()=>{}} onSelect={()=>{}} onDelete={()=>{}} isActive={false} />
                                        )}
                                        {images.filter(img => img.pageIndex === index).map(img => (
                                            <DraggableImage
                                            key={img.id}
                                            image={img}
                                            scale={scale}
                                            onUpdate={(id, props) => dispatch({ type: 'UPDATE_IMAGE', payload: { id, props } })}
                                            onSelect={() => {
                                                dispatch({ type: 'SET_ACTIVE_IMAGE', payload: img.id });
                                                handleObjectManipulationStart();
                                            }}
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
                                            onSelect={() => {
                                                dispatch({ type: 'SET_ACTIVE_SHAPE', payload: s.id });
                                                handleObjectManipulationStart();
                                            }}
                                            onDelete={(id) => dispatch({ type: 'DELETE_SHAPE', payload: id })}
                                            isActive={s.id === activeShapeId}
                                            />
                                        ))}
                                        {textBoxes.filter(tb => tb.pageIndex === index).map(tb => (
                                            <DraggableTextBox
                                                key={tb.id}
                                                textBox={tb}
                                                scale={scale}
                                                onUpdate={(id, props) => dispatch({ type: 'UPDATE_TEXTBOX', payload: { id, props }})}
                                                onSelect={() => {
                                                    dispatch({ type: 'SET_ACTIVE_TEXTBOX', payload: tb.id });
                                                    handleObjectManipulationStart();
                                                }}
                                                onDelete={(id) => dispatch({ type: 'DELETE_TEXTBOX', payload: id })}
                                                isActive={tb.id === activeTextBoxId}
                                                editorRef={tb.id === activeTextBoxId ? editorRef : undefined}
                                            />
                                        ))}
                                    </div>
                                </PageContainer>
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
                    <div className="absolute top-0 left-1/2 -translate-x-1/2 z-40">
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

// Memoized page container to prevent re-rendering of all pages on interaction
const PageContainer = React.memo(function PageContainer({
    pageInfo,
    index,
    pdfDoc,
    scale,
    isTextSelectable,
    textContent,
    onTextContentLoad,
    onMouseDown,
    onMouseMove,
    children,
}: {
    pageInfo: PageInfo;
    index: number;
    pdfDoc: PDFDocumentProxy;
    scale: number;
    isTextSelectable: boolean;
    textContent: TextContentWithStyles | undefined;
    onTextContentLoad: (pageIndex: number, content: TextContentWithStyles) => void;
    onMouseDown: (e: React.MouseEvent<HTMLDivElement>) => void;
    onMouseMove: (e: React.MouseEvent<HTMLDivElement>) => void;
    children: React.ReactNode;
}) {
    const { ref: inViewRef, inView } = useInView({
        threshold: 0,
        rootMargin: "500px 0px"
    });

    const isRotated = pageInfo.rotation % 180 !== 0;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const cssWidth = (isRotated ? pageInfo.height : pageInfo.width) / (2 * dpr) * scale;
    const cssHeight = (isRotated ? pageInfo.width : pageInfo.height) / (2 * dpr) * scale;
    
    return (
        <div
            ref={inViewRef}
            id={`page-container-${pageInfo.pageNumber}`}
            className="page"
            style={{ 
                width: cssWidth, 
                height: cssHeight,
                ['--vw' as any]: `${cssWidth}px`,
                ['--vh' as any]: `${cssHeight}px`,
            }}
            onMouseDown={onMouseDown}
            onMouseMove={onMouseMove}
        >
            <PdfPage
                pdfDoc={pdfDoc}
                pageInfo={pageInfo}
                scale={scale}
                inView={inView}
                isTextSelectable={isTextSelectable}
                textContent={textContent}
                onTextContentLoad={(content) => onTextContentLoad(index, content)}
            >
                {children}
            </PdfPage>
        </div>
    );
});

