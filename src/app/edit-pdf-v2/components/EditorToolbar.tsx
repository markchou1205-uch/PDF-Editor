
'use client';

import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Crown,
  Hand,
  MousePointer,
  Type,
  Pencil,
  Square,
  Image as ImageIcon,
  ChevronDown,
  RotateCw,
} from 'lucide-react';

interface EditorToolbarProps {
    onRotate: () => void;
    canRotate: boolean;
}

export function EditorToolbar({ onRotate, canRotate }: EditorToolbarProps) {
  return (
    <div className="bg-white border-b p-2 flex items-center justify-center gap-4 z-10">
      <Tabs defaultValue="annotate" className="w-auto">
        <TabsList className="bg-slate-100">
          <TabsTrigger value="annotate" className="text-slate-600">註解</TabsTrigger>
          <TabsTrigger value="edit" className="text-slate-600 flex items-center gap-1.5">
            編輯文字
            <Crown className="w-4 h-4 text-yellow-500" />
          </TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600">
            <Hand className="h-5 w-5" />
        </Button>
        <Button variant="ghost" size="icon" className="h-9 w-9 text-white bg-blue-600 hover:bg-blue-700">
            <MousePointer className="h-5 w-5" />
        </Button>
         <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600">
            <Type className="h-5 w-5" />
        </Button>
        <div className="flex items-center">
             <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600 rounded-r-none">
                <Pencil className="h-5 w-5" />
            </Button>
             <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600 rounded-l-none -ml-px px-1.5">
                <ChevronDown className="h-5 w-5" />
            </Button>
        </div>
        <div className="flex items-center">
             <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600 rounded-r-none">
                <Square className="h-5 w-5" />
            </Button>
             <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600 rounded-l-none -ml-px px-1.5">
                <ChevronDown className="h-5 w-5" />
            </Button>
        </div>
         <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600">
            <ImageIcon className="h-5 w-5" />
        </Button>
         <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600" onClick={onRotate} disabled={!canRotate}>
            <RotateCw className="h-5 w-5" />
        </Button>
      </div>
    </div>
  );
}
