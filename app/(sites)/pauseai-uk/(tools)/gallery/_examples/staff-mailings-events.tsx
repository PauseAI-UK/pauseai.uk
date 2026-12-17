// The staff interface's mailings to politicians and our events: writing,
// scheduling and viewing a mailing, the events list and its editing, the
// conferences, and the Press page, below them in the sidebar.
// Their links go to /staff pages, which send anyone without a session to the
// login page.
import { conferenceFormGallery } from "@/app/(staff)/staff/_components/conferences/ConferenceForm.gallery";
import { conferencesListGallery } from "@/app/(staff)/staff/_components/conferences/ConferencesList.gallery";
import { conferenceViewGallery } from "@/app/(staff)/staff/_components/conferences/ConferenceView.gallery";
import { supporterSignupsGallery } from "@/app/(staff)/staff/_components/conferences/SupporterSignups.gallery";
import { placeReviewGallery } from "@/app/(staff)/staff/_components/conferences/PlaceReview.gallery";
import { decideGallery } from "@/app/(staff)/staff/_components/conferences/Decide.gallery";
import { eventColumnsGallery } from "@/app/(staff)/staff/_components/events/EventColumns.gallery";
import { eventEditGallery } from "@/app/(staff)/staff/_components/events/EventEdit.gallery";
import { eventFiltersGallery } from "@/app/(staff)/staff/_components/events/EventFilters.gallery";
import { eventRecordGallery } from "@/app/(staff)/staff/_components/events/EventRecord.gallery";
import { eventsTableGallery } from "@/app/(staff)/staff/_components/events/EventsTable.gallery";
import type { Group } from "../_components/types";
import { pressFindsGallery } from "@/app/(staff)/staff/_components/press/PressFinds.gallery";
import { mailingEditorGallery } from "@/app/(staff)/staff/_components/mailings/MailingEditor.gallery";
import { conditionMenuGallery } from "@/app/(staff)/staff/_components/mailings/ConditionMenu.gallery";
import { partBoxGallery } from "@/app/(staff)/staff/_components/mailings/PartBox.gallery";
import { mailingFilesGallery } from "@/app/(staff)/staff/_components/mailings/MailingFiles.gallery";
import { mailingsOverviewGallery } from "@/app/(staff)/staff/_components/mailings/MailingsOverview.gallery";
import { mailingWriterGallery } from "@/app/(staff)/staff/_components/mailings/MailingWriter.gallery";
import { campaignLetterWriterGallery } from "@/app/(staff)/staff/_components/campaigns/CampaignLetterWriter.gallery";
import { campaignFormGallery } from "@/app/(staff)/staff/_components/campaigns/CampaignForm.gallery";
import { secondSendCardGallery } from "@/app/(staff)/staff/_components/campaigns/SecondSendCard.gallery";
import { secondSendFormGallery } from "@/app/(staff)/staff/_components/campaigns/SecondSendForm.gallery";
import { recipientChoiceGallery } from "@/app/(staff)/staff/_components/mailings/RecipientChoice.gallery";
import { mailingViewGallery } from "@/app/(staff)/staff/_components/mailings/MailingView.gallery";
import { copyCountsGallery } from "@/app/(staff)/staff/_components/mailings/CopyCounts.gallery";
import { mailingForGallery } from "@/app/(staff)/staff/_components/mailings/MailingFor.gallery";
import { mailingLetterGallery } from "@/app/(staff)/staff/_components/mailings/MailingLetter.gallery";
import { mailingPartsGallery } from "@/app/(staff)/staff/_components/mailings/MailingParts.gallery";
import { dueTimeGallery } from "@/app/(staff)/staff/_components/mailings/DueTime.gallery";
import { mailingButtonsGallery } from "@/app/(staff)/staff/_components/mailings/MailingButtons.gallery";
import { answerableReplyGallery } from "@/app/(staff)/staff/_components/mailings/AnswerableReply.gallery";
import { mailingReplyThreadGallery } from "@/app/(staff)/staff/_components/mailings/MailingReplyThread.gallery";

// The events' examples, in the order the group shows them.
const [
  eventsTable,
  eventTabs,
  eventGroups,
  missing,
  eventsIntro,
  eventMarks,
  eventName,
  venue,
  tags,
  owner,
  hosts,
  doc,
] = eventsTableGallery;
const [eventsList, eventColumns] = eventColumnsGallery;

export const staffMailingsEvents: Group = {
  id: "staff-mailings-events",
  title: "The staff interface: mailings and events",
  examples: [
    ...mailingEditorGallery,
    ...conditionMenuGallery,
    ...partBoxGallery,
    ...mailingFilesGallery,
    eventsTable,
    eventTabs,
    eventGroups,
    eventsList,
    missing,
    eventMarks,
    eventName,
    venue,
    tags,
    owner,
    hosts,
    doc,
    eventColumns,
    ...eventFiltersGallery,
    ...eventRecordGallery,
    ...conferencesListGallery,
    ...conferenceViewGallery,
    ...placeReviewGallery,
    ...decideGallery,
    ...supporterSignupsGallery,
    ...conferenceFormGallery,
    ...pressFindsGallery,
    ...eventEditGallery,
    eventsIntro,
    ...mailingsOverviewGallery,
    ...mailingWriterGallery,
    ...campaignLetterWriterGallery,
    ...campaignFormGallery,
    ...secondSendCardGallery,
    ...secondSendFormGallery,
    ...recipientChoiceGallery,
    ...mailingViewGallery,
    ...copyCountsGallery,
    ...mailingForGallery,
    ...mailingLetterGallery,
    ...mailingPartsGallery,
    ...dueTimeGallery,
    ...mailingButtonsGallery,
    ...answerableReplyGallery,
    ...mailingReplyThreadGallery,
  ],
};
