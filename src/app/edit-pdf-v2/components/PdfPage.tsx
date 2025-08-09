
"use client";

import * as React from "react";
import { type PDFDocumentProxy, type RenderTask, type PDFPageProxy, type TextContent } from "pdfjs-dist";
import type { PageInfo } from "../types";
import { Loader2 } from "lucide-react";
import { useInView } from "react-intersection-observer";
import { cn } from "@/lib/utils";
import { EditorContext } from '../page';


function TextLayer({ textContent, viewport }: {textContent: TextContent | null, viewport: any}) {
    const { state: { editorMode, activeShapeId, activeTextBoxId, activeImageId }, pdfjs } = React.useContext(EditorContext);
    if (!textContent || !viewport || !pdfjs) return null;

    const isInteractive = editorMode === 'select' && !activeShapeId && !activeTextBoxId && !activeImageId;

    const { items, styles } = textContent;

    return (
        <div className={cn(
            "absolute top-0 left-0 w-full h-full text-layer", 
            !isInteractive && "pointer-events-none"
        )}>
            {items.map((item: any, idx) => {
                const style = styles[item.fontName];
                let tx = pdfjs.Util.transform(viewport.transform, item.transform);

                const defaultColor = [0, 0, 0];
                const color = item.color ? pdfjs.Util.makeCssRgb(item.color[0], item.color[1], item.color[2]) : pdfjs.Util.makeCssRgb(defaultColor[0], defaultColor[1], defaultColor[2]);

                const textStyle: React.CSSProperties = {
                    fontFamily: style?.fontFamily || 'sans-serif',
                    transform: `matrix(${tx.join(',')})`,
                    fontSize: `${Math.sqrt(tx[2] * tx[2] + tx[3] * tx[3])}px`,
                    color: color,
                    left: `${tx[4]}px`,
                    top: `${tx[5]}px`,
                    position: 'absolute',
                    whiteSpace: 'pre',
                    pointerEvents: 'auto',
                    userSelect: 'text',
                    transformOrigin: '0% 0%',
                };
                return <span style={textStyle} key={idx}>{item.str}</span>
            })}
        </div>
    )
}

interface PdfPageProps {
  pageInfo: PageInfo;
}


