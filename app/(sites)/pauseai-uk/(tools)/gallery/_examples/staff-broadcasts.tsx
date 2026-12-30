// The staff interface's broadcasts to supporters: from the supporters list, the
// writer, the list of them, each one's page, and one copy as sent; and the
// WhatsApp waiting room.
import { optOutFormGallery } from "@/app/(staff)/staff/_components/supporters/OptOutForm.gallery";
import type { Group } from "../_components/types";
import { draftWriterGallery } from "@/app/(staff)/staff/_components/mailings/DraftWriter.gallery";
import { copyStatusGallery } from "@/app/(staff)/staff/_components/letters/CopyStatus.gallery";
import { broadcastConsentGallery } from "@/app/(staff)/staff/_components/broadcasts/BroadcastConsent.gallery";
import { broadcastSupportersGallery } from "@/app/(staff)/staff/_components/broadcasts/BroadcastSupporters.gallery";
import { channelWriterGallery } from "@/app/(staff)/staff/_components/broadcasts/ChannelWriter.gallery";
import { broadcastWriterGallery } from "@/app/(staff)/staff/_components/broadcasts/BroadcastWriter.gallery";
import { writerWhoGallery } from "@/app/(staff)/staff/_components/broadcasts/WriterWho.gallery";
import { writerFromGallery } from "@/app/(staff)/staff/_components/broadcasts/WriterFrom.gallery";
import { emailWriterGallery } from "@/app/(staff)/staff/_components/broadcasts/EmailWriter.gallery";
import { broadcastPreviewGallery } from "@/app/(staff)/staff/_components/broadcasts/BroadcastPreview.gallery";
import { writerWhenGallery } from "@/app/(staff)/staff/_components/broadcasts/WriterWhen.gallery";
import { writerSendGallery } from "@/app/(staff)/staff/_components/broadcasts/WriterSend.gallery";
import { templateWriterGallery } from "@/app/(staff)/staff/_components/broadcasts/TemplateWriter.gallery";
import { textTopGallery } from "@/app/(staff)/staff/_components/broadcasts/TextTop.gallery";
import { textButtonsGallery } from "@/app/(staff)/staff/_components/broadcasts/TextButtons.gallery";
import { placeMapGallery } from "@/app/(staff)/staff/_components/broadcasts/PlaceMap.gallery";
import { textVersionsGallery } from "@/app/(staff)/staff/_components/broadcasts/TextVersions.gallery";
import { twoVariantsGallery } from "@/app/(staff)/staff/_components/broadcasts/TwoVariants.gallery";
import { broadcastTimesGallery } from "@/app/(staff)/staff/_components/broadcasts/BroadcastTimes.gallery";
import { rollingTimesGallery } from "@/app/(staff)/staff/_components/broadcasts/RollingTimes.gallery";
import { broadcastsOverviewGallery } from "@/app/(staff)/staff/_components/broadcasts/BroadcastsOverview.gallery";
import { broadcastViewGallery } from "@/app/(staff)/staff/_components/broadcasts/BroadcastView.gallery";
import { broadcastForGallery } from "@/app/(staff)/staff/_components/broadcasts/BroadcastFor.gallery";
import { messageCopyViewGallery } from "@/app/(staff)/staff/_components/broadcasts/MessageCopyView.gallery";
import { replyActionsGallery } from "@/app/(staff)/staff/_components/broadcasts/ReplyActions.gallery";
import { replyReactionsGallery } from "@/app/(staff)/staff/_components/broadcasts/ReplyReactions.gallery";
import { copyReplyGallery } from "@/app/(staff)/staff/_components/broadcasts/CopyReply.gallery";
import { supporterBroadcastsGallery } from "@/app/(staff)/staff/_components/broadcasts/SupporterBroadcasts.gallery";
import { textBubbleGallery } from "@/app/(staff)/staff/_components/broadcasts/TextBubble.gallery";
import { waitingRoomGallery } from "@/app/(staff)/staff/_components/broadcasts/WaitingRoom.gallery";
import { messageFromOwnWhatsAppGallery } from "@/app/(staff)/staff/_components/broadcasts/MessageFromOwnWhatsApp.gallery";
import { waitingAnswerGallery } from "@/app/(staff)/staff/_components/broadcasts/WaitingAnswer.gallery";
import { communityLinkFormGallery } from "@/app/(staff)/staff/_components/broadcasts/CommunityLinkForm.gallery";
import { writtenTextGallery } from "@/app/(staff)/staff/_components/broadcasts/WrittenText.gallery";
import { textFoldGallery } from "@/app/(staff)/staff/_components/broadcasts/TextFold.gallery";

// BroadcastView's examples, with how a copy went between its first two.
const [broadcastChannelMark, broadcastWaiting, broadcastView] = broadcastViewGallery;

const [, unsubscribeForm] = optOutFormGallery;

export const staffBroadcasts: Group = {
  id: "staff-broadcasts",
  title: "The staff interface: broadcasts to supporters",
  examples: [
    ...broadcastConsentGallery,
    ...broadcastSupportersGallery,
    ...channelWriterGallery,
    ...broadcastWriterGallery,
    ...writerWhoGallery,
    ...writerFromGallery,
    ...emailWriterGallery,
    ...templateWriterGallery,
    ...broadcastPreviewGallery,
    ...writerWhenGallery,
    ...writerSendGallery,
    ...textTopGallery,
    ...textButtonsGallery,
    ...placeMapGallery,
    ...textVersionsGallery,
    ...twoVariantsGallery,
    ...broadcastTimesGallery,
    ...rollingTimesGallery,
    ...draftWriterGallery,
    ...broadcastsOverviewGallery,
    broadcastChannelMark,
    ...copyStatusGallery,
    broadcastWaiting,
    broadcastView,
    ...broadcastForGallery,
    ...messageCopyViewGallery,
    ...replyActionsGallery,
    ...replyReactionsGallery,
    unsubscribeForm,
    ...copyReplyGallery,
    ...supporterBroadcastsGallery,
    ...textBubbleGallery,
    ...writtenTextGallery,
    ...textFoldGallery,
    ...waitingRoomGallery,
    ...waitingAnswerGallery,
    ...messageFromOwnWhatsAppGallery,
    ...communityLinkFormGallery,
  ],
};
