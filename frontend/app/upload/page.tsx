import type { Metadata } from "next";
import { UploadForm } from "@/components/upload/UploadForm";
import { PageHeader } from "@/components/ui/PageHeader";

export const metadata: Metadata = { title: "Upload" };

export default function UploadPage() {
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        title="Upload video"
        description="Choose a file and add some details."
      />
      <UploadForm />
    </div>
  );
}