export function PdfPage({ 
    pageInfo, 
    children 
}: React.PropsWithChildren<PdfPageProps>) {
  const { state, dispatch, pdfjs } = React.useContext(EditorContext);
  const { scale, pdfDoc } = state;
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const pageContainerRef = React.useRef<HTMLDivElement>(null);
  const [isRendering, setIsRendering] = React.useState(false);
  const [textContent, setTextContent] = React.useState<TextContent | null>(null);
  const [viewport, setViewport] = React.useState<any>(null);
  const renderTaskRef = React.useRef<RenderTask | null>(null);

  const { ref: inViewRef, inView } = useInView({
    threshold: 0,
    rootMargin: "500px 0px"
  });

  const pageNumber = pageInfo.pageNumber;
  const rotation = pageInfo.rotation;
  
  React.useEffect(() => {
    let isCancelled = false;
    let pageProxy: PDFPageProxy | null = null;
    
    if (inView && pdfDoc) {
      const renderPage = async () => {
        setIsRendering(true);
        setTextContent(null);
        try {
          pageProxy = await pdfDoc.getPage(pageNumber);
          if (isCancelled) return;
  
          const renderScale = 2 * (window.devicePixelRatio || 1);
          const pageViewport = pageProxy.getViewport({ scale: renderScale, rotation: 0 });
          setViewport(pageViewport);
          
          const canvas = canvasRef.current;
          if (canvas) {
              const ctx = canvas.getContext("2d");
              if (ctx) {
                  canvas.height = pageViewport.height;
                  canvas.width = pageViewport.width;
                  const renderContext = { canvasContext: ctx, viewport: pageViewport };
                  if (renderTaskRef.current) renderTaskRef.current.cancel();
                  
                  const renderTask = pageProxy.render(renderContext);
                  renderTaskRef.current = renderTask;
                  await renderTask.promise;
              }
          }
         
          if (isCancelled) return;
          
          const extractedTextContent = await pageProxy.getTextContent();
          if (isCancelled) return;
  
          setTextContent(extractedTextContent);
          setIsRendering(false);
  
        } catch (error: any) {
          if (error.name !== 'RenderingCancelledException') {
              console.error(`Failed to render page ${pageNumber}`, error);
          }
        } 
      };
      renderPage();
    }

    return () => {
      isCancelled = true;
      if (pageProxy) {
        pageProxy.cleanup();
      }
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [inView, pdfDoc, pageNumber, scale, rotation]);

  const isRotated = pageInfo.rotation % 180 !== 0;
  
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const originalWidth = pageInfo.width / (2 * dpr);
  const originalHeight = pageInfo.height / (2 * dpr);
  
  const displayWidth = originalWidth * scale;
  const displayHeight = originalHeight * scale;

  const containerWidth = isRotated ? displayHeight : displayWidth;
  const containerHeight = isRotated ? displayWidth : displayHeight;

  const isDrawingMode = state.editorMode === 'shape' || (state.editorMode === 'image' && !!state.pendingImage) || state.editorMode === 'text';
  
  const getCoordsFromEvent = (e: React.MouseEvent) => {
      if (!pageContainerRef.current) return {x: 0, y: 0};
      const rect = pageContainerRef.current.getBoundingClientRect();
      const x = (e.clientX - rect.left);
      const y = (e.clientY - rect.top);
      return {x, y};
  }

  const handleMouseDown = (e: React.MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.dataset.resize || target.dataset.draggableShape || target.dataset.draggableImage || target.dataset.draggableTextbox) return;
      if (target.closest('.text-layer span')) return;

      if (!isDrawingMode) return;
      const {x, y} = getCoordsFromEvent(e);
      const pageIndex = pageInfo.pageNumber - 1;

      if (state.editorMode === 'text') {
        dispatch({ type: 'ADD_TEXTBOX', payload: { pageIndex, x: x/scale, y: y/scale } });
      } else if (state.editorMode === 'shape' && state.drawingShape) {
        dispatch({ type: 'START_DRAWING_SHAPE', payload: { pageIndex, x: x/scale, y: y/scale } });
      } else if (state.editorMode === 'image' && state.pendingImage) {
        dispatch({ type: 'ADD_IMAGE', payload: { pageIndex, x: x/scale, y: y/scale } });
      }
  }

  const handleMouseMove = (e: React.MouseEvent) => {
      if (!isDrawingMode || !state.isDrawing) return;
      const {x, y} = getCoordsFromEvent(e);
      dispatch({ type: 'UPDATE_DRAWING_SHAPE', payload: { x: x/scale, y: y/scale } });
  }
  
  const handleMouseUp = (e: React.MouseEvent) => {
      if (!isDrawingMode || !state.isDrawing) return;
      dispatch({ type: 'FINISH_DRAWING_SHAPE' });
  }

  return (
    <div 
      ref={inViewRef}
      id={`page-${pageNumber}`}
      className="relative bg-white shadow-lg"
      style={{
        width: `${containerWidth}px`,
        height: `${containerHeight}px`,
      }}
    >
        <div 
          ref={pageContainerRef}
          style={{ 
            width: displayWidth,
            height: displayHeight,
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
            transformOrigin: 'center center',
          }}
          className="page-canvas-container"
        >
          <canvas 
            ref={canvasRef} 
            className="absolute top-0 left-0 z-0" 
            style={{ width: '100%', height: '100%', pointerEvents: 'none' }} 
          />
          
          <TextLayer 
            textContent={textContent}
            viewport={viewport}
          />
          
           <div className="absolute top-0 left-0 w-full h-full z-20 pointer-events-none">
                {children}
           </div>

            <div 
                className="absolute top-0 left-0 w-full h-full z-30 drawing-pane"
                style={{pointerEvents: isDrawingMode ? 'auto' : 'none'}}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
            />
        </div>

      {(isRendering && !textContent) && (
          <div className="absolute inset-0 bg-white/50 flex items-center justify-center z-40">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
      )}
    </div>
  );
}
