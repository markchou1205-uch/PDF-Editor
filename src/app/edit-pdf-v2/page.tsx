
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
import type { PageInfo, TextBox, Shape } from "./types";
import { Loader2, UploadCloud } from "lucide-react";
import { PaginationControls } from "./components/PaginationControls";
import { EditorToolbar } from "./components/EditorToolbar";
import { ThumbnailGrid } from "./components/ThumbnailGrid";
import { DraggableTextBox } from "./components/DraggableTextBox";
import { FloatingToolbar } from "./components/FloatingToolbar";
import { FloatingShapeToolbar } from "./components/FloatingShapeToolbar";
import { DraggableShape } from "./components/DraggableShape";
import { cn } from "@/lib/utils";

if (typeof window !== "undefined") {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;
}

export type EditorMode = "select" | "pan" | "text" | "shape";

export default function EditPdfPage() {
  const [pdfDoc, setPdfDoc] = React.useState<PDFDocumentProxy | null>(null);
  const [pageInfos, setPageInfos] = React.useState<PageInfo[]>([]);
  const [activePageIndex, setActivePageIndex] = React.useState<number>(0);
  const [scale, setScale] = React.useState(1);
  const [isLoading, setIsLoading] = React.useState(false);
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [viewMode, setViewMode] = React.useState<'editor' | 'thumbnail'>('editor');
  const [selectedPages, setSelectedPages] = React.useState<Set<number>>(new Set());
  const [editorMode, setEditorMode] = React.useState<EditorMode>("select");
  const [textBoxes, setTextBoxes] = React.useState<TextBox[]>([]);
  const [activeTextBoxId, setActiveTextBoxId] = React.useState<string | null>(null);
  const [shapes, setShapes] = React.useState<Shape[]>([]);
  const [activeShapeId, setActiveShapeId] = React.useState<string | null>(null);
  const [drawingShape, setDrawingShape] = React.useState<Shape | null>(null);
  const editorRef = React.useRef<HTMLDivElement>(null);
  const isDrawingRef = React.useRef(false);

  const { toast } = useToast();
  const mainContainerRef = React.useRef<HTMLDivElement>(null);

  const handleFileSelect = async (file: File | null) => {
    if (!file) return;
    if (file.type !== "application/pdf") {
      toast({
        variant: "destructive",
        title: "Invalid File Type",
        description: "Please select a PDF file.",
      });
      return;
    }
    
    setIsLoading(true);
    setActivePageIndex(0);
    setPageInfos([]);
    setTextBoxes([]);
    setActiveTextBoxId(null);
    setShapes([]);
    setActiveShapeId(null);
    setDrawingShape(null);
    setScale(1);
    setFileName(file.name);
    setSelectedPages(new Set());
    if (pdfDoc) {
      await pdfDoc.destroy();
      setPdfDoc(null);
    }

    try {
      const arrayBuffer = await file.arrayBuffer();
      const doc = await pdfjs.getDocument({ data: arrayBuffer, useSystemFonts: true }).promise;
      const infos = await extractPageInfos(doc);

      setPdfDoc(doc);
      setPageInfos(infos);
    } catch (error) {
      console.error("Failed to load PDF:", error);
      toast({
        variant: "destructive",
        title: "Error Loading PDF",
        description: "Could not read the selected PDF file. It might be corrupted or protected.",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleRotateActivePage = () => {
    if (!pdfDoc) return;
    setPageInfos(pages => rotatePageLogic(pages, activePageIndex, 90));
  };
  
  const handleRotatePage = (index: number) => {
      if(!pdfDoc) return;
      setPageInfos(pages => rotatePageLogic(pages, index, 90));
  }

  const handleTogglePageSelection = (pageIndex: number) => {
    setSelectedPages(prevSelected => {
      const newSelected = new Set(prevSelected);
      if (newSelected.has(pageIndex)) {
        newSelected.delete(pageIndex);
      } else {
        newSelected.add(pageIndex);
      }
      return newSelected;
    });
  };

  const handleThumbnailClick = (index: number) => {
    if (viewMode === 'thumbnail') {
        setViewMode('editor');
        setTimeout(() => {
            scrollToPage(index);
        }, 0)
    } else {
        setActivePageIndex(index);
        scrollToPage(index);
    }
  };
  
  const scrollToPage = (index: number) => {
     const pageElement = document.getElementById(`page-${index + 1}`);
    if (pageElement && mainContainerRef.current) {
        const containerTop = mainContainerRef.current.offsetTop;
        const offset = 20;
        
        mainContainerRef.current.scrollTo({
            top: pageElement.offsetTop - containerTop - offset,
            behavior: 'smooth'
        });
    }
  }

  const handlePageInfoChange = (index: number, pageInfo: PageInfo) => {
    setPageInfos(prev => {
        const newPageInfos = [...prev];
        newPageInfos[index] = pageInfo;
        return newPageInfos;
    })
  }
  
  const handleAddTextBox = (pageIndex: number, x: number, y: number) => {
    if(editorMode !== 'text') return;
    const newTextBox: TextBox = {
        id: `text-${Date.now()}`,
        pageIndex,
        x,
        y,
        width: 150,
        height: 40,
        content: "Type here...",
        styles: {
            fontSize: 16,
            fontFamily: "Arial",
            color: "#000000",
            bold: false,
            italic: false,
            underline: false,
            strikethrough: false,
            highlight: "transparent"
        }
    }
    setTextBoxes(prev => [...prev, newTextBox]);
    setActiveTextBoxId(newTextBox.id);
    setEditorMode("select");
  }

  const updateTextBox = (id: string, newProps: Partial<TextBox>) => {
      setTextBoxes(prev => prev.map(tb => tb.id === id ? {...tb, ...newProps} : tb));
  }
  
  const deleteTextBox = (id: string) => {
      setTextBoxes(prev => prev.filter(tb => tb.id !== id));
      setActiveTextBoxId(null);
  }

  const activeTextBox = React.useMemo(() => {
    if (!activeTextBoxId) return null;
    const tb = textBoxes.find(tb => tb.id === activeTextBoxId);
    if (tb && !tb.content.includes("</span>")) {
      return tb;
    }
    if (tb) {
      return tb;
    }
    return null;
  }, [textBoxes, activeTextBoxId]);
  
  const activeShape = React.useMemo(() => {
    return shapes.find(s => s.id === activeShapeId) || null;
  }, [shapes, activeShapeId]);

  const updateShape = (id: string, newProps: Partial<Shape>) => {
      setShapes(prev => prev.map(s => s.id === id ? {...s, ...newProps} : s));
  }
  
  const deleteShape = (id: string) => {
      setShapes(prev => prev.filter(s => s.id !== id));
      setActiveShapeId(null);
  }

  const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
    let target = e.target as HTMLElement | null;
    
    while(target) {
        if (target.dataset && (target.dataset.draggableTextbox || target.dataset.draggableShape || target.dataset.floatingToolbar || target.dataset.floatingShapeToolbar)) {
            return;
        }
        target = target.parentElement;
    }
    
    setActiveTextBoxId(null);
    setActiveShapeId(null);
  }
  
  const handleEditorModeChange = (mode: EditorMode, shapeType?: Shape['type']) => {
    setEditorMode(mode);
    setActiveTextBoxId(null);
    setActiveShapeId(null);
    if(mode === 'shape' && shapeType){
      setDrawingShape({
        id: `shape-preview-${Date.now()}`,
        type: shapeType,
        pageIndex: -1,
        points: [],
        x: 0, y: 0, width: 0, height: 0,
        stroke: '#000000',
        fill: 'transparent',
        strokeWidth: 2,
      })
    } else {
      setDrawingShape(null);
    }
  }
  
  const handlePageMouseDown = (pageIndex: number, x: number, y: number) => {
    if (editorMode === 'text') {
      handleAddTextBox(pageIndex, x, y);
    } else if (editorMode === 'shape' && drawingShape) {
      isDrawingRef.current = true;
      setDrawingShape(prev => {
        if (!prev) return null;
        return {
          ...prev,
          pageIndex,
          x,
          y,
          width: 0,
          height: 0,
          points: [{ x, y }]
        };
      });
    }
  };

  const handlePageMouseMove = (pageIndex: number, x: number, y: number) => {
    if (editorMode === 'shape' && isDrawingRef.current && drawingShape) {
      setDrawingShape(currentShape => {
        if (!currentShape || currentShape.points.length === 0) return currentShape;
        
        const newShape = { ...currentShape };

        if (newShape.type === 'freehand') {
          const newPoints = [...newShape.points, { x, y }];
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          newPoints.forEach(p => {
            minX = Math.min(minX, p.x);
            minY = Math.min(minY, p.y);
            maxX = Math.max(maxX, p.x);
            maxY = Math.max(maxY, p.y);
          });
          return {
            ...newShape,
            points: newPoints,
            x: minX,
            y: minY,
            width: maxX - minX,
            height: maxY - minY,
          };
        }

        const startPoint = newShape.points[0];
        const newWidth = Math.abs(x - startPoint.x);
        const newHeight = Math.abs(y - startPoint.y);
        const newX = Math.min(x, startPoint.x);
        const newY = Math.min(y, startPoint.y);

        let updatedPoints = newShape.points;
        if (newShape.type === 'line' || newShape.type === 'arrow') {
          updatedPoints = [startPoint, { x, y }];
        }
        
        return {
          ...newShape,
          x: newX,
          y: newY,
          width: newWidth,
          height: newHeight,
          points: updatedPoints,
        };
      });
    }
  };
  
  const handlePageMouseUp = (pageIndex: number, x: number, y: number) => {
     if(editorMode === 'shape' && isDrawingRef.current && drawingShape && drawingShape.points.length > 0) {
       
       const finalShape = {...drawingShape};

       if(finalShape.type === 'freehand'){
          // Final points already updated in mouse move
       } else {
          const startPoint = finalShape.points[0];
          finalShape.width = Math.abs(x - startPoint.x);
          finalShape.height = Math.abs(y - startPoint.y);
          finalShape.x = Math.min(x, startPoint.x);
          finalShape.y = Math.min(y, startPoint.y);
          if (finalShape.type === 'line' || finalShape.type === 'arrow') {
            finalShape.points = [startPoint, {x, y}]
          }
       }

       if (finalShape.width < 5 && finalShape.height < 5 && finalShape.type !== 'freehand') {
         // Shape too small, ignore
       } else {
        const newShape: Shape = {
            ...finalShape,
            id: `shape-${Date.now()}`,
          }
          setShapes(prev => [...prev, newShape]);
          setActiveShapeId(newShape.id);
       }

       setDrawingShape(null);
       setEditorMode('select');
     }
     isDrawingRef.current = false;
  }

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
           setActivePageIndex(mostVisiblePageIndex);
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
  
  React.useEffect(() => {
    if (!isDrawingRef.current) return;
    
    const findPageFromCoordinates = (clientX: number, clientY: number): { pageIndex: number, x: number, y: number } | null => {
        const pageContainer = (document.elementFromPoint(clientX, clientY) as HTMLElement)?.closest('div[id^="page-container-"]');

        if(pageContainer) {
            const pageId = pageContainer.id.split('-').pop();
            if(!pageId) return null;
            const pageIndex = parseInt(pageId, 10) - 1;

            const pageCanvasContainer = pageContainer.querySelector('div[id^="page-"] > div');
            if (pageCanvasContainer) {
                const rect = pageCanvasContainer.getBoundingClientRect();
                const x = (clientX - rect.left) / scale;
                const y = (clientY - rect.top) / scale;
                return { pageIndex, x, y };
            }
        }
        return null;
    }

    const handleGlobalMouseMove = (e: MouseEvent) => {
        if (isDrawingRef.current) {
            const pageData = findPageFromCoordinates(e.clientX, e.clientY);
             if (pageData) {
                handlePageMouseMove(pageData.pageIndex, pageData.x, pageData.y);
            }
        }
    }
    
    const handleGlobalMouseUp = (e: MouseEvent) => {
        if (isDrawingRef.current) {
            const pageData = findPageFromCoordinates(e.clientX, e.clientY);
            const finalPageIndex = pageData ? pageData.pageIndex : activePageIndex;
            const finalX = pageData ? pageData.x : 0;
            const finalY = pageData ? pageData.y : 0;
            handlePageMouseUp(finalPageIndex, finalX, finalY);
        }
    }

    document.addEventListener('mousemove', handleGlobalMouseMove);
    document.addEventListener('mouseup', handleGlobalMouseUp);

    return () => {
        document.removeEventListener('mousemove', handleGlobalMouseMove);
        document.removeEventListener('mouseup', handleGlobalMouseUp);
    }
  }, [isDrawingRef.current, activePageIndex, scale, handlePageMouseMove, handlePageMouseUp]);

  return (
    <div className="flex h-screen w-full bg-slate-50 text-foreground overflow-hidden font-sans">
       <Toaster />
      <div className="flex flex-1 flex-col overflow-hidden">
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
                    onViewModeChange={setViewMode}
                    editorMode={editorMode}
                    onEditorModeChange={handleEditorModeChange}
                />
                {activeTextBox && (
                    <FloatingToolbar
                        textBox={activeTextBox}
                        onStyleChange={(newStyles) => {
                            if (!activeTextBoxId) return;
                             if(window.getSelection()?.isCollapsed) {
                                // No selection, apply to whole box
                                const newContent = `<span style="font-size: ${newStyles.fontSize || activeTextBox.styles.fontSize}px; font-family: ${newStyles.fontFamily || activeTextBox.styles.fontFamily}; color: ${newStyles.color || activeTextBox.styles.color};">${editorRef.current?.innerText}</span>`;
                                updateTextBox(activeTextBoxId, { styles: {...activeTextBox.styles, ...newStyles}, content: newContent })
                            } else {
                                setTimeout(() => {
                                    if(editorRef.current) {
                                        updateTextBox(activeTextBoxId, { content: editorRef.current.innerHTML });
                                    }
                                }, 0);
                            }
                        }}
                        editorRef={editorRef}
                    />
                )}
                {activeShape && (
                    <FloatingShapeToolbar
                        shape={activeShape}
                        onStyleChange={(newStyles) => updateShape(activeShape.id, newStyles)}
                    />
                )}
                {viewMode === 'editor' ? (
                  <>
                  <div 
                    ref={mainContainerRef} 
                    className="flex-1 overflow-auto bg-secondary p-4 md:p-8"
                    style={{cursor: editorMode === 'text' ? 'text' : editorMode === 'shape' ? 'crosshair' : 'default'}}
                  >
                    <div className="flex flex-col items-center">
                      {pageInfos.map((pageInfo, index) => (
                        <div
                          key={`${pageInfo.pageNumber}-${pageInfo.rotation}`}
                          className="mb-4 relative"
                          id={`page-container-${index + 1}`}
                        >
                          <PdfPage
                            pdfDoc={pdfDoc}
                            pageInfo={pageInfo}
                            scale={scale}
                            onCanvasMouseDown={handlePageMouseDown}
                            onCanvasMouseMove={handlePageMouseMove}
                            onCanvasMouseUp={handlePageMouseUp}
                            isDrawing={isDrawingRef.current}
                          />
                           <div className="absolute top-0 left-0 w-full h-full pointer-events-none">
                                {shapes.filter(s => s.pageIndex === index).map(s => (
                                    <DraggableShape
                                      key={s.id}
                                      shape={s}
                                      scale={scale}
                                      onUpdate={updateShape}
                                      onSelect={() => {
                                        setActiveShapeId(s.id);
                                        setActiveTextBoxId(null);
                                        setEditorMode('select');
                                      }}
                                      onDelete={deleteShape}
                                      isActive={s.id === activeShapeId}
                                    />
                                ))}
                                {textBoxes.filter(tb => tb.pageIndex === index).map(tb => (
                                    <DraggableTextBox
                                        key={tb.id}
                                        textBox={tb}
                                        scale={scale}
                                        onUpdate={updateTextBox}
                                        onSelect={() => {
                                          setActiveTextBoxId(tb.id);
                                          setActiveShapeId(null);
                                          setEditorMode('select');
                                        }}
                                        onDelete={deleteTextBox}
                                        isActive={tb.id === activeTextBoxId}
                                        editorRef={tb.id === activeTextBoxId ? editorRef : undefined}
                                    />
                                ))}
                                {drawingShape && drawingShape.pageIndex === index && (
                                   <div style={{
                                     position: 'absolute',
                                     left: 0,
                                     top: 0,
                                     width: '100%',
                                     height: '100%',
                                     transform: `scale(${scale})`,
                                     transformOrigin: 'top left',
                                     pointerEvents: 'none'
                                   }}>
                                      <DraggableShape shape={drawingShape} scale={1} onUpdate={() => {}} onSelect={() => {}} onDelete={() => {}} isActive={false} />
                                    </div>
                                )}
                           </div>
                        </div>
                      ))}
                    </div>
                  </div>
                   <PaginationControls
                      currentPage={activePageIndex + 1}
                      totalPages={pageInfos.length}
                      onPageChange={(page) => handleThumbnailClick(page - 1)}
                      scale={scale}
                      onScaleChange={setScale}
                   />
                </>
                ) : (
                    <ThumbnailGrid
                        pdfDoc={pdfDoc}
                        pageInfos={pageInfos}
                        onThumbnailClick={handleThumbnailClick}
                        onPageInfoChange={handlePageInfoChange}
                        onRotatePage={handleRotatePage}
                        selectedPages={selectedPages}
                        onTogglePageSelection={handleTogglePageSelection}
                    />
                )}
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

