
"use client";

import * as React from "react";
import { type PDFDocumentProxy, type RenderTask, type PDFPageProxy, type TextContent } from "pdfjs-dist";
import * as pdfjs from "pdfjs-dist";
import type { PageInfo } from "../types";
import { Loader2 } from "lucide-react";
import { useInView } from "react-intersection-observer";
import type { EditorMode } from "../page";
import { cn } from "@/lib/utils";

interface PdfPageProps {
  pdfDoc: PDFDocumentProxy;
  pageInfo: PageInfo;
  scale: number;
  editorMode: EditorMode;
  children: React.ReactNode;
}

export function PdfPage({ 
    pdfDoc, 
    pageInfo, 
    scale, 
    editorMode, 
    children 
}: PdfPageProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const textLayerRef = React.useRef<HTMLDivElement>(null);
  const pageContainerRef = React.useRef<HTMLDivElement>(null);
  const [isRendering, setIsRendering] = React.useState(false);
  
  const { ref: inViewRef, inView } = useInView({
    threshold: 0,
    rootMargin: "500px 0px"
  });

  const pageNumber = pageInfo.pageNumber;
  const rotation = pageInfo.rotation;
  
  React.useEffect(() => {
    let isCancelled = false;
    let pageProxy: PDFPageProxy | null = null;
    let renderTask: RenderTask | null = null;
    
    const renderPage = async () => {
      if (!inView || !pdfDoc) return;
      
      setIsRendering(true);

      try {
        pageProxy = await pdfDoc.getPage(pageNumber);
        if (isCancelled) return;
        
        const dpr = window.devicePixelRatio || 1;
        const viewport = pageProxy.getViewport({ scale, rotation });

        const pageContainer = pageContainerRef.current;
        if(pageContainer) {
            pageContainer.style.width = `${viewport.width}px`;
            pageContainer.style.height = `${viewport.height}px`;
        }
        
        // --- Canvas Rendering ---
        const canvas = canvasRef.current;
        if (canvas) {
            const ctx = canvas.getContext("2d");
            if (ctx) {
                canvas.width = viewport.width * dpr;
                canvas.height = viewport.height * dpr;
                canvas.style.width = `${viewport.width}px`;
                canvas.style.height = `${viewport.height}px`;
                
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

                const renderContext = { canvasContext: ctx, viewport };
                renderTask = pageProxy.render(renderContext);
                await renderTask.promise;
            }
        }
        
        if (isCancelled) return;

        // --- Text Layer Rendering ---
        const textLayerDiv = textLayerRef.current;
        if (textLayerDiv) {
            textLayerDiv.innerHTML = ''; // Clear previous
            
            // Set the required CSS variable for renderTextLayer
            textLayerDiv.style.setProperty('--scale-factor', String(scale));

            const textContent = await pageProxy.getTextContent();
            if (isCancelled) return;

            await pdfjs.renderTextLayer({
                textContentSource: textContent,
                container: textLayerDiv,
                viewport,
            }).promise;
        }

      } catch (error: any) {
        if (error.name !== 'RenderingCancelledException') {
            console.error(`Failed to render page ${pageNumber}`, error);
        }
      } finally {
        if (!isCancelled) {
          setIsRendering(false);
        }
        pageProxy?.cleanup();
      }
    };

    renderPage();

    return () => {
      isCancelled = true;
      renderTask?.cancel();
    };
  }, [inView, pdfDoc, pageNumber, scale, rotation]);

  const isTextSelectMode = editorMode === 'select';

  return (
    <div 
      ref={pageContainerRef}
      className="relative bg-white shadow-lg"
    >
        <div ref={inViewRef}>
            <canvas ref={canvasRef} className="z-10 absolute top-0 left-0" />
            <div 
                ref={textLayerRef} 
                className={cn("textLayer z-20", isTextSelectMode ? 'pointer-events-auto' : 'pointer-events-none')}
                style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                }}
            />
            <div 
                className="z-30"
                style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    width: '100%',
                    height: '100%',
                    pointerEvents: isTextSelectMode ? 'none' : 'auto',
                }}
            >
                {children}
            </div>
        </div>
      {isRendering && (
          <div className="absolute inset-0 bg-white/50 flex items-center justify-center z-50">
            <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
          </div>
      )}
    </div>
  );
}
