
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
  onVisible: () => void;
}

export function PdfPage({ pdfDoc, pageInfo, scale, onVisible }: PdfPageProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const [isRendering, setIsRendering] = React.useState(false);
  const renderTaskRef = React.useRef<RenderTask | null>(null);
  const pageRef = React.useRef<PDFPageProxy | null>(null);
  const { ref: inViewRef, inView } = useInView({
    threshold: 0.1,
  });
  
  const [hasBeenRendered, setHasBeenRendered] = React.useState(false);

  React.useEffect(() => {
    if (inView) {
      onVisible();
    }
  }, [inView, onVisible]);

  React.useEffect(() => {
    if (!inView || hasBeenRendered) return;

    let isCancelled = false;
    let renderTask: RenderTask | null = null;
    let pageProxy: PDFPageProxy | null = null;

    const renderPage = async () => {
      if (!canvasRef.current) return;
      
      setIsRendering(true);

      try {
        pageProxy = await pdfDoc.getPage(pageInfo.pageNumber);
        if (isCancelled) return;
        
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        const renderScale = 2;
        const viewport = pageProxy.getViewport({ scale: renderScale * dpr, rotation: 0 }); 
        
        canvas.height = viewport.height;
        canvas.width = viewport.width;

        const renderContext = {
          canvasContext: ctx,
          viewport: viewport,
        };
        
        if (renderTaskRef.current) {
            await renderTaskRef.current.cancel();
        }
        
        renderTask = pageProxy.render(renderContext);
        renderTaskRef.current = renderTask;

        await renderTask.promise;

        if (!isCancelled) {
          setIsRendering(false);
          setHasBeenRendered(true);
        }
      } catch (error: any) {
        if (error?.name !== 'RenderingCancelledException') {
            console.error(`Failed to render page ${pageInfo.pageNumber}`, error);
        }
        if (!isCancelled) {
            setIsRendering(false);
        }
      }
    };

    renderPage();

    return () => {
      isCancelled = true;
      if (renderTask) {
        renderTask.cancel();
      }
      renderTaskRef.current = null;
      if (pageProxy) {
        pageProxy.cleanup();
      }
    };
  }, [inView, hasBeenRendered, pdfDoc, pageInfo.pageNumber]);

  React.useEffect(() => {
    setHasBeenRendered(false);
  }, [pageInfo.rotation]);

  const isRotated = pageInfo.rotation % 180 !== 0;
  
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  const displayWidth = pageInfo.width / dpr;
  const displayHeight = pageInfo.height / dpr;

  const containerWidth = isRotated ? displayHeight : displayWidth;
  const containerHeight = isRotated ? displayWidth : displayHeight;

  return (
    <div 
      ref={inViewRef}
      id={`page-${pageInfo.pageNumber}`}
      className="relative bg-white shadow-lg"
      style={{
        width: containerWidth,
        height: containerHeight,
        transform: `scale(${scale})`,
        transformOrigin: 'center center',
      }}
    >
      <div className="absolute top-0 left-0" style={{
          width: displayWidth,
          height: displayHeight,
          transform: `rotate(${pageInfo.rotation}deg)`,
          transformOrigin: 'center center',
          top: (containerHeight - displayHeight) / 2,
          left: (containerWidth - displayWidth) / 2
      }}>
          <canvas ref={canvasRef} className="rounded-sm absolute top-0 left-0" style={{ width: '100%', height: '100%' }} />
      </div>
      {(isRendering || !hasBeenRendered) && (
          <div className="absolute inset-0 bg-white/50 flex items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
      )}
    </div>
  );
}
