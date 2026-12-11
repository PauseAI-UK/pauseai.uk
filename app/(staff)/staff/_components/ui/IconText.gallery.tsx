// IconText in the component gallery (app/(sites)/(pauseai-uk)/(tools)/gallery/), in the staff interface: its kit (app/(sites)/(pauseai-uk)/(tools)/gallery/_examples/staff-kit.tsx).
import type { Example } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/types";
import ChannelIcon from "@/components/ui/ChannelIcon";
import IconText from "./IconText";
import { Muted } from "@/components/ui/Text";
import StaffPage from "./StaffPage";

export const iconTextGallery: Example[] = [
  {
    name: "IconText",
    file: "app/(staff)/staff/_components/ui/IconText.tsx",
    variants: [
      {
        label: "An icon before words, centred on them: in a paragraph, small and muted, and in a heading",
        render: () => (
          <StaffPage as="div">
            <p>
              Sent by <IconText icon={<ChannelIcon channel="email" />}>Email</IconText> and{" "}
              <IconText icon={<ChannelIcon channel="phone" />}>Text</IconText> today.
            </p>
            <p>
              <Muted>
                <IconText icon={<ChannelIcon channel="phone" />}>Text</IconText>
              </Muted>
            </p>
            <h3>
              <IconText icon={<ChannelIcon channel="email" />}>Email</IconText>
            </h3>
          </StaffPage>
        ),
      },
      {
        label: "An icon as tall as a title's letters, centred on its first line, the rest wrapping under the words",
        render: () => (
          <StaffPage as="div">
            <h1>
              <IconText tall icon={<ChannelIcon channel="email" size="1em" />}>
                An email
              </IconText>
            </h1>
            <h1 style={{ maxWidth: "16rem" }}>
              <IconText tall icon={<ChannelIcon channel="phone" size="1em" />}>
                A text whose title runs on to another line
              </IconText>
            </h1>
          </StaffPage>
        ),
      },
      {
        label: "An icon after words",
        render: () => (
          <StaffPage as="div">
            <p>
              <IconText icon={<ChannelIcon channel="phone" />} after>
                Text
              </IconText>
            </p>
          </StaffPage>
        ),
      },
    ],
  },
];
