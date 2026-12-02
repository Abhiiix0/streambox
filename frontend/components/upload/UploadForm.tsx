"use client";

import Link from "next/link";
import { useState } from "react";
import { Controller, useForm, type SubmitHandler } from "react-hook-form";
import { FiUpload } from "react-icons/fi";
import { Button } from "@/components/ui/Button";
import { API_URL, ROUTES } from "@/lib/constants";
import { FileDropzone } from "./FileDropzone";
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
  const [isUploaded, setIsUploaded] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UploadFormValues>({ defaultValues });

  function clearForm() {
    reset();
    setIsUploaded(false);
  }

  const onSubmit: SubmitHandler<UploadFormValues> = async ({
    file,
    title,
    description,
  }) => {
    if (!file) return;
    setIsUploaded(false);

    const formData = new FormData();
    formData.append("title", title.trim());
    formData.append("description", description.trim());
    formData.append("video", file);

    try {
      const response = await fetch(`${API_URL}/videos`, {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        setError("root", {
          message: data?.message ?? `Upload failed (${response.status})`,
        });
        return;
      }

      reset();
      setIsUploaded(true);
    } catch (error) {
      console.error("Upload failed:", error);
      setError("root", {
        message: "Could not reach the server. Please try again.",
      });
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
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
        {isSubmitting && (
          <p role="status" className="text-sm text-muted">
            Uploading. Keep this page open until it finishes.
          </p>
        )}
        {isUploaded && (
          <p role="status" className="text-sm text-accent">
            Video uploaded. It is being processed and will show on the{" "}
            <Link href={ROUTES.home} className="underline">
              home page
            </Link>{" "}
            when it is ready.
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
    </form>
  );
}
