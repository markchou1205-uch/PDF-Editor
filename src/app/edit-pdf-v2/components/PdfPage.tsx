
"use client";

import * as React from "react";
import { type PDFDocumentProxy, type RenderTask, type PDFPageProxy, type TextContent as PdfjsTextContent, type PageViewport } from "pdfjs-dist";
import * as pdfjs from "pdfjs-dist";
import { Loader2 } from "lucide-react";
import type { PageInfo, TextContent } from "../types";


interface TextLayerProps {
    textContent: PdfjsTextContent;
    scale: number;
    viewport: PageViewport;
}

function TextLayer({ textContent, viewport }: TextLayerProps) {
    const textLayerRef = React.useRef<HTMLDivElement>(null);
    const textRenderTaskRef = React.useRef<any | null>(null);
    const [isRendered, setIsRendered] = React.useState(false);


    React.useEffect(() => {
        const textLayerDiv = textLayerRef.current;
        if (!textLayerDiv || !textContent || isRendered) return;

        let isCancelled = false;
        
        const render = async () => {
            if (textRenderTaskRef.current) {
                textRenderTaskRef.current.cancel();
            }
            
            textLayerDiv.innerHTML = '';
            
            try {
                textRenderTaskRef.current = pdfjs.renderTextLayer({
                    textContentSource: textContent,
                    container: textLayerDiv,
                    viewport,
                    textDivs: [],
                });
                await textRenderTaskRef.current.promise;
                if (!isCancelled) {
                    setIsRendered(true);
                }
            } catch (error: any) {
                 if (error.name !== 'RenderingCancelledException') {
                    console.error('TextLayer render error:', error);
                }
            } finally {
                textRenderTaskRef.current = null;
            }
        };

        render();

        return () => {
            isCancelled = true;
            if (textRenderTaskRef.current) {
                textRenderTaskRef.current.cancel();
                textRenderTaskRef.current = null;
            }
        };

    }, [textContent, viewport, isRendered]);
    
    // Reset rendered state when scale/rotation changes
    React.useEffect(() => {
        setIsRendered(false);
    }, [viewport.scale, viewport.rotation]);

    return (
        <div
            ref={textLayerRef}
            className="textLayer"
        />
    );
}

interface PdfPageProps {
  pdfDoc: PDFDocumentProxy;
  pageInfo: PageInfo;
  scale: number;
  isTextSelectable: boolean;
  textContent: TextContent | undefined;
  onTextContentLoad: (content: TextContent) => void;
  children: React.ReactNode;
}

export function PdfPage({
    pdfDoc,
    pageInfo,
    scale,
    isTextSelectable,
    textContent,
    onTextContentLoad,
    children
}: PdfPageProps) {
    const canvasRef = React.useRef<HTMLCanvasElement>(null);
    const renderTaskRef = React.useRef<RenderTask | null>(null);
   
    const { pageNumber, rotation } = pageInfo;
    
    // This viewport is now the single source of truth for geometry
    const viewport = React.useMemo(() => {
        const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
        // The original page info was created with a scale of 2 * dpr. We divide by it to get the original size.
        const originalWidth = pageInfo.width / (2 * dpr); 
        const originalHeight = pageInfo.height / (2 * dpr);
        const unscaledViewport = new pdfjs.PageViewport({ viewBox: [0, 0, originalWidth, originalHeight], scale: 1, rotation, offsetX: 0, offsetY: 0 });
        return unscaledViewport.clone({ scale, rotation });
    }, [pageInfo, scale, rotation]);


    React.useEffect(() => {
        let isCancelled = false;
        let pageProxy: PDFPageProxy | null = null;
        
        const paintCanvas = () => {
             const canvas = canvasRef.current;
             if (!pageProxy || !canvas) return;
             
             if (renderTaskRef.current) {
                renderTaskRef.current.cancel();
                renderTaskRef.current = null;
            }
             
            const dpr = window.devicePixelRatio || 1;
            const ctx = canvas.getContext("2d");
            if (!ctx) return;

            canvas.width = Math.floor(viewport.width * dpr);
            canvas.height = Math.floor(viewport.height * dpr);
            canvas.style.width = `100%`;
            canvas.style.height = `100%`;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

            requestAnimationFrame(() => {
                if(isCancelled) return;
                const renderContext = { canvasContext: ctx, viewport };
                renderTaskRef.current = pageProxy!.render(renderContext);
                renderTaskRef.current.promise.finally(() => {
                   renderTaskRef.current = null;
                });
            });
        };
        
        const loadAndRender = async () => {
            if (!pdfDoc) return;
            
            try {
                pageProxy = await pdfDoc.getPage(pageNumber);
                if (isCancelled) return;

                paintCanvas();
                
                if (!textContent) {
                    const newTextContent = await pageProxy.getTextContent();
                    if (isCancelled) return;
                    // @ts-ignore
                    newTextContent.viewport = viewport;
                    onTextContentLoad(newTextContent as TextContent);
                }
            } catch (error: any) {
                if (error.name !== 'RenderingCancelledException') {
                    console.error(`Failed to render page ${pageNumber}`, error);
                }
            } 
        };
        
        loadAndRender();

        return () => {
            isCancelled = true;
            if (renderTaskRef.current) {
                renderTaskRef.current.cancel();
            }
             // pageProxy is local to useEffect, no cleanup needed here as it's not stored in state/ref
        };
    }, [pdfDoc, pageNumber, viewport, textContent, onTextContentLoad]);

    return (
        <>
            <canvas ref={canvasRef} className="canvasLayer" />
            {textContent && <TextLayer textContent={textContent.textContent} viewport={viewport} />}
            <div
                className="absolute top-0 left-0 w-full h-full pointer-events-none z-30"
                style={{ pointerEvents: isTextSelectable ? 'none' : 'auto' }}
            >
                {children}
            </div>
        </>
    );
}
