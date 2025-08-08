
"use client";

import * as React from "react";
import { type PDFDocumentProxy, type RenderTask, type PDFPageProxy } from "pdfjs-dist";
import type { PageInfo } from "../types";
import { Loader2 } from "lucide-react";
import { useInView } from "react-intersection-observer";

interface PdfPageProps {
  pdfDoc: PDFDocumentProxy;
  pageInfo: PageInfo;
  scale: number;
}

export function PdfPage({ pdfDoc, pageInfo, scale }: PdfPageProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [isRendering, setIsRendering] = React.useState(false);
  const [hasBeenRendered, setHasBeenRendered] = React.useState(false);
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

        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;
        
        const renderScale = 2 * (window.devicePixelRatio || 1);
        const viewport = pageProxy.getViewport({ scale: renderScale, rotation: rotation }); 
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        const renderContext = {
          canvasContext: ctx,
          viewport: viewport,
        };
        
        if (renderTaskRef.current) {
            renderTaskRef.current.cancel();
        }
        
        const renderTask = pageProxy.render(renderContext);
        renderTaskRef.current = renderTask;

        await renderTask.promise;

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
          // It's important to cleanup render task if it's cancelled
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
      }
    };
  }, [inView, hasBeenRendered, pdfDoc, pageNumber, rotation]);
  
  // Rerender when scale changes as well.
  React.useEffect(() => {
    setHasBeenRendered(false);
  }, [scale, rotation]);


  // Determine if the page is rotated to a portrait orientation
  const isRotated = rotation % 180 !== 0;

  // We use a high-res scale for the viewport to get crisp dimensions
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const baseWidth = pageInfo.width / (2 * dpr);
  const baseHeight = pageInfo.height / (2 * dpr);

  // Swap width and height for the outer container if rotated
  const containerWidth = isRotated ? baseHeight : baseWidth;
  const containerHeight = isRotated ? baseWidth : baseHeight;

  return (
    <div 
      ref={inViewRef}
      id={`page-${pageNumber}`}
      className="relative bg-white shadow-lg"
      style={{
        width: `${containerWidth * scale}px`,
        height: `${containerHeight * scale}px`,
      }}
    >
      <div
        className="absolute top-0 left-0 w-full h-full"
        style={{
          transform: `scale(${scale})`,
          transformOrigin: 'center center',
        }}
      >
        <div 
          style={{ 
            width: baseWidth, 
            height: baseHeight,
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
            transformOrigin: 'center center',
          }}
        >
          <canvas ref={canvasRef} className="rounded-sm" style={{ width: '100%', height: '100%' }} />
        </div>
      </div>
      {(isRendering || !hasBeenRendered) && (
          <div className="absolute inset-0 bg-white/50 flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
      )}
    </div>
  );
}
