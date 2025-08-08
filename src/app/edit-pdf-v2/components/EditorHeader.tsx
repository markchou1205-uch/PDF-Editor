
"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { Crown, User, Download, ChevronDown, ArrowRight, RefreshCcw, ZoomIn, ZoomOut, Upload, File as FileIcon } from "lucide-react";
import Link from "next/link";

interface EditorHeaderProps {
    onFileSelect: (file: File | null) => void;
    fileName: string | null;
    isPdfLoaded: boolean;
}

export function EditorHeader({ onFileSelect, fileName, isPdfLoaded }: EditorHeaderProps) {
    const fileInputRef = React.useRef<HTMLInputElement>(null);

    const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0] ?? null;
        onFileSelect(file);
        if(event.target) {
            event.target.value = "";
        }
    };

    const handleUploadClick = () => {
        fileInputRef.current?.click();
    };

  return (
    <header className="flex h-16 items-center justify-between border-b bg-white px-4 md:px-6 shrink-0 z-10">
      <div className="flex items-center gap-4">
        {isPdfLoaded && fileName && (
            <div className="flex items-center gap-2 text-sm text-slate-700">
                <FileIcon className="h-5 w-5 text-slate-500" />
                <span className="font-medium truncate max-w-xs">{fileName}</span>
            </div>
        )}
        <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
            accept="application/pdf"
        />
        <Button onClick={handleUploadClick} variant="outline" size="sm">
          <Upload className="mr-2 h-4 w-4" />
          Upload
        </Button>
      </div>
      <div className="flex items-center gap-2">
         <Button variant="ghost" size="sm" className="text-yellow-500 hover:text-yellow-600 hover:bg-yellow-50">
            <Crown className="mr-2 h-4 w-4" />
            免費試用
        </Button>
        <Button variant="ghost" size="icon" className="h-9 w-9">
            <User className="h-5 w-5" />
        </Button>
        <div className="h-6 w-px bg-slate-200" />
        <div className="flex items-center gap-1">
            <Button className="bg-blue-600 hover:bg-blue-700 rounded-r-none">
                <Download className="mr-2 h-4 w-4"/>
                下載
            </Button>
            <Button className="bg-blue-600 hover:bg-blue-700 px-2 rounded-l-none">
                <ChevronDown className="h-4 w-4"/>
            </Button>
        </div>
        <Button variant="outline" className="border-blue-600 text-blue-600 hover:bg-blue-50 hover:text-blue-700">
            完成
            <ArrowRight className="ml-2 h-4 w-4"/>
        </Button>
        <div className="h-6 w-px bg-slate-200" />
        <div className="flex items-center gap-1">
             <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500">
                <RefreshCcw className="h-5 w-5" />
            </Button>
             <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500">
                <ZoomOut className="h-5 w-5" />
            </Button>
             <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500">
                <ZoomIn className="h-5 w-5" />
            </Button>
        </div>
      </div>
    </header>
  );
}
