
'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Maximize,
} from 'lucide-react';

interface PaginationControlsProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  scale: number;
  onScaleChange: (scale: number) => void;
}

export function PaginationControls({
  currentPage,
  totalPages,
  onPageChange,
  scale,
  onScaleChange
}: PaginationControlsProps) {
  const handlePageInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    if (value === '') {
        return;
    }
    const page = parseInt(value, 10);
    if (!isNaN(page) && page >= 1 && page <= totalPages) {
      onPageChange(page);
    }
  };
  
  const handleZoomIn = () => onScaleChange(Math.min(scale + 0.1, 3)); // Max zoom 300%
  const handleZoomOut = () => onScaleChange(Math.max(scale - 0.1, 0.2)); // Min zoom 20%

  return (
    <div className="absolute bottom-4 left-1/2 -translate-x-1/2">
      <div className="flex items-center justify-center gap-2 rounded-full bg-[#3D3D3D] text-white p-1.5 shadow-2xl">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-white hover:bg-white/20 hover:text-white rounded-full"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
        >
          <ChevronLeft className="h-5 w-5" />
        </Button>

        <div className="flex items-center gap-1">
          <Input
            type="text"
            className="w-10 h-7 p-0 text-center bg-transparent border-none text-sm focus-visible:ring-0 focus-visible:ring-offset-0"
            value={currentPage}
            onChange={handlePageInputChange}
          />
          <span className="text-sm text-slate-400">/ {totalPages}</span>
        </div>

        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 text-white hover:bg-white/20 hover:text-white rounded-full"
          onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
          disabled={currentPage >= totalPages}
        >
          <ChevronRight className="h-5 w-5" />
        </Button>
        <div className="w-px h-5 bg-white/20 mx-1"></div>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-white hover:bg-white/20 hover:text-white rounded-full" onClick={handleZoomOut}>
          <Minus className="h-5 w-5" />
        </Button>
        <div className="text-sm w-12 text-center tabular-nums">
            {Math.round(scale * 100)}%
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-white hover:bg-white/20 hover:text-white rounded-full" onClick={handleZoomIn}>
          <Plus className="h-5 w-5" />
        </Button>
         <Button variant="ghost" size="icon" className="h-8 w-8 text-white hover:bg-white/20 hover:text-white rounded-full">
          <Maximize className="h-5 w-5" />
        </Button>
      </div>
    </div>
  );
}
