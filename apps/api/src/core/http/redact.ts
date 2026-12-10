/** The read-only stats link is a bearer token in the path: `/shared/<token>` (page) or `/shared/leagues/<token>` (API). */
const SHARE_TOKEN = /(\/shared(?:\/leagues)?\/)[^/?#]+/g;

/** Replaces the share token in a path or URL with `:token`, so it never reaches a log line or an error report. */
export const redactShareToken = (path: string): string => path.replace(SHARE_TOKEN, '$1:token');
