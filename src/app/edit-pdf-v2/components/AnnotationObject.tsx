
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
            return { textDecoration: 'line-through', textDecorationColor: 'black' };
        case 'encircle':
            return { border: '2px solid red', borderRadius: '50%' };
        default:
            return {};
    }
}

export function AnnotationObject({ annotation, scale, onDelete }: AnnotationObjectProps) {
    const { id, rect } = annotation;
    const [isHovered, setIsHovered] = React.useState(false);
    
    const style: React.CSSProperties = {
        position: 'absolute',
        left: `${rect.x * scale}px`,
        top: `${rect.y * scale}px`,
        width: `${rect.width * scale}px`,
        height: `${rect.height * scale}px`,
        ...getAnnotationStyle(annotation),
    };

    return (
        <div
            data-annotation-object="true"
            style={style}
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
    