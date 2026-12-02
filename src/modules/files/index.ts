/**
 * The Files module (TRD, section 4). Its public interface: the only file other code imports.
 *
 * Responsible for: Private uploads and downloads in Cloudflare R2.
 *
 * Interface, in words: A signed address to upload; a signed address to read, after a permission
 * check; store a stream under a random name.
 *
 * Its tables, when it has some, live in `tables.ts` here and are used by no other module
 * (`solvix/module-boundaries`). Empty until the ticket that builds it.
 */
export {};
