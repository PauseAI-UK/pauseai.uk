import type { Metadata } from "next";
import { buttonClass } from "@/components/ui/Button";
import { signupEventChoices, signupKinds } from "@/lib/supporters/signup-uploads.server";
import { SIGNUP_UPLOADS_PATH } from "@/lib/supporters/signup-csv";
import { requireStaff } from "@/lib/accounts/auth.server";
import { staffToday } from "@/lib/staff-time";
import SignupUploadForm from "../../../_components/supporters/SignupUploadForm";
import Page from "../../../_components/ui/Page";
import PageHead from "../../../_components/ui/PageHead";
import StaffLink from "../../../_components/ui/StaffLink";
import { importSignupUpload, previewSignupUpload } from "../../../_components/supporters/actions";
import { supportersCopy } from "../../../_components/supporters/copy";

const copy = supportersCopy.signupUpload;

export const metadata: Metadata = { title: copy.title };

/** Uploading a CSV of sign-ups, of the kinds the organisation offers, with the way to the uploads so far. */
export default async function SignupUploadPage() {
  const { organisation } = await requireStaff("supporters/import-sign-ups");
  const [events, kinds] = await Promise.all([signupEventChoices(), signupKinds()]);
  return (
    <Page kind="form">
      <PageHead
        intro={copy.intro}
        action={
          <StaffLink className={buttonClass({ variant: "primary", fit: true })} href={SIGNUP_UPLOADS_PATH}>
            {copy.uploads.see}
          </StaffLink>
        }
      >
        {copy.title}
      </PageHead>
      <SignupUploadForm
        kinds={kinds}
        events={events}
        today={staffToday(organisation)}
        actions={{ preview: previewSignupUpload, finish: importSignupUpload }}
      />
    </Page>
  );
}
