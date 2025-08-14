
"use client";

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { Underline, Strikethrough, Highlighter, Pen, Circle, Eraser } from 'lucide-react';
import type { Annotation } from '../types';

interface FloatingAnnotationToolbarProps {
    containerRef: React.RefObject<HTMLElement>;
    selectionRect: DOMRect | null;
    onAction: (type: Annotation['type']) => void;
}

const getIcon = (type: Annotation['type']) => {
    switch (type) {
        case 'highlight': return <Highlighter className="h-4 w-4" />;
        case 'redact': return <Pen className="h-4 w-4" />;
        case 'underline': return <Underline className="h-4 w-4" />;
        case 'strikethrough': return <Strikethrough className="h-4 w-4" />;
        case 'encircle': return <Circle className="h-4 w-4" />;
        case 'erase': return <Eraser className="h-4 w-4" />;
    }
}

const ACTIONS: Annotation['type'][] = ['highlight', 'redact', 'underline', 'strikethrough', 'encircle', 'erase'];

export function FloatingAnnotationToolbar({ containerRef, selectionRect, onAction }: FloatingAnnotationToolbarProps) {
    const [style, setStyle] = React.useState<React.CSSProperties>({});
    
    React.useLayoutEffect(() => {
        if (!selectionRect || !containerRef.current) {
            setStyle({ display: 'none' });
            return;
        };
        
        const containerBoundingRect = containerRef.current.getBoundingClientRect();
        
        const top = (selectionRect.top - containerBoundingRect.top) - 40; // 40px offset above selection
        const left = (selectionRect.left - containerBoundingRect.left) + selectionRect.width / 2;

        const newStyle: React.CSSProperties = {
            position: 'absolute',
            top: `${top}px`,
            left: `${left}px`,
            transform: 'translateX(-50%)',
            zIndex: 50,
            display: 'block',
        };
        
        setStyle(newStyle);
        
    }, [selectionRect, containerRef]);
    
    if (!selectionRect) {
        return null;
    }

    return (
        <div 
            data-role="selection-toolbar" 
            style={style} 
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
            onMouseUp={(e) => e.stopPropagation()}
        >
            <div className="flex items-center justify-center gap-1 rounded-md bg-white text-slate-700 p-1 shadow-lg border">
                {ACTIONS.map(type => (
                    <Button
                        key={type}
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => onAction(type)}
                        title={type.charAt(0).toUpperCase() + type.slice(1)}
                    >
                        {getIcon(type)}
                    </Button>
                ))}
            </div>
        </div>
    );
}
