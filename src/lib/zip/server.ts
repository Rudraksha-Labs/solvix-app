// Reading a zip uses the server's own unpacking; kept apart so the browser never loads it.
export { entryPieces, listZip, unsafeName, ZipEntryError } from "./read";
export type { ZipEntry, ZipLimits, ZipListing, ZipRefusal } from "./read";
