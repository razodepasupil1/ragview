import { DocumentUpload } from "@/components/shared/document-upload";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-neutral-900">Study Assistant</h1>
        <p className="text-sm text-neutral-500">
          Upload your own lecture notes or slides, then ask questions about
          them — every answer cites the page it came from.
        </p>
      </div>

      <div className="rounded-lg border border-neutral-200 p-6 shadow-sm">
        <DocumentUpload />
      </div>

      <p className="text-xs text-neutral-400">
        Sprint 1 scaffold — upload validates the file, but the pipeline
        (chunk → embed → retrieve → answer) is Sprint 2&#39;s build.
      </p>
    </main>
  );
}
