/**
 * TrustTag website widget. A seller pastes one line where the reviews should appear:
 *
 *   <script src="https://<trusttag>/widget.js" data-seller="nimmis-batiks" async></script>
 *
 * It puts the /embed/<slug> page right after that line in an iframe, and keeps the iframe as
 * tall as its content (the embed page posts its height; see src/app/embed/[slug]/auto-height.tsx).
 * Plain browser JavaScript with no build step, so it runs on any website.
 */
(function () {
  "use strict";

  var HEIGHT_MESSAGE = "trusttag:height";
  var DONE_ATTRIBUTE = "data-trusttag-ready";
  var SLUG_PATTERN = /^[a-z0-9-]{3,40}$/;

  /** Every widget line on the page that has not been set up yet. */
  function pendingScripts() {
    var found = document.querySelectorAll("script[data-seller]");
    var list = [];
    for (var i = 0; i < found.length; i++) {
      var script = found[i];
      if (script.hasAttribute(DONE_ATTRIBUTE)) continue;
      if (!/\/widget\.js(\?|#|$)/.test(script.src)) continue;
      list.push(script);
    }
    return list;
  }

  /** Inserts the iframe for one widget line. */
  function mount(script) {
    var inHead = script.parentNode === document.head;
    if (inHead && !document.body) return; // tried again once the page has loaded
    script.setAttribute(DONE_ATTRIBUTE, "true");
    var slug = (script.getAttribute("data-seller") || "").trim();
    if (!SLUG_PATTERN.test(slug)) return;

    var origin = new URL(script.src, document.baseURI).origin;
    var frame = document.createElement("iframe");
    frame.src = origin + "/embed/" + encodeURIComponent(slug);
    frame.title = "TrustTag verified reviews";
    frame.loading = "lazy";
    frame.setAttribute("scrolling", "no");
    frame.style.cssText =
      "display:block;width:100%;max-width:420px;height:320px;border:0;" +
      "background:transparent;color-scheme:light;";
    // A line pasted into <head> can't show anything there: put the widget at the end of the page.
    if (inHead) document.body.appendChild(frame);
    else script.parentNode.insertBefore(frame, script.nextSibling);

    window.addEventListener("message", function (event) {
      if (event.origin !== origin || event.source !== frame.contentWindow) {
        return;
      }
      var data = event.data;
      if (!data || data.type !== HEIGHT_MESSAGE || data.slug !== slug) return;
      var height = Number(data.height);
      if (height > 0 && height < 5000) frame.style.height = height + "px";
    });
  }

  function mountAll() {
    pendingScripts().forEach(mount);
  }

  mountAll();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mountAll);
  }
})();
