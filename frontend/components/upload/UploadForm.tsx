"use client";

import { useState, type FormEvent } from "react";
import { FiUpload } from "react-icons/fi";
import { Button } from "@/components/ui/Button";
import { FileDropzone } from "./FileDropzone";
import { inputClassName, labelClassName } from "./form-styles";
import { UploadProgress } from "./UploadProgress";

export function UploadForm() {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const progress: number | null = null;

  const isUploading = progress !== null;
  const canSubmit = file !== null && title.trim() !== "" && !isUploading;

  function resetForm() {
    setFile(null);
    setTitle("");
    setDescription("");
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      <FileDropzone file={file} onFileChange={setFile} />

      <div>
        <label htmlFor="title" className={labelClassName}>
          Title
        </label>
        <input
          id="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Give your video a title"
          maxLength={100}
          required
          className={inputClassName}
        />
      </div>

      <div>
        <label htmlFor="description" className={labelClassName}>
          Description <span className="font-normal text-muted">(optional)</span>
        </label>
        <textarea
          id="description"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="What is your video about?"
          rows={4}
          maxLength={1000}
          className={`${inputClassName} resize-y`}
        />
      </div>

      {progress !== null && <UploadProgress percent={progress} />}

      <div className="flex justify-end gap-3">
        <Button variant="secondary" onClick={resetForm} disabled={isUploading}>
          Clear
        </Button>
        <Button type="submit" disabled={!canSubmit}>
          <FiUpload aria-hidden />
          Upload video
        </Button>
      </div>
    </form>
  );
}
