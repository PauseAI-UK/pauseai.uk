import "server-only";
import { Agent, Dispatcher1Wrapper } from "undici";

/**
 * The connection pool outsideFetch gives fetch for a request with
 * `largeHeaders`, with room for 128 KB of an answer's headers, as fetch's own
 * limit is 16 KB. It's undici's, the library Node's fetch is built on. Node
 * 24's fetch is built on an older undici than package.json's, and speaks to a
 * pool as that one did, which the wrapper turns into what this pool takes.
 */
export const largeHeaderPool = new Dispatcher1Wrapper(new Agent({ maxHeaderSize: 128 * 1024 }));
