
"use client";

import * as React from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import * as pdfjs from "pdfjs-dist";
import { Toolbar } from "./components/Toolbar";
import { ThumbnailSidebar } from "./components/ThumbnailSidebar";
import { PdfPage } from "./components/PdfPage";
import { extractPageInfos } from "./lib/pdf-loader";
import { rotatePage as rotatePageLogic } from "./lib/page-rotator";
import type { PageInfo } from "./types";
import { useToast } from "@/hooks/use-toast";
import { Loader2, UploadCloud } from "lucide-react";
import { Toaster } from "@/components/ui/toaster";

if (typeof window !== "undefined") {
  pdfjs.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjs.version}/pdf.worker.min.js`;
}

export default function EditPdfPage() {
  const [pdfDoc, setPdfDoc] = React.useState<PDFDocumentProxy | null>(null);
  const [pageInfos, setPageInfos] = React.useState<PageInfo[]>([]);
  const [activePageIndex, setActivePageIndex] = React.useState<number>(0);
  const [isLoading, setIsLoading] = React.useState(false);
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

  const handleRotate = (degrees: 90 | -90) => {
    if (!pdfDoc) return;
    const newPageInfos = rotatePageLogic(pageInfos, activePageIndex, degrees);
    setPageInfos(newPageInfos);
  };

  const handleThumbnailClick = (index: number) => {
    setActivePageIndex(index);
    const pageElement = document.getElementById(`page-${index + 1}`);
    if (pageElement && mainContainerRef.current) {
      mainContainerRef.current.scrollTo({
        top: pageElement.offsetTop - 20, // Add some offset
        behavior: 'smooth'
      });
    }
  };

  const handlePageInfoChange = (index: number, pageInfo: PageInfo) => {
    setPageInfos(prev => {
        const newPageInfos = [...prev];
        newPageInfos[index] = pageInfo;
        return newPageInfos;
    })
  }

  return (
    <div className="flex flex-col h-screen w-full bg-secondary text-foreground overflow-hidden">
       <Toaster />
      <Toolbar
        onFileSelect={handleFileSelect}
        onRotate={handleRotate}
        isPdfLoaded={!!pdfDoc}
      />
      <main className="flex-1 flex overflow-hidden">
        {pdfDoc ? (
          <>
            <ThumbnailSidebar
              pdfDoc={pdfDoc}
              pageInfos={pageInfos}
              activePageIndex={activePageIndex}
              onThumbnailClick={handleThumbnailClick}
              onPageInfoChange={handlePageInfoChange}
            />
            <div ref={mainContainerRef} className="flex-1 overflow-auto p-4 md:p-8 space-y-8">
              {pageInfos.map((pageInfo, index) => (
                <PdfPage
                  key={pageInfo.pageNumber}
                  pdfDoc={pdfDoc}
                  pageInfo={pageInfo}
                  onVisible={() => setActivePageIndex(index)}
                />
              ))}
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            {isLoading ? (
              <>
                <Loader2 className="h-12 w-12 animate-spin text-primary mb-4" />
                <h2 className="text-2xl font-bold tracking-tight">Loading PDF...</h2>
                <p className="text-muted-foreground">Please wait while we process your document.</p>
              </>
            ) : (
              <>
                <UploadCloud className="h-16 w-16 text-muted-foreground mb-4" />
                <h2 className="text-2xl font-bold tracking-tight">Upload your PDF</h2>
                <p className="text-muted-foreground max-w-sm mx-auto mt-2">
                  Click the 'Upload PDF' button in the toolbar to get started. Open, view, and rotate your documents with ease.
                </p>
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
