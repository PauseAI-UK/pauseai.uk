"use client";

// BlocksTable's examples, whose unblocking is logged (BlocksTable.gallery.tsx).
import { DEFAULT_ORGANISATION } from "@/lib/organisations";
import type { Block } from "@/lib/oversight/blocks.server";
import BlocksTable from "./BlocksTable";
import { BLOCKED_ADDRESSES_LIST } from "@/lib/email/list-search";
import { exampleBlock, exampleGmailBlock, listed } from "./BlocksTable.examples";
import { Logged } from "@/app/(sites)/(pauseai-uk)/(tools)/gallery/_components/wiring";

/** Blocked addresses, politicians' unless told otherwise, their unblocking logged; `total` of them, over pages. */
export function BlocksTableExample({
  blocks = [listed(exampleBlock), listed(exampleGmailBlock)],
  total = blocks.length,
  page = 1,
}: {
  blocks?: Block[];
  total?: number;
  page?: number;
}) {
  return (
    <Logged>
      {(log) => (
        <BlocksTable
          organisation={DEFAULT_ORGANISATION}
          list={{ total, blocks }}
          page={page}
          of={BLOCKED_ADDRESSES_LIST}
          search={BLOCKED_ADDRESSES_LIST.read({})}
          unblock={(form) => {
            log("unblock")(form);
            return Promise.resolve({ ok: true });
          }}
        />
      )}
    </Logged>
  );
}
