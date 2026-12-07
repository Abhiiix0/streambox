"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, type SubmitHandler } from "react-hook-form";
import { FiUpload } from "react-icons/fi";
import { Button } from "@/components/ui/Button";
import {
  abortUpload,
  UploadCancelledError,
  uploadVideo,
} from "@/lib/api/uploads";
import { ROUTES } from "@/lib/constants";
import { FileDropzone } from "./FileDropzone";
import { UploadProgress } from "./UploadProgress";
import {
  errorClassName,
  inputClassName,
  labelClassName,
} from "./form-styles";

interface UploadFormValues {
  file: File | null;
  title: string;
  description: string;
}

const defaultValues: UploadFormValues = {
  file: null,
  title: "",
  description: "",
};

export function UploadForm() {
  const [percent, setPercent] = useState(0);
  const [isCancelled, setIsCancelled] = useState(false);
  const [isUploaded, setIsUploaded] = useState(false);
  // set while an upload is running
  const controllerRef = useRef<AbortController | null>(null);
  const videoIdRef = useRef<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UploadFormValues>({ defaultValues });

  // leaving the page mid-upload cancels it, so no half-sent file is left in storage
  useEffect(() => {
    const onPageHide = () => {
      if (videoIdRef.current) {
        void abortUpload(videoIdRef.current, { keepalive: true });
      }
    };
    window.addEventListener("pagehide", onPageHide);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      controllerRef.current?.abort();
    };
  }, []);

  function clearForm() {
    reset();
    setIsUploaded(false);
    setIsCancelled(false);
  }

  function cancelUpload() {
    controllerRef.current?.abort();
  }

  const onSubmit: SubmitHandler<UploadFormValues> = async ({
    file,
    title,
    description,
  }) => {
    if (!file) return;
    setIsUploaded(false);
    setIsCancelled(false);
    setPercent(0);

    const controller = new AbortController();
    controllerRef.current = controller;

    try {
      await uploadVideo({
        file,
        title: title.trim(),
        description: description.trim(),
        onProgress: setPercent,
        onInitiated: (videoId) => {
          videoIdRef.current = videoId;
        },
        signal: controller.signal,
      });

      reset();
      setIsUploaded(true);
    } catch (error) {
      if (error instanceof UploadCancelledError) {
        setIsCancelled(true);
        return;
      }
      console.error("Upload failed:", error);
      setError("root", {
        message:
          error instanceof TypeError
            ? "Could not reach the server. Please try again."
            : error instanceof Error
              ? error.message
              : "Upload failed. Please try again.",
      });
    } finally {
      controllerRef.current = null;
      videoIdRef.current = null;
    }
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      noValidate
      className="rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      {/* min-w-0: a fieldset defaults to min-width: min-content, so a long file name would stretch the form past the screen */}
      <fieldset disabled={isSubmitting} className="min-w-0 space-y-5">
        <div>
          <Controller
            name="file"
            control={control}
            rules={{ required: "Please choose a video" }}
            render={({ field }) => (
              <FileDropzone file={field.value} onFileChange={field.onChange} />
            )}
          />
          {errors.file && (
            <p role="alert" className={errorClassName}>
              {errors.file.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="title" className={labelClassName}>
            Title
          </label>
          <input
            id="title"
            {...register("title", {
              validate: (value) => value.trim() !== "" || "Title is required",
            })}
            placeholder="Give your video a title"
            maxLength={100}
            aria-invalid={Boolean(errors.title)}
            className={inputClassName}
          />
          {errors.title && (
            <p role="alert" className={errorClassName}>
              {errors.title.message}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="description" className={labelClassName}>
            Description{" "}
            <span className="font-normal text-muted">(optional)</span>
          </label>
          <textarea
            id="description"
            {...register("description")}
            placeholder="What is your video about?"
            rows={4}
            maxLength={1000}
            className={`${inputClassName} resize-y`}
          />
        </div>

        {errors.root && (
          <p role="alert" className={`${errorClassName} wrap-break-word`}>
            {errors.root.message}
          </p>
        )}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button
            variant="secondary"
            onClick={clearForm}
            className="w-full sm:w-auto"
          >
            Clear
          </Button>
          <Button type="submit" className="w-full sm:w-auto">
            <FiUpload aria-hidden />
            {isSubmitting ? "Uploading…" : "Upload video"}
          </Button>
        </div>
      </fieldset>

      {/* outside the fieldset: a disabled fieldset would disable the Cancel button too */}
      {isSubmitting && (
        <div className="mt-5 space-y-3">
          <UploadProgress percent={percent} />
          <div className="flex items-center justify-between gap-3">
            <p role="status" className="text-sm text-muted">
              Keep this page open until the upload finishes.
            </p>
            <Button variant="secondary" onClick={cancelUpload}>
              Cancel
            </Button>
          </div>
        </div>
      )}
      {isCancelled && !isSubmitting && (
        <p role="status" className="mt-5 text-sm text-muted">
          Upload cancelled.
        </p>
      )}
      {isUploaded && (
        <p role="status" className="mt-5 text-sm text-accent">
          Upload complete. Your video is being processed. Track it on the{" "}
          <Link
            href={ROUTES.myVideos}
            prefetch={false}
            className="underline"
          >
            My videos
          </Link>{" "}
          page.
        </p>
      )}
    </form>
  );
}
