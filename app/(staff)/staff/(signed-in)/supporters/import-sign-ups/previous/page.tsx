import type { Metadata } from "next";
import { listSignupUploads } from "@/lib/supporters/signup-uploads.server";
import { requireStaff } from "@/lib/accounts/auth.server";
import Page from "../../../../_components/ui/Page";
import PageHead from "../../../../_components/ui/PageHead";
import { now } from "@/lib/now";
import { SignupUploadsList } from "../../../../_components/supporters/SignupUploadResult";
import { supportersCopy } from "../../../../_components/supporters/copy";

const copy = supportersCopy.signupUpload;

export const metadata: Metadata = { title: copy.uploads.title };

/** The uploads so far, newest first, each leading to what it did. */
export default async function PreviousSignupUploadsPage() {
  const { organisation } = await requireStaff("supporters/import-sign-ups");
  const uploads = await listSignupUploads();
  return (
    <Page kind="month-list" under="supporters/import-sign-ups" here={copy.uploads.title}>
      <PageHead>{copy.uploads.title}</PageHead>
      <SignupUploadsList organisation={organisation} uploads={uploads} now={now().toISOString()} />
    </Page>
  );
}
