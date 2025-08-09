
'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Crown,
  Hand,
  MousePointer,
  Type,
  Pencil,
  Image as ImageIcon,
  ChevronDown,
  RotateCw,
  LayoutGrid,
  Sidebar,
  Minus,
  ArrowRight,
  Triangle,
  Circle,
  Square as SquareIcon,
} from 'lucide-react';
import type { EditorMode } from '../page';
import { cn } from '@/lib/utils';
import type { Shape } from '../types';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

interface EditorToolbarProps {
    onRotate: () => void;
    canRotate: boolean;
    viewMode: 'editor' | 'thumbnail';
    onViewModeChange: (mode: 'editor' | 'thumbnail') => void;
    editorMode: EditorMode;
    onEditorModeChange: (mode: EditorMode, shapeType?: Shape['type']) => void;
    onImageSelect: (event: React.ChangeEvent<HTMLInputElement>) => void;
}

export function EditorToolbar({
  onRotate,
  canRotate,
  viewMode,
  onViewModeChange,
  editorMode,
  onEditorModeChange,
  onImageSelect,
}: EditorToolbarProps) {
    
    const setMode = (mode: EditorMode, shapeType?: Shape['type']) => () => onEditorModeChange(mode, shapeType);
    const imageInputRef = React.useRef<HTMLInputElement>(null);

    const handleImageClick = () => {
        onEditorModeChange('image');
        imageInputRef.current?.click();
    };


  return (
    <div className="bg-white border-b p-2 flex items-center justify-between gap-4 z-10 px-4">
        <div className="flex items-center gap-4">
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
                <Button variant="ghost" size="icon" className={cn("h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600", editorMode === 'pan' && 'bg-blue-600 text-white hover:bg-blue-700')} onClick={setMode('pan')}>
                    <Hand className="h-5 w-5" />
                </Button>
                <Button variant="ghost" size="icon" className={cn("h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600", editorMode === 'select' && 'bg-blue-600 text-white hover:bg-blue-700')} onClick={setMode('select')}>
                    <MousePointer className="h-5 w-5" />
                </Button>
                <Button variant="ghost" size="icon" className={cn("h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600", editorMode === 'text' && 'bg-blue-600 text-white hover:bg-blue-700')} onClick={setMode('text')}>
                    <Type className="h-5 w-5" />
                </Button>
                <div className="flex items-center">
                    <Button variant="ghost" size="icon" className={cn("h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600", editorMode === 'shape' && 'bg-blue-600 text-white hover:bg-blue-700')} onClick={setMode('shape', 'freehand')}>
                        <Pencil className="h-5 w-5" />
                    </Button>
                </div>
                <div className="flex items-center">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600 rounded-r-none">
                            <SquareIcon className="h-5 w-5" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent>
                          <DropdownMenuItem onClick={setMode('shape', 'line')}>
                              <Minus className="mr-2 h-4 w-4" />
                              <span>Line</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={setMode('shape', 'arrow')}>
                              <ArrowRight className="mr-2 h-4 w-4" />
                              <span>Arrow</span>
                          </DropdownMenuItem>
                           <DropdownMenuItem onClick={setMode('shape', 'rectangle')}>
                              <SquareIcon className="mr-2 h-4 w-4" />
                              <span>Rectangle</span>
                          </DropdownMenuItem>
                           <DropdownMenuItem onClick={setMode('shape', 'triangle')}>
                              <Triangle className="mr-2 h-4 w-4" />
                              <span>Triangle</span>
                          </DropdownMenuItem>
                           <DropdownMenuItem onClick={setMode('shape', 'circle')}>
                              <Circle className="mr-2 h-4 w-4" />
                              <span>Circle</span>
                          </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                    <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600 rounded-l-none -ml-px px-1.5">
                        <ChevronDown className="h-5 w-5" />
                    </Button>
                </div>
                 <input
                    type="file"
                    ref={imageInputRef}
                    className="hidden"
                    accept="image/*"
                    onChange={onImageSelect}
                 />
                <Button variant="ghost" size="icon" className={cn("h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600", editorMode === 'image' && 'bg-blue-600 text-white hover:bg-blue-700')} onClick={handleImageClick}>
                    <ImageIcon className="h-5 w-5" />
                </Button>
                <Button variant="ghost" size="icon" className="h-9 w-9 text-slate-500 hover:bg-blue-100 hover:text-blue-600" onClick={onRotate} disabled={!canRotate}>
                    <RotateCw className="h-5 w-5" />
                </Button>
            </div>
        </div>

        <div className="flex items-center gap-2">
            <Button
                variant={viewMode === 'thumbnail' ? 'secondary' : 'ghost'}
                size="icon"
                onClick={() => onViewModeChange('thumbnail')}
                className="h-9 w-9"
            >
                <LayoutGrid className="h-5 w-5" />
            </Button>
             <Button
                variant={viewMode === 'editor' ? 'secondary' : 'ghost'}
                size="icon"
                onClick={() => onViewModeChange('editor')}
                className="h-9 w-9"
            >
                <Sidebar className="h-5 w-5" />
            </Button>
        </div>
    </div>
  );
}
