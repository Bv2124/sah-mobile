/** JSON that is safe to put inside a <script>: no "</script>" and no line separators can end it early. Used by every WebView page we build. */
export const safeJson = (value: unknown): string =>
  JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
