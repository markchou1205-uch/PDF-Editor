
"use client";

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { Palette, Minus, Plus } from 'lucide-react';
import type { Shape } from '../types';

interface FloatingShapeToolbarProps {
  shape: Shape | null;
  onStyleChange: (newStyles: Partial<Shape>) => void;
}

const COLORS = ['#000000', '#EF4444', '#F97316', '#EAB308', '#22C55E', '#3B82F6', '#8B5CF6', '#FFFFFF', 'transparent'];

export function FloatingShapeToolbar({ shape, onStyleChange }: FloatingShapeToolbarProps) {
  if (!shape) return null;

  return (
    <div data-floating-shape-toolbar="true" className="absolute top-20 left-1/2 -translate-x-1/2 z-50">
      <div className="flex items-center justify-center gap-1 rounded-md bg-white text-slate-700 p-1 shadow-lg border">
        
        <div className="flex items-center gap-1">
            <span className="text-xs px-2">Stroke:</span>
             <ColorPicker value={shape.stroke} onChange={(color) => onStyleChange({ stroke: color })}>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                    <Palette className="h-4 w-4" style={{color: shape.stroke}}/>
                </Button>
            </ColorPicker>
        </div>

        <div className="flex items-center gap-1">
            <span className="text-xs px-2">Fill:</span>
             <ColorPicker value={shape.fill} onChange={(color) => onStyleChange({ fill: color })}>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                    <div className="w-4 h-4 rounded-full border border-slate-300" style={{backgroundColor: shape.fill}}/>
                </Button>
            </ColorPicker>
        </div>

        <div className="w-px h-5 bg-slate-200 mx-1"></div>

        <div className="flex items-center gap-1">
             <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onStyleChange({strokeWidth: Math.max(1, (shape.strokeWidth || 1) - 1)})}>
                <Minus className="h-4 w-4" />
            </Button>
            <span className="text-xs w-6 text-center">{shape.strokeWidth}</span>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => onStyleChange({strokeWidth: ((shape.strokeWidth || 1) + 1)})}>
                <Plus className="h-4 w-4" />
            </Button>
        </div>
      </div>
    </div>
  );
}

function ColorPicker({ children, value, onChange, colors = COLORS }: {children: React.ReactNode, value: string, onChange: (color: string) => void, colors?: string[]}) {
    const [customColor, setCustomColor] = React.useState(value);

    React.useEffect(() => {
        setCustomColor(value);
    }, [value]);

    return (
        <Popover>
            <PopoverTrigger asChild>
                {children}
            </PopoverTrigger>
            <PopoverContent className="w-auto p-2">
                <div className="grid grid-cols-5 gap-1">
                    {colors.map(color => (
                        <button
                            key={color}
                            className={cn("w-6 h-6 rounded-sm border", value === color && "ring-2 ring-blue-500 ring-offset-2", color === 'transparent' && 'bg-white bg-stripes')}
                            style={{backgroundColor: color}}
                            onClick={() => onChange(color)}
                        />
                    ))}
                </div>
                <div className="flex items-center gap-2 mt-2">
                    <div className="w-6 h-6 rounded-sm border" style={{backgroundColor: customColor}} />
                    <Input value={customColor} onChange={(e) => setCustomColor(e.target.value)} className="h-8 text-xs" />
                    <Button size="sm" className="h-8" onClick={() => onChange(customColor)}>Set</Button>
                </div>
            </PopoverContent>
        </Popover>
    )
}

    
