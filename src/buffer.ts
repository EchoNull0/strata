// isomorphic-git expects Node's Buffer to exist globally.
import { Buffer } from "buffer";

globalThis.Buffer ??= Buffer as unknown as typeof globalThis.Buffer;
