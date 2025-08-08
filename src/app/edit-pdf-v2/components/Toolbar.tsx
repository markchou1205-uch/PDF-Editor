"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Upload, RotateCcw, RotateCw, FileText } from "lucide-react";
import Link from "next/link";

interface ToolbarProps {
  onFileSelect: (file: File | null) => void;
  onRotate: (degrees: 90 | -90) => void;
  isPdfLoaded: boolean;
}

export function Toolbar({ onFileSelect, onRotate, isPdfLoaded }: ToolbarProps) {
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    onFileSelect(file);
    // Reset the input value to allow re-uploading the same file
    if(event.target) {
        event.target.value = "";
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <header className="flex h-16 items-center gap-4 border-b bg-background px-4 md:px-6 shrink-0 z-10 shadow-sm">
      <Link href="/" className="flex items-center gap-2 font-semibold">
        <FileText className="h-6 w-6 text-primary" />
        <span className="hidden sm:inline-block">PDFEdit.ai</span>
      </Link>
      <div className="flex w-full items-center gap-2 md:ml-auto md:w-auto">
        <input
          type="file"
          ref={fileInputRef}
          onChange={handleFileChange}
          className="hidden"
          accept="application/pdf"
        />
        <Button onClick={handleUploadClick} variant="outline" size="sm">
          <Upload className="mr-2" />
          Upload PDF
        </Button>
        <div className="flex items-center gap-1 ml-auto">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onRotate(-90)}
            disabled={!isPdfLoaded}
            aria-label="Rotate Counter-Clockwise"
          >
            <RotateCcw />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => onRotate(90)}
            disabled={!isPdfLoaded}
            aria-label="Rotate Clockwise"
          >
            <RotateCw />
          </Button>
        </div>
      </div>
    </header>
  );
}
