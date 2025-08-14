
"use client";

import * as React from "react";
import type { Annotation } from "../types";
import { cn } from "@/lib/utils";
import { X } from "lucide-react";

interface AnnotationObjectProps {
    annotation: Annotation;
    scale: number;
    onDelete: (id: string) => void;
}

const getAnnotationStyle = (annotation: Annotation): React.CSSProperties => {
    switch (annotation.type) {
        case 'highlight':
            return { backgroundColor: 'rgba(255, 255, 0, 0.4)' };
        case 'redact':
            return { backgroundColor: 'black' };
        case 'underline':
            return { borderBottom: '2px solid black' };
        case 'strikethrough':
            return { 
                backgroundColor: 'black',
                height: '2px',
                transform: `translateY(${annotation.rect.height / 2}px)`,
             };
        case 'encircle':
            return { 
                border: '2px solid red', 
                borderRadius: '50%',
                // Make the circle slightly larger than the bounding box
                top: `${(annotation.rect.y - annotation.rect.height * 0.1) * annotation.scale}px`,
                left: `${(annotation.rect.x - annotation.rect.width * 0.1) * annotation.scale}px`,
                width: `${annotation.rect.width * 1.2 * annotation.scale}px`,
                height: `${annotation.rect.height * 1.2 * annotation.scale}px`,
            };
        default:
            return {};
    }
}

export function AnnotationObject({ annotation, scale, onDelete }: AnnotationObjectProps) {
    const { id, rect } = annotation;
    const [isHovered, setIsHovered] = React.useState(false);
    
    // Base style for position and size
    const baseStyle: React.CSSProperties = {
        position: 'absolute',
        left: `${rect.x * scale}px`,
        top: `${rect.y * scale}px`,
        width: `${rect.width * scale}px`,
        height: `${rect.height * scale}px`,
    };

    // Annotation-specific style overrides
    const annotationStyle = getAnnotationStyle({...annotation, scale});

    const finalStyle = { ...baseStyle, ...annotationStyle };
    
    // For strikethrough, we need to adjust the top position.
    if(annotation.type === 'strikethrough'){
        finalStyle.top = `${(rect.y + rect.height / 2 - 1) * scale}px`;
        finalStyle.height = `${2}px`;
    }

     if(annotation.type === 'encircle'){
        finalStyle.top = `${(rect.y - rect.height * 0.1) * scale}px`;
        finalStyle.left = `${(rect.x - rect.width * 0.1) * scale}px`;
        finalStyle.width = `${rect.width * 1.2 * scale}px`;
        finalStyle.height = `${rect.height * 1.2 * scale}px`;
    }


    return (
        <div
            data-annotation-object="true"
            style={finalStyle}
            className="group"
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
        >
             {isHovered && (
                <button
                    onClick={() => onDelete(id)}
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center border border-white z-10 cursor-pointer"
                >
                    <X className="w-3 h-3"/>
                </button>
            )}
        </div>
    );
}
    
