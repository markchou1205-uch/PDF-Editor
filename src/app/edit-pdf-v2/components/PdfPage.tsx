
"use client";

import * as React from "react";
import { type PDFDocumentProxy, type RenderTask, type PDFPageProxy, type PageViewport } from "pdfjs-dist";
import type { PageInfo, TextContent } from "../types";
import { Loader2 } from "lucide-react";
import * as pdfjs from "pdfjs-dist";
import { useInView } from "react-intersection-observer";

interface PdfPageProps {
    pdfDoc: PDFDocumentProxy;
    pageInfo: PageInfo;
    scale: number;
    isTextSelectable: boolean;
    textContent: TextContent | undefined;
    onTextContentLoad: (pageIndex: number, content: TextContent) => void;
    children: React.ReactNode;
}

export function PdfPage({
    pdfDoc,
    pageInfo,
    scale,
    isTextSelectable,
    textContent: cachedTextContent,
    onTextContentLoad,
    children
}: PdfPageProps) {
    const canvasRef = React.useRef<HTMLCanvasElement>(null);
    const textLayerRef = React.useRef<HTMLDivElement>(null);
    const [viewport, setViewport] = React.useState<PageViewport | null>(null);
    
    const renderTaskRef = React.useRef<RenderTask | null>(null);
    const textRenderTaskRef = React.useRef<any | null>(null);
    const isTextRendering = React.useRef(false);

    const { ref: inViewRef, inView } = useInView({
        threshold: 0,
        rootMargin: "500px 0px"
    });

    const { pageNumber, rotation } = pageInfo;
    const pageIndex = pageNumber - 1;

    React.useEffect(() => {
        let isCancelled = false;
        
        const renderPage = async () => {
            if (!pdfDoc || !inView) return;
            
            let pageProxy: PDFPageProxy | null = null;
            try {
                pageProxy = await pdfDoc.getPage(pageNumber);
                if (isCancelled) {
                    if (pageProxy) pageProxy.cleanup();
                    return;
                }

                const newViewport = pageProxy.getViewport({ scale, rotation });
                setViewport(newViewport);

                const canvas = canvasRef.current;
                const textLayerDiv = textLayerRef.current;
                
                // Render Canvas
                if (canvas) {
                    if (renderTaskRef.current) {
                        renderTaskRef.current.cancel();
                    }
                    const dpr = window.devicePixelRatio || 1;
                    const ctx = canvas.getContext("2d");
                    if (ctx) {
                        canvas.width = Math.floor(newViewport.width * dpr);
                        canvas.height = Math.floor(newViewport.height * dpr);
                        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                        
                        try {
                           renderTaskRef.current = pageProxy.render({ canvasContext: ctx, viewport: newViewport });
                           await renderTaskRef.current.promise;
                        } catch (e: any) {
                            if (e.name !== 'RenderingCancelledException') {
                                throw e;
                            }
                        }
                    }
                }
                
                // Render Text Layer
                if (textLayerDiv && !isTextRendering.current) {
                    isTextRendering.current = true;
                    if (textRenderTaskRef.current) {
                        textRenderTaskRef.current.cancel();
                    }

                    try {
                        let textContent = cachedTextContent;
                        if (!textContent) {
                            const newContent = await pageProxy.getTextContent() as TextContent;
                            if (isCancelled) return;
                            onTextContentLoad(pageIndex, newContent);
                            textContent = newContent;
                        }

                        if (textContent) {
                            textLayerDiv.innerHTML = '';
                            textLayerDiv.style.setProperty('--scale-factor', String(scale));
                            
                            textRenderTaskRef.current = pdfjs.renderTextLayer({
                                textContentSource: textContent,
                                container: textLayerDiv,
                                viewport: newViewport,
                                textDivs: [],
                            });

                            await textRenderTaskRef.current.promise;
                        }
                    } catch(e: any) {
                        if (e.name !== 'RenderingCancelledException') {
                            throw e;
                        }
                    } finally {
                        isTextRendering.current = false;
                    }
                }
                
            } catch (error: any) {
                if (error.name !== 'RenderingCancelledException') {
                    console.error(`Failed to render page ${pageNumber}`, error);
                }
            } finally {
                 if (pageProxy && !isCancelled) {
                    pageProxy.cleanup();
                }
            }
        };
        
        renderPage();

        return () => {
            isCancelled = true;
            if (renderTaskRef.current) {
                renderTaskRef.current.cancel();
            }
            if (textRenderTaskRef.current) {
                textRenderTaskRef.current.cancel();
            }
            isTextRendering.current = false;
        };
    }, [pdfDoc, pageNumber, scale, rotation, inView, cachedTextContent, onTextContentLoad, pageIndex]);

    const isRotated = pageInfo.rotation % 180 !== 0;
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    const cssWidth = viewport ? viewport.width : (isRotated ? pageInfo.height : pageInfo.width) / (2 * dpr) * scale;
    const cssHeight = viewport ? viewport.height : (isRotated ? pageInfo.width : pageInfo.height) / (2 * dpr) * scale;

    return (
         <div
            ref={inViewRef}
            className="page"
            style={{ 
                width: cssWidth, 
                height: cssHeight,
                ['--vw' as any]: `${cssWidth}px`,
                ['--vh' as any]: `${cssHeight}px`,
            }}
        >
            {!viewport ? (
                <div className="w-full h-full flex items-center justify-center bg-gray-200">
                    <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
                </div>
            ) : (
                <>
                    <canvas ref={canvasRef} className="canvasLayer" style={{ width: cssWidth, height: cssHeight}} />
                    <div 
                        ref={textLayerRef}
                        className="textLayer"
                        style={{pointerEvents: isTextSelectable ? 'auto' : 'none', width: cssWidth, height: cssHeight}}
                    />
                    <div
                        className="absolute top-0 left-0 w-full h-full pointer-events-none z-30"
                        style={{ pointerEvents: isTextSelectable ? 'none' : 'auto' }}
                    >
                        {children}
                    </div>
                </>
            )}
        </div>
    );
}
