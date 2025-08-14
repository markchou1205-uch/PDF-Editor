
"use client";

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Lock, Unlock } from 'lucide-react';
import type { ImageObject } from '../types';

interface FloatingImageToolbarProps {
  image: ImageObject | null;
  onUpdate: (newProps: Partial<ImageObject>) => void;
}

export function FloatingImageToolbar({ image, onUpdate }: FloatingImageToolbarProps) {
  if (!image) return null;

  const [isLocked, setIsLocked] = React.useState(true);
  const [width, setWidth] = React.useState(Math.round(image.width));
  const [height, setHeight] = React.useState(Math.round(image.height));

  React.useEffect(() => {
    setWidth(Math.round(image.width));
    setHeight(Math.round(image.height));
  }, [image.width, image.height]);
  
  const aspectRatio = image.originalWidth / image.originalHeight;

  const handleWidthChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newWidth = parseInt(e.target.value, 10);
    if (!isNaN(newWidth)) {
        setWidth(newWidth);
        if (isLocked) {
            const newHeight = Math.round(newWidth / aspectRatio);
            setHeight(newHeight);
            onUpdate({ width: newWidth, height: newHeight });
        } else {
            onUpdate({ width: newWidth });
        }
    }
  }

  const handleHeightChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newHeight = parseInt(e.target.value, 10);
     if (!isNaN(newHeight)) {
        setHeight(newHeight);
        if (isLocked) {
            const newWidth = Math.round(newHeight * aspectRatio);
            setWidth(newWidth);
            onUpdate({ width: newWidth, height: newHeight });
        } else {
            onUpdate({ height: newHeight });
        }
    }
  }
  
  const handleBlur = () => {
    onUpdate({ width, height });
  }

  return (
    <div data-floating-image-toolbar="true" className="absolute top-20 left-1/2 -translate-x-1/2 z-50">
      <div className="flex items-center justify-center gap-2 rounded-md bg-white text-slate-700 p-1 shadow-lg border">
        
        <Input 
            type="number" 
            className="w-20 h-8 text-center" 
            value={width} 
            onChange={handleWidthChange}
            onBlur={handleBlur}
            aria-label="Width"
        />
        <span className="text-xs">x</span>
        <Input 
            type="number" 
            className="w-20 h-8 text-center" 
            value={height}
            onChange={handleHeightChange}
            onBlur={handleBlur}
            aria-label="Height"
        />
        
        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setIsLocked(!isLocked)}>
            {isLocked ? <Lock className="h-4 w-4" /> : <Unlock className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}
