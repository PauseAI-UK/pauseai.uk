import styles from "../freeze.module.css";

/**
 * A link from a lozenge to its march's own `page`, on the site of the
 * organisation that holds it, in a new tab: a small mark after the
 * lozenge's `name`, in its words' colour.
 */
export default function FreezeMarchPage({ page, name }: { page: string; name: string }) {
  return (
    <a
      href={page}
      target="_blank"
      rel="noopener noreferrer"
      className={styles["lozenge-out"]}
      aria-label={`About the ${name} march (opens in a new tab)`}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden
      >
        <path d="M15 3h6v6" />
        <path d="M10 14 21 3" />
        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
      </svg>
    </a>
  );
}
