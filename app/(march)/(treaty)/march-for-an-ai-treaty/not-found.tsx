import { m } from "../../_components/classes";

/** AI Treaty Now's 404, inside its layout: its header, and a way back to the march, at the root of its address. */
export default function TreatyNotFound() {
  return (
    <main id="main" className={m("band")}>
      <div className={`container ${m("stack")}`}>
        <h1 className={m("heading")}>⁂ Page not found</h1>
        <p>⁂ There&rsquo;s nothing at this address. The march is on our home page.</p>
        <p>
          <a className={m("btn")} href="/">
            ⁂ Go to the march
          </a>
        </p>
      </div>
    </main>
  );
}
