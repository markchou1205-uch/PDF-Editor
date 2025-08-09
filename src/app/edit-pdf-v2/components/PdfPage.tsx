
"use client";

import * as React from "react";
import { type PDFDocumentProxy, type RenderTask, type PDFPageProxy, type TextContent } from "pdfjs-dist";
import { Util } from 'pdfjs-dist/legacy/build/pdf';
import type { PageInfo } from "../types";
import { Loader2 } from "lucide-react";
import { useInView } from "react-intersection-observer";
import { cn } from "@/lib/utils";

interface PdfPageProps {
  pdfDoc: PDFDocumentProxy;
  pageInfo: PageInfo;
  scale: number;
  isDrawingMode: boolean;
  isManipulatingObject: boolean;
  onPageMouseDown: (pageIndex: number, x: number, y: number) => void;
  onPageMouseMove: (pageIndex: number, x: number, y: number) => void;
  onPageMouseUp: (pageIndex: number) => void;
}

function TextLayer({ textContent, scale, isInteractive, viewport }: {textContent: TextContent | null, scale: number, isInteractive: boolean, viewport: any}) {
    if (!textContent || !viewport) return null;

    const textLayerRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        if (!textLayerRef.current) return;
    
        textLayerRef.current.innerHTML = ''; // Clear previous content
    
        const textLayerDiv = textLayerRef.current;
        const textItems = textContent.items;
        const textStyles = textContent.styles;
    
        textItems.forEach((item: any) => {
            let tx = Util.transform(viewport.transform, item.transform);
    
            const style = textStyles[item.fontName];
            const textDiv = document.createElement('span');
    
            textDiv.style.fontFamily = style.fontFamily;
            textDiv.style.transform = `matrix(${tx.join(',')})`;
            textDiv.style.fontSize = `${Math.sqrt(tx[2] * tx[2] + tx[3] * tx[3])}px`;
            textDiv.style.color = Util.makeCssRgb(item.color || [0,0,0]);
            textDiv.style.left = `${tx[4]}px`;
            textDiv.style.top = `${tx[5]}px`;
            textDiv.style.position = 'absolute';
            textDiv.style.whiteSpace = 'pre';
            textDiv.style.pointerEvents = 'auto';
            textDiv.style.userSelect = 'text';
            textDiv.style.transformOrigin = '0% 0%';
            
            textDiv.textContent = item.str;
            textLayerDiv.appendChild(textDiv);
        });
    
      }, [textContent, viewport]);


    return (
        <div 
            ref={textLayerRef}
            className={cn(
            "absolute top-0 left-0 w-full h-full text-layer", 
            !isInteractive && "pointer-events-none"
        )}>
        </div>
    )
}

