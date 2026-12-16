import type { Metadata } from "next";

/**
 * Metadata for every admin page. Deliberately generic: static metadata is
 * still sent with a 404, so a descriptive title would tell a non-member the
 * admin area exists. Never indexed.
 */
export const ADMIN_METADATA: Metadata = {
  title: "AgentTrust",
  robots: { index: false, follow: false },
};
