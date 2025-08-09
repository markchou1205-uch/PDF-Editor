
"use client";

import * as React from "react";
import { type PDFDocumentProxy, type RenderTask, type PDFPageProxy, type TextContent } from "pdfjs-dist";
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

function TextLayer({ textContent, scale, isInteractive }: {textContent: TextContent | null, scale: number, isInteractive: boolean}) {
    if (!textContent) return null;

    return (
        <div className={cn(
            "absolute top-0 left-0 w-full h-full text-layer", 
            !isInteractive && "pointer-events-none"
        )}>
            {textContent.items.map((item: any, idx) => {
                const viewport = textContent.transform.map(t => t * scale);
                 
                const style: React.CSSProperties = {
                    left: `${item.transform[4] * scale}px`,
                    top: `${item.transform[5] * scale}px`,
                    height: `${item.height * scale}px`,
                    width: `${item.width * scale}px`,
                    fontFamily: item.fontName,
                    fontSize: `${item.height * scale}px`,
                    lineHeight: 1,
                    transform: `scaleX(${item.transform[0]})`,
                    transformOrigin: 'left bottom',
                    position: 'absolute',
                    whiteSpace: 'pre',
                    pointerEvents: 'auto',
                    userSelect: 'text',
                 };
                return <span key={idx} style={style}>{item.str}</span>
            })}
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
  const renderTaskRef = React.useRef<RenderTask | null>(null);

  const { ref: inViewRef, inView } = useInView({
    threshold: 0,
    rootMargin: "500px 0px"
  });

  const pageNumber = pageInfo.pageNumber;
  const rotation = pageInfo.rotation;

  React.useEffect(() => {
    let isCancelled = false;
    
    if (!inView || hasBeenRendered) return;

    const renderPage = async () => {
      setIsRendering(true);
      let pageProxy: PDFPageProxy | null = null;
      try {
        pageProxy = await pdfDoc.getPage(pageNumber);
        if (isCancelled) return;

        const renderScale = 2 * (window.devicePixelRatio || 1);
        const viewport = pageProxy.getViewport({ scale: renderScale, rotation: 0 });
        
        // Render Canvas
        const canvas = canvasRef.current;
        if (canvas) {
            const ctx = canvas.getContext("2d");
            if (ctx) {
                canvas.height = viewport.height;
                canvas.width = viewport.width;
                const renderContext = { canvasContext: ctx, viewport: viewport };
                if (renderTaskRef.current) renderTaskRef.current.cancel();
                
                const renderTask = pageProxy.render(renderContext);
                renderTaskRef.current = renderTask;
                await renderTask.promise;
            }
        }
       

        if (isCancelled) return;
        
        // Extract Text Layer
        const textContent = await pageProxy.getTextContent();
        if (isCancelled) return;

        setTextContent(textContent);
        setIsRendering(false);
        setHasBeenRendered(true);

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
  }, [inView, hasBeenRendered, pdfDoc, pageNumber]);
  
  React.useEffect(() => {
    setHasBeenRendered(false);
    setTextContent(null);
  }, [scale, rotation]);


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
            style={{ width: '100%', height: '100%'}} 
          />
          
          {/* Layer 2: Text Layer for selection */}
          <TextLayer textContent={textContent} scale={scale} isInteractive={!isDrawingMode && !isManipulatingObject} />
          
          {/* Layer 3: Annotations (Shapes, Images, TextBoxes) */}
           <div className="absolute top-0 left-0 w-full h-full z-20 pointer-events-none">
                {children}
           </div>

           {/* Layer 4: Drawing Pane */}
            <div 
                className="absolute top-0 left-0 w-full h-full z-30"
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