export function PdfPage({ 
    pdfDoc, 
    pageInfo, 
    scale, 
    isDrawingMode,
    isManipulatingObject,
    onPageMouseDown, 
    onPageMouseMove, 
    onPageMouseUp, 
    children 
}: React.PropsWithChildren<PdfPageProps>) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const pageContainerRef = React.useRef<HTMLDivElement>(null);
  const [isRendering, setIsRendering] = React.useState(false);
  const [hasBeenRendered, setHasBeenRendered] = React.useState(false);
  const [textContent, setTextContent] = React.useState<TextContent | null>(null);
  const [viewport, setViewport] = React.useState<any>(null);
  const renderTaskRef = React.useRef<RenderTask | null>(null);

  const { ref: inViewRef, inView } = useInView({
    threshold: 0,
    rootMargin: "500px 0px"
  });

  const pageNumber = pageInfo.pageNumber;
  const rotation = pageInfo.rotation;
  
  const lastRendered = React.useRef({scale, rotation});

  React.useEffect(() => {
    let isCancelled = false;

    const needsReRender = lastRendered.current.scale !== scale || lastRendered.current.rotation !== rotation;
    if (needsReRender) {
      setHasBeenRendered(false);
      setTextContent(null);
    }
    
    if (!inView || (hasBeenRendered && !needsReRender)) return;

    const renderPage = async () => {
      setIsRendering(true);
      let pageProxy: PDFPageProxy | null = null;
      try {
        pageProxy = await pdfDoc.getPage(pageNumber);
        if (isCancelled) return;

        const renderScale = 2 * (window.devicePixelRatio || 1);
        const pageViewport = pageProxy.getViewport({ scale: renderScale, rotation: 0 });
        setViewport(pageViewport);
        
        // Render Canvas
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
        
        // Extract Text Layer
        const extractedTextContent = await pageProxy.getTextContent();
        if (isCancelled) return;

        setTextContent(extractedTextContent);
        setIsRendering(false);
        setHasBeenRendered(true);
        lastRendered.current = { scale, rotation };

      } catch (error: any) {
        if (error.name !== 'RenderingCancelledException') {
            console.error(`Failed to render page ${pageNumber}`, error);
        }
      } finally {
        if (pageProxy) pageProxy.cleanup();
        if (isCancelled) {
          renderTaskRef.current?.cancel();
          renderTaskRef.current = null;
        }
      }
    };

    renderPage();

    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        renderTaskRef.current.cancel();
        renderTaskRef.current = null;
      }
    };
  }, [inView, hasBeenRendered, pdfDoc, pageNumber, scale, rotation]);

  const isRotated = pageInfo.rotation % 180 !== 0;
  
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const originalWidth = pageInfo.width / (2 * dpr);
  const originalHeight = pageInfo.height / (2 * dpr);
  
  const displayWidth = originalWidth * scale;
  const displayHeight = originalHeight * scale;

  const containerWidth = isRotated ? displayHeight : displayWidth;
  const containerHeight = isRotated ? displayWidth : displayHeight;
  
  const getCoordsFromEvent = (e: React.MouseEvent) => {
      if (!pageContainerRef.current) return {x: 0, y: 0};
      const rect = pageContainerRef.current.getBoundingClientRect();
      const x = (e.clientX - rect.left);
      const y = (e.clientY - rect.top);
      return {x, y};
  }

  const handleMouseDown = (e: React.MouseEvent) => {
      const target = e.target as HTMLElement;
      // Prevent triggering drawing if clicking on an existing object control handle
      if (target.dataset.resize || target.dataset.draggableShape || target.dataset.draggableImage || target.dataset.draggableTextbox) return;

      if (!isDrawingMode) return;
      const {x, y} = getCoordsFromEvent(e);
      onPageMouseDown(pageInfo.pageNumber - 1, x / scale, y / scale);
  }

  const handleMouseMove = (e: React.MouseEvent) => {
      if (!isDrawingMode) return;
      const {x, y} = getCoordsFromEvent(e);
      onPageMouseMove(pageInfo.pageNumber - 1, x / scale, y / scale);
  }
  
  const handleMouseUp = (e: React.MouseEvent) => {
      if (!isDrawingMode) return;
      onPageMouseUp(pageInfo.pageNumber - 1);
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
          {/* Layer 1: Canvas for PDF rendering */}
          <canvas 
            ref={canvasRef} 
            className="absolute top-0 left-0 z-0" 
            style={{ width: '100%', height: '100%', pointerEvents: 'none' }} 
          />
          
          {/* Layer 2: Text Layer for selection */}
          <TextLayer 
            textContent={textContent} 
            scale={scale} 
            isInteractive={!isDrawingMode && !isManipulatingObject}
            viewport={viewport}
          />
          
          {/* Layer 3: Annotations (Shapes, Images, TextBoxes) */}
           <div className="absolute top-0 left-0 w-full h-full z-20 pointer-events-none">
                {children}
           </div>

           {/* Layer 4: Drawing Pane - listens for mouse events to create new annotations */}
            <div 
                className="absolute top-0 left-0 w-full h-full z-30 drawing-pane"
                style={{pointerEvents: isDrawingMode ? 'auto' : 'none'}}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
            />
        </div>

      {/* Loading Indicator */}
      {(isRendering || !hasBeenRendered) && (
          <div className="absolute inset-0 bg-white/50 flex items-center justify-center z-40">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
      )}
    </div>
  );
}

    