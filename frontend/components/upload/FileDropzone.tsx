"use client";

import { useState, type DragEvent } from "react";
import { FiFilm, FiUploadCloud, FiX } from "react-icons/fi";
import { formatFileSize } from "@/lib/utils/format";

interface FileDropzoneProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
}

export function FileDropzone({ file, onFileChange }: FileDropzoneProps) {
  const [isDragging, setIsDragging] = useState(false);

  function handleDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setIsDragging(false);

    const dropped = event.dataTransfer.files[0];
    if (dropped?.type.startsWith("video/")) onFileChange(dropped);
  }

  if (file) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-border p-4">
        <FiFilm aria-hidden className="shrink-0 text-2xl text-accent" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{file.name}</p>
          <p className="text-xs text-muted">{formatFileSize(file.size)}</p>
        </div>
        <button
          type="button"
          onClick={() => onFileChange(null)}
          aria-label="Remove file"
          className="rounded-lg p-2 text-muted hover:bg-muted-surface hover:text-foreground"
        >
          <FiX aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <label
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={handleDrop}
      className={`flex cursor-pointer flex-col items-center rounded-xl border-2 border-dashed px-4 py-10 text-center sm:px-6 sm:py-12 transition-colors has-focus-visible:border-accent ${
        isDragging
          ? "border-accent bg-accent/5"
          : "border-border hover:border-accent"
      }`}
    >
      <FiUploadCloud aria-hidden className="mb-3 text-4xl text-muted" />
      <span className="text-sm font-medium">
        Drag and drop a video, or click to browse
      </span>
      <span className="mt-1 text-xs text-muted">MP4, MOV, MKV or WebM</span>
      <input
        type="file"
        accept="video/*,.mkv"
        className="sr-only"
        onChange={(event) => onFileChange(event.target.files?.[0] ?? null)}
      />
    </label>
  );
}
