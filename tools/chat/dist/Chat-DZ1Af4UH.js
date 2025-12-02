import { jsxs as ue, jsx as F, Fragment as Cr } from "react/jsx-runtime";
import { parseAutomergeUrl as Er } from "@automerge/automerge-repo";
import { useDocument as Ir } from "@automerge/automerge-repo-react-hooks";
import { toolify as Tr } from "@patchwork/react";
import { forwardRef as zt, createElement as mn, useState as Ar, useRef as Pr, useEffect as vr } from "react";
/**
 * @license lucide-react v0.469.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const zr = (e) => e.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase(), Lt = (...e) => e.filter((n, t, r) => !!n && n.trim() !== "" && r.indexOf(n) === t).join(" ").trim();
/**
 * @license lucide-react v0.469.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
var Lr = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round"
};
/**
 * @license lucide-react v0.469.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Nr = zt(
  ({
    color: e = "currentColor",
    size: n = 24,
    strokeWidth: t = 2,
    absoluteStrokeWidth: r,
    className: i = "",
    children: l,
    iconNode: o,
    ...a
  }, c) => mn(
    "svg",
    {
      ref: c,
      ...Lr,
      width: n,
      height: n,
      stroke: e,
      strokeWidth: r ? Number(t) * 24 / Number(n) : t,
      className: Lt("lucide", i),
      ...a
    },
    [
      ...o.map(([u, s]) => mn(u, s)),
      ...Array.isArray(l) ? l : [l]
    ]
  )
);
/**
 * @license lucide-react v0.469.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const In = (e, n) => {
  const t = zt(
    ({ className: r, ...i }, l) => mn(Nr, {
      ref: l,
      iconNode: n,
      className: Lt(`lucide-${zr(e)}`, r),
      ...i
    })
  );
  return t.displayName = `${e}`, t;
};
/**
 * @license lucide-react v0.469.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Dr = In("Bot", [
  ["path", { d: "M12 8V4H8", key: "hb8ula" }],
  ["rect", { width: "16", height: "12", x: "4", y: "8", rx: "2", key: "enze0r" }],
  ["path", { d: "M2 14h2", key: "vft8re" }],
  ["path", { d: "M20 14h2", key: "4cs60a" }],
  ["path", { d: "M15 13v2", key: "1xurst" }],
  ["path", { d: "M9 13v2", key: "rq6x2g" }]
]);
/**
 * @license lucide-react v0.469.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const Or = In("MessageSquare", [
  ["path", { d: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z", key: "1lielz" }]
]);
/**
 * @license lucide-react v0.469.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */
const _r = In("Send", [
  [
    "path",
    {
      d: "M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z",
      key: "1ffxy3"
    }
  ],
  ["path", { d: "m21.854 2.147-10.94 10.939", key: "12cjpa" }]
]);
function Rr(e, n) {
  const t = {};
  return (e[e.length - 1] === "" ? [...e, ""] : e).join(
    (t.padRight ? " " : "") + "," + (t.padLeft === !1 ? "" : " ")
  ).trim();
}
const Fr = /^[$_\p{ID_Start}][$_\u{200C}\u{200D}\p{ID_Continue}]*$/u, Mr = /^[$_\p{ID_Start}][-$_\u{200C}\u{200D}\p{ID_Continue}]*$/u, Br = {};
function $n(e, n) {
  return (Br.jsx ? Mr : Fr).test(e);
}
const jr = /[ \t\n\f\r]/g;
function Hr(e) {
  return typeof e == "object" ? e.type === "text" ? Wn(e.value) : !1 : Wn(e);
}
function Wn(e) {
  return e.replace(jr, "") === "";
}
class Ue {
  /**
   * @param {SchemaType['property']} property
   *   Property.
   * @param {SchemaType['normal']} normal
   *   Normal.
   * @param {Space | undefined} [space]
   *   Space.
   * @returns
   *   Schema.
   */
  constructor(n, t, r) {
    this.normal = t, this.property = n, r && (this.space = r);
  }
}
Ue.prototype.normal = {};
Ue.prototype.property = {};
Ue.prototype.space = void 0;
function Nt(e, n) {
  const t = {}, r = {};
  for (const i of e)
    Object.assign(t, i.property), Object.assign(r, i.normal);
  return new Ue(t, r, n);
}
function dn(e) {
  return e.toLowerCase();
}
class Z {
  /**
   * @param {string} property
   *   Property.
   * @param {string} attribute
   *   Attribute.
   * @returns
   *   Info.
   */
  constructor(n, t) {
    this.attribute = t, this.property = n;
  }
}
Z.prototype.attribute = "";
Z.prototype.booleanish = !1;
Z.prototype.boolean = !1;
Z.prototype.commaOrSpaceSeparated = !1;
Z.prototype.commaSeparated = !1;
Z.prototype.defined = !1;
Z.prototype.mustUseProperty = !1;
Z.prototype.number = !1;
Z.prototype.overloadedBoolean = !1;
Z.prototype.property = "";
Z.prototype.spaceSeparated = !1;
Z.prototype.space = void 0;
let Ur = 0;
const N = we(), Y = we(), gn = we(), k = we(), $ = we(), Ae = we(), ne = we();
function we() {
  return 2 ** ++Ur;
}
const yn = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  boolean: N,
  booleanish: Y,
  commaOrSpaceSeparated: ne,
  commaSeparated: Ae,
  number: k,
  overloadedBoolean: gn,
  spaceSeparated: $
}, Symbol.toStringTag, { value: "Module" })), en = (
  /** @type {ReadonlyArray<keyof typeof types>} */
  Object.keys(yn)
);
class Tn extends Z {
  /**
   * @constructor
   * @param {string} property
   *   Property.
   * @param {string} attribute
   *   Attribute.
   * @param {number | null | undefined} [mask]
   *   Mask.
   * @param {Space | undefined} [space]
   *   Space.
   * @returns
   *   Info.
   */
  constructor(n, t, r, i) {
    let l = -1;
    if (super(n, t), Yn(this, "space", i), typeof r == "number")
      for (; ++l < en.length; ) {
        const o = en[l];
        Yn(this, en[l], (r & yn[o]) === yn[o]);
      }
  }
}
Tn.prototype.defined = !0;
function Yn(e, n, t) {
  t && (e[n] = t);
}
function ve(e) {
  const n = {}, t = {};
  for (const [r, i] of Object.entries(e.properties)) {
    const l = new Tn(
      r,
      e.transform(e.attributes || {}, r),
      i,
      e.space
    );
    e.mustUseProperty && e.mustUseProperty.includes(r) && (l.mustUseProperty = !0), n[r] = l, t[dn(r)] = r, t[dn(l.attribute)] = r;
  }
  return new Ue(n, t, e.space);
}
const Dt = ve({
  properties: {
    ariaActiveDescendant: null,
    ariaAtomic: Y,
    ariaAutoComplete: null,
    ariaBusy: Y,
    ariaChecked: Y,
    ariaColCount: k,
    ariaColIndex: k,
    ariaColSpan: k,
    ariaControls: $,
    ariaCurrent: null,
    ariaDescribedBy: $,
    ariaDetails: null,
    ariaDisabled: Y,
    ariaDropEffect: $,
    ariaErrorMessage: null,
    ariaExpanded: Y,
    ariaFlowTo: $,
    ariaGrabbed: Y,
    ariaHasPopup: null,
    ariaHidden: Y,
    ariaInvalid: null,
    ariaKeyShortcuts: null,
    ariaLabel: null,
    ariaLabelledBy: $,
    ariaLevel: k,
    ariaLive: null,
    ariaModal: Y,
    ariaMultiLine: Y,
    ariaMultiSelectable: Y,
    ariaOrientation: null,
    ariaOwns: $,
    ariaPlaceholder: null,
    ariaPosInSet: k,
    ariaPressed: Y,
    ariaReadOnly: Y,
    ariaRelevant: null,
    ariaRequired: Y,
    ariaRoleDescription: $,
    ariaRowCount: k,
    ariaRowIndex: k,
    ariaRowSpan: k,
    ariaSelected: Y,
    ariaSetSize: k,
    ariaSort: null,
    ariaValueMax: k,
    ariaValueMin: k,
    ariaValueNow: k,
    ariaValueText: null,
    role: null
  },
  transform(e, n) {
    return n === "role" ? n : "aria-" + n.slice(4).toLowerCase();
  }
});
function Ot(e, n) {
  return n in e ? e[n] : n;
}
function _t(e, n) {
  return Ot(e, n.toLowerCase());
}
const Vr = ve({
  attributes: {
    acceptcharset: "accept-charset",
    classname: "class",
    htmlfor: "for",
    httpequiv: "http-equiv"
  },
  mustUseProperty: ["checked", "multiple", "muted", "selected"],
  properties: {
    // Standard Properties.
    abbr: null,
    accept: Ae,
    acceptCharset: $,
    accessKey: $,
    action: null,
    allow: null,
    allowFullScreen: N,
    allowPaymentRequest: N,
    allowUserMedia: N,
    alt: null,
    as: null,
    async: N,
    autoCapitalize: null,
    autoComplete: $,
    autoFocus: N,
    autoPlay: N,
    blocking: $,
    capture: null,
    charSet: null,
    checked: N,
    cite: null,
    className: $,
    cols: k,
    colSpan: null,
    content: null,
    contentEditable: Y,
    controls: N,
    controlsList: $,
    coords: k | Ae,
    crossOrigin: null,
    data: null,
    dateTime: null,
    decoding: null,
    default: N,
    defer: N,
    dir: null,
    dirName: null,
    disabled: N,
    download: gn,
    draggable: Y,
    encType: null,
    enterKeyHint: null,
    fetchPriority: null,
    form: null,
    formAction: null,
    formEncType: null,
    formMethod: null,
    formNoValidate: N,
    formTarget: null,
    headers: $,
    height: k,
    hidden: gn,
    high: k,
    href: null,
    hrefLang: null,
    htmlFor: $,
    httpEquiv: $,
    id: null,
    imageSizes: null,
    imageSrcSet: null,
    inert: N,
    inputMode: null,
    integrity: null,
    is: null,
    isMap: N,
    itemId: null,
    itemProp: $,
    itemRef: $,
    itemScope: N,
    itemType: $,
    kind: null,
    label: null,
    lang: null,
    language: null,
    list: null,
    loading: null,
    loop: N,
    low: k,
    manifest: null,
    max: null,
    maxLength: k,
    media: null,
    method: null,
    min: null,
    minLength: k,
    multiple: N,
    muted: N,
    name: null,
    nonce: null,
    noModule: N,
    noValidate: N,
    onAbort: null,
    onAfterPrint: null,
    onAuxClick: null,
    onBeforeMatch: null,
    onBeforePrint: null,
    onBeforeToggle: null,
    onBeforeUnload: null,
    onBlur: null,
    onCancel: null,
    onCanPlay: null,
    onCanPlayThrough: null,
    onChange: null,
    onClick: null,
    onClose: null,
    onContextLost: null,
    onContextMenu: null,
    onContextRestored: null,
    onCopy: null,
    onCueChange: null,
    onCut: null,
    onDblClick: null,
    onDrag: null,
    onDragEnd: null,
    onDragEnter: null,
    onDragExit: null,
    onDragLeave: null,
    onDragOver: null,
    onDragStart: null,
    onDrop: null,
    onDurationChange: null,
    onEmptied: null,
    onEnded: null,
    onError: null,
    onFocus: null,
    onFormData: null,
    onHashChange: null,
    onInput: null,
    onInvalid: null,
    onKeyDown: null,
    onKeyPress: null,
    onKeyUp: null,
    onLanguageChange: null,
    onLoad: null,
    onLoadedData: null,
    onLoadedMetadata: null,
    onLoadEnd: null,
    onLoadStart: null,
    onMessage: null,
    onMessageError: null,
    onMouseDown: null,
    onMouseEnter: null,
    onMouseLeave: null,
    onMouseMove: null,
    onMouseOut: null,
    onMouseOver: null,
    onMouseUp: null,
    onOffline: null,
    onOnline: null,
    onPageHide: null,
    onPageShow: null,
    onPaste: null,
    onPause: null,
    onPlay: null,
    onPlaying: null,
    onPopState: null,
    onProgress: null,
    onRateChange: null,
    onRejectionHandled: null,
    onReset: null,
    onResize: null,
    onScroll: null,
    onScrollEnd: null,
    onSecurityPolicyViolation: null,
    onSeeked: null,
    onSeeking: null,
    onSelect: null,
    onSlotChange: null,
    onStalled: null,
    onStorage: null,
    onSubmit: null,
    onSuspend: null,
    onTimeUpdate: null,
    onToggle: null,
    onUnhandledRejection: null,
    onUnload: null,
    onVolumeChange: null,
    onWaiting: null,
    onWheel: null,
    open: N,
    optimum: k,
    pattern: null,
    ping: $,
    placeholder: null,
    playsInline: N,
    popover: null,
    popoverTarget: null,
    popoverTargetAction: null,
    poster: null,
    preload: null,
    readOnly: N,
    referrerPolicy: null,
    rel: $,
    required: N,
    reversed: N,
    rows: k,
    rowSpan: k,
    sandbox: $,
    scope: null,
    scoped: N,
    seamless: N,
    selected: N,
    shadowRootClonable: N,
    shadowRootDelegatesFocus: N,
    shadowRootMode: null,
    shape: null,
    size: k,
    sizes: null,
    slot: null,
    span: k,
    spellCheck: Y,
    src: null,
    srcDoc: null,
    srcLang: null,
    srcSet: null,
    start: k,
    step: null,
    style: null,
    tabIndex: k,
    target: null,
    title: null,
    translate: null,
    type: null,
    typeMustMatch: N,
    useMap: null,
    value: Y,
    width: k,
    wrap: null,
    writingSuggestions: null,
    // Legacy.
    // See: https://html.spec.whatwg.org/#other-elements,-attributes-and-apis
    align: null,
    // Several. Use CSS `text-align` instead,
    aLink: null,
    // `<body>`. Use CSS `a:active {color}` instead
    archive: $,
    // `<object>`. List of URIs to archives
    axis: null,
    // `<td>` and `<th>`. Use `scope` on `<th>`
    background: null,
    // `<body>`. Use CSS `background-image` instead
    bgColor: null,
    // `<body>` and table elements. Use CSS `background-color` instead
    border: k,
    // `<table>`. Use CSS `border-width` instead,
    borderColor: null,
    // `<table>`. Use CSS `border-color` instead,
    bottomMargin: k,
    // `<body>`
    cellPadding: null,
    // `<table>`
    cellSpacing: null,
    // `<table>`
    char: null,
    // Several table elements. When `align=char`, sets the character to align on
    charOff: null,
    // Several table elements. When `char`, offsets the alignment
    classId: null,
    // `<object>`
    clear: null,
    // `<br>`. Use CSS `clear` instead
    code: null,
    // `<object>`
    codeBase: null,
    // `<object>`
    codeType: null,
    // `<object>`
    color: null,
    // `<font>` and `<hr>`. Use CSS instead
    compact: N,
    // Lists. Use CSS to reduce space between items instead
    declare: N,
    // `<object>`
    event: null,
    // `<script>`
    face: null,
    // `<font>`. Use CSS instead
    frame: null,
    // `<table>`
    frameBorder: null,
    // `<iframe>`. Use CSS `border` instead
    hSpace: k,
    // `<img>` and `<object>`
    leftMargin: k,
    // `<body>`
    link: null,
    // `<body>`. Use CSS `a:link {color: *}` instead
    longDesc: null,
    // `<frame>`, `<iframe>`, and `<img>`. Use an `<a>`
    lowSrc: null,
    // `<img>`. Use a `<picture>`
    marginHeight: k,
    // `<body>`
    marginWidth: k,
    // `<body>`
    noResize: N,
    // `<frame>`
    noHref: N,
    // `<area>`. Use no href instead of an explicit `nohref`
    noShade: N,
    // `<hr>`. Use background-color and height instead of borders
    noWrap: N,
    // `<td>` and `<th>`
    object: null,
    // `<applet>`
    profile: null,
    // `<head>`
    prompt: null,
    // `<isindex>`
    rev: null,
    // `<link>`
    rightMargin: k,
    // `<body>`
    rules: null,
    // `<table>`
    scheme: null,
    // `<meta>`
    scrolling: Y,
    // `<frame>`. Use overflow in the child context
    standby: null,
    // `<object>`
    summary: null,
    // `<table>`
    text: null,
    // `<body>`. Use CSS `color` instead
    topMargin: k,
    // `<body>`
    valueType: null,
    // `<param>`
    version: null,
    // `<html>`. Use a doctype.
    vAlign: null,
    // Several. Use CSS `vertical-align` instead
    vLink: null,
    // `<body>`. Use CSS `a:visited {color}` instead
    vSpace: k,
    // `<img>` and `<object>`
    // Non-standard Properties.
    allowTransparency: null,
    autoCorrect: null,
    autoSave: null,
    disablePictureInPicture: N,
    disableRemotePlayback: N,
    prefix: null,
    property: null,
    results: k,
    security: null,
    unselectable: null
  },
  space: "html",
  transform: _t
}), qr = ve({
  attributes: {
    accentHeight: "accent-height",
    alignmentBaseline: "alignment-baseline",
    arabicForm: "arabic-form",
    baselineShift: "baseline-shift",
    capHeight: "cap-height",
    className: "class",
    clipPath: "clip-path",
    clipRule: "clip-rule",
    colorInterpolation: "color-interpolation",
    colorInterpolationFilters: "color-interpolation-filters",
    colorProfile: "color-profile",
    colorRendering: "color-rendering",
    crossOrigin: "crossorigin",
    dataType: "datatype",
    dominantBaseline: "dominant-baseline",
    enableBackground: "enable-background",
    fillOpacity: "fill-opacity",
    fillRule: "fill-rule",
    floodColor: "flood-color",
    floodOpacity: "flood-opacity",
    fontFamily: "font-family",
    fontSize: "font-size",
    fontSizeAdjust: "font-size-adjust",
    fontStretch: "font-stretch",
    fontStyle: "font-style",
    fontVariant: "font-variant",
    fontWeight: "font-weight",
    glyphName: "glyph-name",
    glyphOrientationHorizontal: "glyph-orientation-horizontal",
    glyphOrientationVertical: "glyph-orientation-vertical",
    hrefLang: "hreflang",
    horizAdvX: "horiz-adv-x",
    horizOriginX: "horiz-origin-x",
    horizOriginY: "horiz-origin-y",
    imageRendering: "image-rendering",
    letterSpacing: "letter-spacing",
    lightingColor: "lighting-color",
    markerEnd: "marker-end",
    markerMid: "marker-mid",
    markerStart: "marker-start",
    navDown: "nav-down",
    navDownLeft: "nav-down-left",
    navDownRight: "nav-down-right",
    navLeft: "nav-left",
    navNext: "nav-next",
    navPrev: "nav-prev",
    navRight: "nav-right",
    navUp: "nav-up",
    navUpLeft: "nav-up-left",
    navUpRight: "nav-up-right",
    onAbort: "onabort",
    onActivate: "onactivate",
    onAfterPrint: "onafterprint",
    onBeforePrint: "onbeforeprint",
    onBegin: "onbegin",
    onCancel: "oncancel",
    onCanPlay: "oncanplay",
    onCanPlayThrough: "oncanplaythrough",
    onChange: "onchange",
    onClick: "onclick",
    onClose: "onclose",
    onCopy: "oncopy",
    onCueChange: "oncuechange",
    onCut: "oncut",
    onDblClick: "ondblclick",
    onDrag: "ondrag",
    onDragEnd: "ondragend",
    onDragEnter: "ondragenter",
    onDragExit: "ondragexit",
    onDragLeave: "ondragleave",
    onDragOver: "ondragover",
    onDragStart: "ondragstart",
    onDrop: "ondrop",
    onDurationChange: "ondurationchange",
    onEmptied: "onemptied",
    onEnd: "onend",
    onEnded: "onended",
    onError: "onerror",
    onFocus: "onfocus",
    onFocusIn: "onfocusin",
    onFocusOut: "onfocusout",
    onHashChange: "onhashchange",
    onInput: "oninput",
    onInvalid: "oninvalid",
    onKeyDown: "onkeydown",
    onKeyPress: "onkeypress",
    onKeyUp: "onkeyup",
    onLoad: "onload",
    onLoadedData: "onloadeddata",
    onLoadedMetadata: "onloadedmetadata",
    onLoadStart: "onloadstart",
    onMessage: "onmessage",
    onMouseDown: "onmousedown",
    onMouseEnter: "onmouseenter",
    onMouseLeave: "onmouseleave",
    onMouseMove: "onmousemove",
    onMouseOut: "onmouseout",
    onMouseOver: "onmouseover",
    onMouseUp: "onmouseup",
    onMouseWheel: "onmousewheel",
    onOffline: "onoffline",
    onOnline: "ononline",
    onPageHide: "onpagehide",
    onPageShow: "onpageshow",
    onPaste: "onpaste",
    onPause: "onpause",
    onPlay: "onplay",
    onPlaying: "onplaying",
    onPopState: "onpopstate",
    onProgress: "onprogress",
    onRateChange: "onratechange",
    onRepeat: "onrepeat",
    onReset: "onreset",
    onResize: "onresize",
    onScroll: "onscroll",
    onSeeked: "onseeked",
    onSeeking: "onseeking",
    onSelect: "onselect",
    onShow: "onshow",
    onStalled: "onstalled",
    onStorage: "onstorage",
    onSubmit: "onsubmit",
    onSuspend: "onsuspend",
    onTimeUpdate: "ontimeupdate",
    onToggle: "ontoggle",
    onUnload: "onunload",
    onVolumeChange: "onvolumechange",
    onWaiting: "onwaiting",
    onZoom: "onzoom",
    overlinePosition: "overline-position",
    overlineThickness: "overline-thickness",
    paintOrder: "paint-order",
    panose1: "panose-1",
    pointerEvents: "pointer-events",
    referrerPolicy: "referrerpolicy",
    renderingIntent: "rendering-intent",
    shapeRendering: "shape-rendering",
    stopColor: "stop-color",
    stopOpacity: "stop-opacity",
    strikethroughPosition: "strikethrough-position",
    strikethroughThickness: "strikethrough-thickness",
    strokeDashArray: "stroke-dasharray",
    strokeDashOffset: "stroke-dashoffset",
    strokeLineCap: "stroke-linecap",
    strokeLineJoin: "stroke-linejoin",
    strokeMiterLimit: "stroke-miterlimit",
    strokeOpacity: "stroke-opacity",
    strokeWidth: "stroke-width",
    tabIndex: "tabindex",
    textAnchor: "text-anchor",
    textDecoration: "text-decoration",
    textRendering: "text-rendering",
    transformOrigin: "transform-origin",
    typeOf: "typeof",
    underlinePosition: "underline-position",
    underlineThickness: "underline-thickness",
    unicodeBidi: "unicode-bidi",
    unicodeRange: "unicode-range",
    unitsPerEm: "units-per-em",
    vAlphabetic: "v-alphabetic",
    vHanging: "v-hanging",
    vIdeographic: "v-ideographic",
    vMathematical: "v-mathematical",
    vectorEffect: "vector-effect",
    vertAdvY: "vert-adv-y",
    vertOriginX: "vert-origin-x",
    vertOriginY: "vert-origin-y",
    wordSpacing: "word-spacing",
    writingMode: "writing-mode",
    xHeight: "x-height",
    // These were camelcased in Tiny. Now lowercased in SVG 2
    playbackOrder: "playbackorder",
    timelineBegin: "timelinebegin"
  },
  properties: {
    about: ne,
    accentHeight: k,
    accumulate: null,
    additive: null,
    alignmentBaseline: null,
    alphabetic: k,
    amplitude: k,
    arabicForm: null,
    ascent: k,
    attributeName: null,
    attributeType: null,
    azimuth: k,
    bandwidth: null,
    baselineShift: null,
    baseFrequency: null,
    baseProfile: null,
    bbox: null,
    begin: null,
    bias: k,
    by: null,
    calcMode: null,
    capHeight: k,
    className: $,
    clip: null,
    clipPath: null,
    clipPathUnits: null,
    clipRule: null,
    color: null,
    colorInterpolation: null,
    colorInterpolationFilters: null,
    colorProfile: null,
    colorRendering: null,
    content: null,
    contentScriptType: null,
    contentStyleType: null,
    crossOrigin: null,
    cursor: null,
    cx: null,
    cy: null,
    d: null,
    dataType: null,
    defaultAction: null,
    descent: k,
    diffuseConstant: k,
    direction: null,
    display: null,
    dur: null,
    divisor: k,
    dominantBaseline: null,
    download: N,
    dx: null,
    dy: null,
    edgeMode: null,
    editable: null,
    elevation: k,
    enableBackground: null,
    end: null,
    event: null,
    exponent: k,
    externalResourcesRequired: null,
    fill: null,
    fillOpacity: k,
    fillRule: null,
    filter: null,
    filterRes: null,
    filterUnits: null,
    floodColor: null,
    floodOpacity: null,
    focusable: null,
    focusHighlight: null,
    fontFamily: null,
    fontSize: null,
    fontSizeAdjust: null,
    fontStretch: null,
    fontStyle: null,
    fontVariant: null,
    fontWeight: null,
    format: null,
    fr: null,
    from: null,
    fx: null,
    fy: null,
    g1: Ae,
    g2: Ae,
    glyphName: Ae,
    glyphOrientationHorizontal: null,
    glyphOrientationVertical: null,
    glyphRef: null,
    gradientTransform: null,
    gradientUnits: null,
    handler: null,
    hanging: k,
    hatchContentUnits: null,
    hatchUnits: null,
    height: null,
    href: null,
    hrefLang: null,
    horizAdvX: k,
    horizOriginX: k,
    horizOriginY: k,
    id: null,
    ideographic: k,
    imageRendering: null,
    initialVisibility: null,
    in: null,
    in2: null,
    intercept: k,
    k,
    k1: k,
    k2: k,
    k3: k,
    k4: k,
    kernelMatrix: ne,
    kernelUnitLength: null,
    keyPoints: null,
    // SEMI_COLON_SEPARATED
    keySplines: null,
    // SEMI_COLON_SEPARATED
    keyTimes: null,
    // SEMI_COLON_SEPARATED
    kerning: null,
    lang: null,
    lengthAdjust: null,
    letterSpacing: null,
    lightingColor: null,
    limitingConeAngle: k,
    local: null,
    markerEnd: null,
    markerMid: null,
    markerStart: null,
    markerHeight: null,
    markerUnits: null,
    markerWidth: null,
    mask: null,
    maskContentUnits: null,
    maskUnits: null,
    mathematical: null,
    max: null,
    media: null,
    mediaCharacterEncoding: null,
    mediaContentEncodings: null,
    mediaSize: k,
    mediaTime: null,
    method: null,
    min: null,
    mode: null,
    name: null,
    navDown: null,
    navDownLeft: null,
    navDownRight: null,
    navLeft: null,
    navNext: null,
    navPrev: null,
    navRight: null,
    navUp: null,
    navUpLeft: null,
    navUpRight: null,
    numOctaves: null,
    observer: null,
    offset: null,
    onAbort: null,
    onActivate: null,
    onAfterPrint: null,
    onBeforePrint: null,
    onBegin: null,
    onCancel: null,
    onCanPlay: null,
    onCanPlayThrough: null,
    onChange: null,
    onClick: null,
    onClose: null,
    onCopy: null,
    onCueChange: null,
    onCut: null,
    onDblClick: null,
    onDrag: null,
    onDragEnd: null,
    onDragEnter: null,
    onDragExit: null,
    onDragLeave: null,
    onDragOver: null,
    onDragStart: null,
    onDrop: null,
    onDurationChange: null,
    onEmptied: null,
    onEnd: null,
    onEnded: null,
    onError: null,
    onFocus: null,
    onFocusIn: null,
    onFocusOut: null,
    onHashChange: null,
    onInput: null,
    onInvalid: null,
    onKeyDown: null,
    onKeyPress: null,
    onKeyUp: null,
    onLoad: null,
    onLoadedData: null,
    onLoadedMetadata: null,
    onLoadStart: null,
    onMessage: null,
    onMouseDown: null,
    onMouseEnter: null,
    onMouseLeave: null,
    onMouseMove: null,
    onMouseOut: null,
    onMouseOver: null,
    onMouseUp: null,
    onMouseWheel: null,
    onOffline: null,
    onOnline: null,
    onPageHide: null,
    onPageShow: null,
    onPaste: null,
    onPause: null,
    onPlay: null,
    onPlaying: null,
    onPopState: null,
    onProgress: null,
    onRateChange: null,
    onRepeat: null,
    onReset: null,
    onResize: null,
    onScroll: null,
    onSeeked: null,
    onSeeking: null,
    onSelect: null,
    onShow: null,
    onStalled: null,
    onStorage: null,
    onSubmit: null,
    onSuspend: null,
    onTimeUpdate: null,
    onToggle: null,
    onUnload: null,
    onVolumeChange: null,
    onWaiting: null,
    onZoom: null,
    opacity: null,
    operator: null,
    order: null,
    orient: null,
    orientation: null,
    origin: null,
    overflow: null,
    overlay: null,
    overlinePosition: k,
    overlineThickness: k,
    paintOrder: null,
    panose1: null,
    path: null,
    pathLength: k,
    patternContentUnits: null,
    patternTransform: null,
    patternUnits: null,
    phase: null,
    ping: $,
    pitch: null,
    playbackOrder: null,
    pointerEvents: null,
    points: null,
    pointsAtX: k,
    pointsAtY: k,
    pointsAtZ: k,
    preserveAlpha: null,
    preserveAspectRatio: null,
    primitiveUnits: null,
    propagate: null,
    property: ne,
    r: null,
    radius: null,
    referrerPolicy: null,
    refX: null,
    refY: null,
    rel: ne,
    rev: ne,
    renderingIntent: null,
    repeatCount: null,
    repeatDur: null,
    requiredExtensions: ne,
    requiredFeatures: ne,
    requiredFonts: ne,
    requiredFormats: ne,
    resource: null,
    restart: null,
    result: null,
    rotate: null,
    rx: null,
    ry: null,
    scale: null,
    seed: null,
    shapeRendering: null,
    side: null,
    slope: null,
    snapshotTime: null,
    specularConstant: k,
    specularExponent: k,
    spreadMethod: null,
    spacing: null,
    startOffset: null,
    stdDeviation: null,
    stemh: null,
    stemv: null,
    stitchTiles: null,
    stopColor: null,
    stopOpacity: null,
    strikethroughPosition: k,
    strikethroughThickness: k,
    string: null,
    stroke: null,
    strokeDashArray: ne,
    strokeDashOffset: null,
    strokeLineCap: null,
    strokeLineJoin: null,
    strokeMiterLimit: k,
    strokeOpacity: k,
    strokeWidth: null,
    style: null,
    surfaceScale: k,
    syncBehavior: null,
    syncBehaviorDefault: null,
    syncMaster: null,
    syncTolerance: null,
    syncToleranceDefault: null,
    systemLanguage: ne,
    tabIndex: k,
    tableValues: null,
    target: null,
    targetX: k,
    targetY: k,
    textAnchor: null,
    textDecoration: null,
    textRendering: null,
    textLength: null,
    timelineBegin: null,
    title: null,
    transformBehavior: null,
    type: null,
    typeOf: ne,
    to: null,
    transform: null,
    transformOrigin: null,
    u1: null,
    u2: null,
    underlinePosition: k,
    underlineThickness: k,
    unicode: null,
    unicodeBidi: null,
    unicodeRange: null,
    unitsPerEm: k,
    values: null,
    vAlphabetic: k,
    vMathematical: k,
    vectorEffect: null,
    vHanging: k,
    vIdeographic: k,
    version: null,
    vertAdvY: k,
    vertOriginX: k,
    vertOriginY: k,
    viewBox: null,
    viewTarget: null,
    visibility: null,
    width: null,
    widths: null,
    wordSpacing: null,
    writingMode: null,
    x: null,
    x1: null,
    x2: null,
    xChannelSelector: null,
    xHeight: k,
    y: null,
    y1: null,
    y2: null,
    yChannelSelector: null,
    z: null,
    zoomAndPan: null
  },
  space: "svg",
  transform: Ot
}), Rt = ve({
  properties: {
    xLinkActuate: null,
    xLinkArcRole: null,
    xLinkHref: null,
    xLinkRole: null,
    xLinkShow: null,
    xLinkTitle: null,
    xLinkType: null
  },
  space: "xlink",
  transform(e, n) {
    return "xlink:" + n.slice(5).toLowerCase();
  }
}), Ft = ve({
  attributes: { xmlnsxlink: "xmlns:xlink" },
  properties: { xmlnsXLink: null, xmlns: null },
  space: "xmlns",
  transform: _t
}), Mt = ve({
  properties: { xmlBase: null, xmlLang: null, xmlSpace: null },
  space: "xml",
  transform(e, n) {
    return "xml:" + n.slice(3).toLowerCase();
  }
}), $r = {
  classId: "classID",
  dataType: "datatype",
  itemId: "itemID",
  strokeDashArray: "strokeDasharray",
  strokeDashOffset: "strokeDashoffset",
  strokeLineCap: "strokeLinecap",
  strokeLineJoin: "strokeLinejoin",
  strokeMiterLimit: "strokeMiterlimit",
  typeOf: "typeof",
  xLinkActuate: "xlinkActuate",
  xLinkArcRole: "xlinkArcrole",
  xLinkHref: "xlinkHref",
  xLinkRole: "xlinkRole",
  xLinkShow: "xlinkShow",
  xLinkTitle: "xlinkTitle",
  xLinkType: "xlinkType",
  xmlnsXLink: "xmlnsXlink"
}, Wr = /[A-Z]/g, Xn = /-[a-z]/g, Yr = /^data[-\w.:]+$/i;
function Xr(e, n) {
  const t = dn(n);
  let r = n, i = Z;
  if (t in e.normal)
    return e.property[e.normal[t]];
  if (t.length > 4 && t.slice(0, 4) === "data" && Yr.test(n)) {
    if (n.charAt(4) === "-") {
      const l = n.slice(5).replace(Xn, Kr);
      r = "data" + l.charAt(0).toUpperCase() + l.slice(1);
    } else {
      const l = n.slice(4);
      if (!Xn.test(l)) {
        let o = l.replace(Wr, Qr);
        o.charAt(0) !== "-" && (o = "-" + o), n = "data" + o;
      }
    }
    i = Tn;
  }
  return new i(r, n);
}
function Qr(e) {
  return "-" + e.toLowerCase();
}
function Kr(e) {
  return e.charAt(1).toUpperCase();
}
const Gr = Nt([Dt, Vr, Rt, Ft, Mt], "html"), An = Nt([Dt, qr, Rt, Ft, Mt], "svg");
function Jr(e) {
  return e.join(" ").trim();
}
function Bt(e) {
  return e && e.__esModule && Object.prototype.hasOwnProperty.call(e, "default") ? e.default : e;
}
var Ie = {}, nn, Qn;
function Zr() {
  if (Qn) return nn;
  Qn = 1;
  var e = /\/\*[^*]*\*+([^/*][^*]*\*+)*\//g, n = /\n/g, t = /^\s*/, r = /^(\*?[-#/*\\\w]+(\[[0-9a-z_-]+\])?)\s*/, i = /^:\s*/, l = /^((?:'(?:\\'|.)*?'|"(?:\\"|.)*?"|\([^)]*?\)|[^};])+)/, o = /^[;\s]*/, a = /^\s+|\s+$/g, c = `
`, u = "/", s = "*", f = "", d = "comment", p = "declaration";
  function w(I, x) {
    if (typeof I != "string")
      throw new TypeError("First argument must be a string");
    if (!I) return [];
    x = x || {};
    var z = 1, E = 1;
    function j(P) {
      var S = P.match(n);
      S && (z += S.length);
      var B = P.lastIndexOf(c);
      E = ~B ? P.length - B : E + P.length;
    }
    function U() {
      var P = { line: z, column: E };
      return function(S) {
        return S.position = new y(P), R(), S;
      };
    }
    function y(P) {
      this.start = P, this.end = { line: z, column: E }, this.source = x.source;
    }
    y.prototype.content = I;
    function O(P) {
      var S = new Error(
        x.source + ":" + z + ":" + E + ": " + P
      );
      if (S.reason = P, S.filename = x.source, S.line = z, S.column = E, S.source = I, !x.silent) throw S;
    }
    function V(P) {
      var S = P.exec(I);
      if (S) {
        var B = S[0];
        return j(B), I = I.slice(B.length), S;
      }
    }
    function R() {
      V(t);
    }
    function M(P) {
      var S;
      for (P = P || []; S = A(); )
        S !== !1 && P.push(S);
      return P;
    }
    function A() {
      var P = U();
      if (!(u != I.charAt(0) || s != I.charAt(1))) {
        for (var S = 2; f != I.charAt(S) && (s != I.charAt(S) || u != I.charAt(S + 1)); )
          ++S;
        if (S += 2, f === I.charAt(S - 1))
          return O("End of comment missing");
        var B = I.slice(2, S - 2);
        return E += 2, j(B), I = I.slice(S), E += 2, P({
          type: d,
          comment: B
        });
      }
    }
    function T() {
      var P = U(), S = V(r);
      if (S) {
        if (A(), !V(i)) return O("property missing ':'");
        var B = V(l), X = P({
          type: p,
          property: C(S[0].replace(e, f)),
          value: B ? C(B[0].replace(e, f)) : f
        });
        return V(o), X;
      }
    }
    function q() {
      var P = [];
      M(P);
      for (var S; S = T(); )
        S !== !1 && (P.push(S), M(P));
      return P;
    }
    return R(), q();
  }
  function C(I) {
    return I ? I.replace(a, f) : f;
  }
  return nn = w, nn;
}
var Kn;
function ei() {
  if (Kn) return Ie;
  Kn = 1;
  var e = Ie && Ie.__importDefault || function(r) {
    return r && r.__esModule ? r : { default: r };
  };
  Object.defineProperty(Ie, "__esModule", { value: !0 }), Ie.default = t;
  const n = e(Zr());
  function t(r, i) {
    let l = null;
    if (!r || typeof r != "string")
      return l;
    const o = (0, n.default)(r), a = typeof i == "function";
    return o.forEach((c) => {
      if (c.type !== "declaration")
        return;
      const { property: u, value: s } = c;
      a ? i(u, s, c) : s && (l = l || {}, l[u] = s);
    }), l;
  }
  return Ie;
}
var Oe = {}, Gn;
function ni() {
  if (Gn) return Oe;
  Gn = 1, Object.defineProperty(Oe, "__esModule", { value: !0 }), Oe.camelCase = void 0;
  var e = /^--[a-zA-Z0-9_-]+$/, n = /-([a-z])/g, t = /^[^-]+$/, r = /^-(webkit|moz|ms|o|khtml)-/, i = /^-(ms)-/, l = function(u) {
    return !u || t.test(u) || e.test(u);
  }, o = function(u, s) {
    return s.toUpperCase();
  }, a = function(u, s) {
    return "".concat(s, "-");
  }, c = function(u, s) {
    return s === void 0 && (s = {}), l(u) ? u : (u = u.toLowerCase(), s.reactCompat ? u = u.replace(i, a) : u = u.replace(r, a), u.replace(n, o));
  };
  return Oe.camelCase = c, Oe;
}
var _e, Jn;
function ti() {
  if (Jn) return _e;
  Jn = 1;
  var e = _e && _e.__importDefault || function(i) {
    return i && i.__esModule ? i : { default: i };
  }, n = e(ei()), t = ni();
  function r(i, l) {
    var o = {};
    return !i || typeof i != "string" || (0, n.default)(i, function(a, c) {
      a && c && (o[(0, t.camelCase)(a, l)] = c);
    }), o;
  }
  return r.default = r, _e = r, _e;
}
var ri = ti();
const ii = /* @__PURE__ */ Bt(ri), jt = Ht("end"), Pn = Ht("start");
function Ht(e) {
  return n;
  function n(t) {
    const r = t && t.position && t.position[e] || {};
    if (typeof r.line == "number" && r.line > 0 && typeof r.column == "number" && r.column > 0)
      return {
        line: r.line,
        column: r.column,
        offset: typeof r.offset == "number" && r.offset > -1 ? r.offset : void 0
      };
  }
}
function li(e) {
  const n = Pn(e), t = jt(e);
  if (n && t)
    return { start: n, end: t };
}
function Me(e) {
  return !e || typeof e != "object" ? "" : "position" in e || "type" in e ? Zn(e.position) : "start" in e || "end" in e ? Zn(e) : "line" in e || "column" in e ? xn(e) : "";
}
function xn(e) {
  return et(e && e.line) + ":" + et(e && e.column);
}
function Zn(e) {
  return xn(e && e.start) + "-" + xn(e && e.end);
}
function et(e) {
  return e && typeof e == "number" ? e : 1;
}
class K extends Error {
  /**
   * Create a message for `reason`.
   *
   * > 🪦 **Note**: also has obsolete signatures.
   *
   * @overload
   * @param {string} reason
   * @param {Options | null | undefined} [options]
   * @returns
   *
   * @overload
   * @param {string} reason
   * @param {Node | NodeLike | null | undefined} parent
   * @param {string | null | undefined} [origin]
   * @returns
   *
   * @overload
   * @param {string} reason
   * @param {Point | Position | null | undefined} place
   * @param {string | null | undefined} [origin]
   * @returns
   *
   * @overload
   * @param {string} reason
   * @param {string | null | undefined} [origin]
   * @returns
   *
   * @overload
   * @param {Error | VFileMessage} cause
   * @param {Node | NodeLike | null | undefined} parent
   * @param {string | null | undefined} [origin]
   * @returns
   *
   * @overload
   * @param {Error | VFileMessage} cause
   * @param {Point | Position | null | undefined} place
   * @param {string | null | undefined} [origin]
   * @returns
   *
   * @overload
   * @param {Error | VFileMessage} cause
   * @param {string | null | undefined} [origin]
   * @returns
   *
   * @param {Error | VFileMessage | string} causeOrReason
   *   Reason for message, should use markdown.
   * @param {Node | NodeLike | Options | Point | Position | string | null | undefined} [optionsOrParentOrPlace]
   *   Configuration (optional).
   * @param {string | null | undefined} [origin]
   *   Place in code where the message originates (example:
   *   `'my-package:my-rule'` or `'my-rule'`).
   * @returns
   *   Instance of `VFileMessage`.
   */
  // eslint-disable-next-line complexity
  constructor(n, t, r) {
    super(), typeof t == "string" && (r = t, t = void 0);
    let i = "", l = {}, o = !1;
    if (t && ("line" in t && "column" in t ? l = { place: t } : "start" in t && "end" in t ? l = { place: t } : "type" in t ? l = {
      ancestors: [t],
      place: t.position
    } : l = { ...t }), typeof n == "string" ? i = n : !l.cause && n && (o = !0, i = n.message, l.cause = n), !l.ruleId && !l.source && typeof r == "string") {
      const c = r.indexOf(":");
      c === -1 ? l.ruleId = r : (l.source = r.slice(0, c), l.ruleId = r.slice(c + 1));
    }
    if (!l.place && l.ancestors && l.ancestors) {
      const c = l.ancestors[l.ancestors.length - 1];
      c && (l.place = c.position);
    }
    const a = l.place && "start" in l.place ? l.place.start : l.place;
    this.ancestors = l.ancestors || void 0, this.cause = l.cause || void 0, this.column = a ? a.column : void 0, this.fatal = void 0, this.file = "", this.message = i, this.line = a ? a.line : void 0, this.name = Me(l.place) || "1:1", this.place = l.place || void 0, this.reason = this.message, this.ruleId = l.ruleId || void 0, this.source = l.source || void 0, this.stack = o && l.cause && typeof l.cause.stack == "string" ? l.cause.stack : "", this.actual = void 0, this.expected = void 0, this.note = void 0, this.url = void 0;
  }
}
K.prototype.file = "";
K.prototype.name = "";
K.prototype.reason = "";
K.prototype.message = "";
K.prototype.stack = "";
K.prototype.column = void 0;
K.prototype.line = void 0;
K.prototype.ancestors = void 0;
K.prototype.cause = void 0;
K.prototype.fatal = void 0;
K.prototype.place = void 0;
K.prototype.ruleId = void 0;
K.prototype.source = void 0;
const vn = {}.hasOwnProperty, oi = /* @__PURE__ */ new Map(), ai = /[A-Z]/g, ui = /* @__PURE__ */ new Set(["table", "tbody", "thead", "tfoot", "tr"]), si = /* @__PURE__ */ new Set(["td", "th"]), Ut = "https://github.com/syntax-tree/hast-util-to-jsx-runtime";
function ci(e, n) {
  if (!n || n.Fragment === void 0)
    throw new TypeError("Expected `Fragment` in options");
  const t = n.filePath || void 0;
  let r;
  if (n.development) {
    if (typeof n.jsxDEV != "function")
      throw new TypeError(
        "Expected `jsxDEV` in options when `development: true`"
      );
    r = xi(t, n.jsxDEV);
  } else {
    if (typeof n.jsx != "function")
      throw new TypeError("Expected `jsx` in production options");
    if (typeof n.jsxs != "function")
      throw new TypeError("Expected `jsxs` in production options");
    r = yi(t, n.jsx, n.jsxs);
  }
  const i = {
    Fragment: n.Fragment,
    ancestors: [],
    components: n.components || {},
    create: r,
    elementAttributeNameCase: n.elementAttributeNameCase || "react",
    evaluater: n.createEvaluater ? n.createEvaluater() : void 0,
    filePath: t,
    ignoreInvalidStyle: n.ignoreInvalidStyle || !1,
    passKeys: n.passKeys !== !1,
    passNode: n.passNode || !1,
    schema: n.space === "svg" ? An : Gr,
    stylePropertyNameCase: n.stylePropertyNameCase || "dom",
    tableCellAlignToStyle: n.tableCellAlignToStyle !== !1
  }, l = Vt(i, e, void 0);
  return l && typeof l != "string" ? l : i.create(
    e,
    i.Fragment,
    { children: l || void 0 },
    void 0
  );
}
function Vt(e, n, t) {
  if (n.type === "element")
    return pi(e, n, t);
  if (n.type === "mdxFlowExpression" || n.type === "mdxTextExpression")
    return fi(e, n);
  if (n.type === "mdxJsxFlowElement" || n.type === "mdxJsxTextElement")
    return mi(e, n, t);
  if (n.type === "mdxjsEsm")
    return hi(e, n);
  if (n.type === "root")
    return di(e, n, t);
  if (n.type === "text")
    return gi(e, n);
}
function pi(e, n, t) {
  const r = e.schema;
  let i = r;
  n.tagName.toLowerCase() === "svg" && r.space === "html" && (i = An, e.schema = i), e.ancestors.push(n);
  const l = $t(e, n.tagName, !1), o = ki(e, n);
  let a = Ln(e, n);
  return ui.has(n.tagName) && (a = a.filter(function(c) {
    return typeof c == "string" ? !Hr(c) : !0;
  })), qt(e, o, l, n), zn(o, a), e.ancestors.pop(), e.schema = r, e.create(n, l, o, t);
}
function fi(e, n) {
  if (n.data && n.data.estree && e.evaluater) {
    const r = n.data.estree.body[0];
    return r.type, /** @type {Child | undefined} */
    e.evaluater.evaluateExpression(r.expression);
  }
  He(e, n.position);
}
function hi(e, n) {
  if (n.data && n.data.estree && e.evaluater)
    return (
      /** @type {Child | undefined} */
      e.evaluater.evaluateProgram(n.data.estree)
    );
  He(e, n.position);
}
function mi(e, n, t) {
  const r = e.schema;
  let i = r;
  n.name === "svg" && r.space === "html" && (i = An, e.schema = i), e.ancestors.push(n);
  const l = n.name === null ? e.Fragment : $t(e, n.name, !0), o = bi(e, n), a = Ln(e, n);
  return qt(e, o, l, n), zn(o, a), e.ancestors.pop(), e.schema = r, e.create(n, l, o, t);
}
function di(e, n, t) {
  const r = {};
  return zn(r, Ln(e, n)), e.create(n, e.Fragment, r, t);
}
function gi(e, n) {
  return n.value;
}
function qt(e, n, t, r) {
  typeof t != "string" && t !== e.Fragment && e.passNode && (n.node = r);
}
function zn(e, n) {
  if (n.length > 0) {
    const t = n.length > 1 ? n : n[0];
    t && (e.children = t);
  }
}
function yi(e, n, t) {
  return r;
  function r(i, l, o, a) {
    const u = Array.isArray(o.children) ? t : n;
    return a ? u(l, o, a) : u(l, o);
  }
}
function xi(e, n) {
  return t;
  function t(r, i, l, o) {
    const a = Array.isArray(l.children), c = Pn(r);
    return n(
      i,
      l,
      o,
      a,
      {
        columnNumber: c ? c.column - 1 : void 0,
        fileName: e,
        lineNumber: c ? c.line : void 0
      },
      void 0
    );
  }
}
function ki(e, n) {
  const t = {};
  let r, i;
  for (i in n.properties)
    if (i !== "children" && vn.call(n.properties, i)) {
      const l = wi(e, i, n.properties[i]);
      if (l) {
        const [o, a] = l;
        e.tableCellAlignToStyle && o === "align" && typeof a == "string" && si.has(n.tagName) ? r = a : t[o] = a;
      }
    }
  if (r) {
    const l = (
      /** @type {Style} */
      t.style || (t.style = {})
    );
    l[e.stylePropertyNameCase === "css" ? "text-align" : "textAlign"] = r;
  }
  return t;
}
function bi(e, n) {
  const t = {};
  for (const r of n.attributes)
    if (r.type === "mdxJsxExpressionAttribute")
      if (r.data && r.data.estree && e.evaluater) {
        const l = r.data.estree.body[0];
        l.type;
        const o = l.expression;
        o.type;
        const a = o.properties[0];
        a.type, Object.assign(
          t,
          e.evaluater.evaluateExpression(a.argument)
        );
      } else
        He(e, n.position);
    else {
      const i = r.name;
      let l;
      if (r.value && typeof r.value == "object")
        if (r.value.data && r.value.data.estree && e.evaluater) {
          const a = r.value.data.estree.body[0];
          a.type, l = e.evaluater.evaluateExpression(a.expression);
        } else
          He(e, n.position);
      else
        l = r.value === null ? !0 : r.value;
      t[i] = /** @type {Props[keyof Props]} */
      l;
    }
  return t;
}
function Ln(e, n) {
  const t = [];
  let r = -1;
  const i = e.passKeys ? /* @__PURE__ */ new Map() : oi;
  for (; ++r < n.children.length; ) {
    const l = n.children[r];
    let o;
    if (e.passKeys) {
      const c = l.type === "element" ? l.tagName : l.type === "mdxJsxFlowElement" || l.type === "mdxJsxTextElement" ? l.name : void 0;
      if (c) {
        const u = i.get(c) || 0;
        o = c + "-" + u, i.set(c, u + 1);
      }
    }
    const a = Vt(e, l, o);
    a !== void 0 && t.push(a);
  }
  return t;
}
function wi(e, n, t) {
  const r = Xr(e.schema, n);
  if (!(t == null || typeof t == "number" && Number.isNaN(t))) {
    if (Array.isArray(t) && (t = r.commaSeparated ? Rr(t) : Jr(t)), r.property === "style") {
      let i = typeof t == "object" ? t : Si(e, String(t));
      return e.stylePropertyNameCase === "css" && (i = Ci(i)), ["style", i];
    }
    return [
      e.elementAttributeNameCase === "react" && r.space ? $r[r.property] || r.property : r.attribute,
      t
    ];
  }
}
function Si(e, n) {
  try {
    return ii(n, { reactCompat: !0 });
  } catch (t) {
    if (e.ignoreInvalidStyle)
      return {};
    const r = (
      /** @type {Error} */
      t
    ), i = new K("Cannot parse `style` attribute", {
      ancestors: e.ancestors,
      cause: r,
      ruleId: "style",
      source: "hast-util-to-jsx-runtime"
    });
    throw i.file = e.filePath || void 0, i.url = Ut + "#cannot-parse-style-attribute", i;
  }
}
function $t(e, n, t) {
  let r;
  if (!t)
    r = { type: "Literal", value: n };
  else if (n.includes(".")) {
    const i = n.split(".");
    let l = -1, o;
    for (; ++l < i.length; ) {
      const a = $n(i[l]) ? { type: "Identifier", name: i[l] } : { type: "Literal", value: i[l] };
      o = o ? {
        type: "MemberExpression",
        object: o,
        property: a,
        computed: !!(l && a.type === "Literal"),
        optional: !1
      } : a;
    }
    r = o;
  } else
    r = $n(n) && !/^[a-z]/.test(n) ? { type: "Identifier", name: n } : { type: "Literal", value: n };
  if (r.type === "Literal") {
    const i = (
      /** @type {string | number} */
      r.value
    );
    return vn.call(e.components, i) ? e.components[i] : i;
  }
  if (e.evaluater)
    return e.evaluater.evaluateExpression(r);
  He(e);
}
function He(e, n) {
  const t = new K(
    "Cannot handle MDX estrees without `createEvaluater`",
    {
      ancestors: e.ancestors,
      place: n,
      ruleId: "mdx-estree",
      source: "hast-util-to-jsx-runtime"
    }
  );
  throw t.file = e.filePath || void 0, t.url = Ut + "#cannot-handle-mdx-estrees-without-createevaluater", t;
}
function Ci(e) {
  const n = {};
  let t;
  for (t in e)
    vn.call(e, t) && (n[Ei(t)] = e[t]);
  return n;
}
function Ei(e) {
  let n = e.replace(ai, Ii);
  return n.slice(0, 3) === "ms-" && (n = "-" + n), n;
}
function Ii(e) {
  return "-" + e.toLowerCase();
}
const tn = {
  action: ["form"],
  cite: ["blockquote", "del", "ins", "q"],
  data: ["object"],
  formAction: ["button", "input"],
  href: ["a", "area", "base", "link"],
  icon: ["menuitem"],
  itemId: null,
  manifest: ["html"],
  ping: ["a", "area"],
  poster: ["video"],
  src: [
    "audio",
    "embed",
    "iframe",
    "img",
    "input",
    "script",
    "source",
    "track",
    "video"
  ]
}, Ti = {};
function Ai(e, n) {
  const t = Ti, r = typeof t.includeImageAlt == "boolean" ? t.includeImageAlt : !0, i = typeof t.includeHtml == "boolean" ? t.includeHtml : !0;
  return Wt(e, r, i);
}
function Wt(e, n, t) {
  if (Pi(e)) {
    if ("value" in e)
      return e.type === "html" && !t ? "" : e.value;
    if (n && "alt" in e && e.alt)
      return e.alt;
    if ("children" in e)
      return nt(e.children, n, t);
  }
  return Array.isArray(e) ? nt(e, n, t) : "";
}
function nt(e, n, t) {
  const r = [];
  let i = -1;
  for (; ++i < e.length; )
    r[i] = Wt(e[i], n, t);
  return r.join("");
}
function Pi(e) {
  return !!(e && typeof e == "object");
}
const tt = document.createElement("i");
function Nn(e) {
  const n = "&" + e + ";";
  tt.innerHTML = n;
  const t = tt.textContent;
  return (
    // @ts-expect-error: TypeScript is wrong that `textContent` on elements can
    // yield `null`.
    t.charCodeAt(t.length - 1) === 59 && e !== "semi" || t === n ? !1 : t
  );
}
function pe(e, n, t, r) {
  const i = e.length;
  let l = 0, o;
  if (n < 0 ? n = -n > i ? 0 : i + n : n = n > i ? i : n, t = t > 0 ? t : 0, r.length < 1e4)
    o = Array.from(r), o.unshift(n, t), e.splice(...o);
  else
    for (t && e.splice(n, t); l < r.length; )
      o = r.slice(l, l + 1e4), o.unshift(n, 0), e.splice(...o), l += 1e4, n += 1e4;
}
function re(e, n) {
  return e.length > 0 ? (pe(e, e.length, 0, n), e) : n;
}
const rt = {}.hasOwnProperty;
function vi(e) {
  const n = {};
  let t = -1;
  for (; ++t < e.length; )
    zi(n, e[t]);
  return n;
}
function zi(e, n) {
  let t;
  for (t in n) {
    const i = (rt.call(e, t) ? e[t] : void 0) || (e[t] = {}), l = n[t];
    let o;
    if (l)
      for (o in l) {
        rt.call(i, o) || (i[o] = []);
        const a = l[o];
        Li(
          // @ts-expect-error Looks like a list.
          i[o],
          Array.isArray(a) ? a : a ? [a] : []
        );
      }
  }
}
function Li(e, n) {
  let t = -1;
  const r = [];
  for (; ++t < n.length; )
    (n[t].add === "after" ? e : r).push(n[t]);
  pe(e, 0, 0, r);
}
function Yt(e, n) {
  const t = Number.parseInt(e, n);
  return (
    // C0 except for HT, LF, FF, CR, space.
    t < 9 || t === 11 || t > 13 && t < 32 || // Control character (DEL) of C0, and C1 controls.
    t > 126 && t < 160 || // Lone high surrogates and low surrogates.
    t > 55295 && t < 57344 || // Noncharacters.
    t > 64975 && t < 65008 || /* eslint-disable no-bitwise */
    (t & 65535) === 65535 || (t & 65535) === 65534 || /* eslint-enable no-bitwise */
    // Out of range
    t > 1114111 ? "�" : String.fromCodePoint(t)
  );
}
function Pe(e) {
  return e.replace(/[\t\n\r ]+/g, " ").replace(/^ | $/g, "").toLowerCase().toUpperCase();
}
const ce = xe(/[A-Za-z]/), te = xe(/[\dA-Za-z]/), Ni = xe(/[#-'*+\--9=?A-Z^-~]/);
function kn(e) {
  return (
    // Special whitespace codes (which have negative values), C0 and Control
    // character DEL
    e !== null && (e < 32 || e === 127)
  );
}
const bn = xe(/\d/), Di = xe(/[\dA-Fa-f]/), Oi = xe(/[!-/:-@[-`{-~]/);
function v(e) {
  return e !== null && e < -2;
}
function J(e) {
  return e !== null && (e < 0 || e === 32);
}
function _(e) {
  return e === -2 || e === -1 || e === 32;
}
const _i = xe(new RegExp("\\p{P}|\\p{S}", "u")), Ri = xe(/\s/);
function xe(e) {
  return n;
  function n(t) {
    return t !== null && t > -1 && e.test(String.fromCharCode(t));
  }
}
function ze(e) {
  const n = [];
  let t = -1, r = 0, i = 0;
  for (; ++t < e.length; ) {
    const l = e.charCodeAt(t);
    let o = "";
    if (l === 37 && te(e.charCodeAt(t + 1)) && te(e.charCodeAt(t + 2)))
      i = 2;
    else if (l < 128)
      /[!#$&-;=?-Z_a-z~]/.test(String.fromCharCode(l)) || (o = String.fromCharCode(l));
    else if (l > 55295 && l < 57344) {
      const a = e.charCodeAt(t + 1);
      l < 56320 && a > 56319 && a < 57344 ? (o = String.fromCharCode(l, a), i = 1) : o = "�";
    } else
      o = String.fromCharCode(l);
    o && (n.push(e.slice(r, t), encodeURIComponent(o)), r = t + i + 1, o = ""), i && (t += i, i = 0);
  }
  return n.join("") + e.slice(r);
}
function W(e, n, t, r) {
  const i = r ? r - 1 : Number.POSITIVE_INFINITY;
  let l = 0;
  return o;
  function o(c) {
    return _(c) ? (e.enter(t), a(c)) : n(c);
  }
  function a(c) {
    return _(c) && l++ < i ? (e.consume(c), a) : (e.exit(t), n(c));
  }
}
const Fi = {
  tokenize: Mi
};
function Mi(e) {
  const n = e.attempt(this.parser.constructs.contentInitial, r, i);
  let t;
  return n;
  function r(a) {
    if (a === null) {
      e.consume(a);
      return;
    }
    return e.enter("lineEnding"), e.consume(a), e.exit("lineEnding"), W(e, n, "linePrefix");
  }
  function i(a) {
    return e.enter("paragraph"), l(a);
  }
  function l(a) {
    const c = e.enter("chunkText", {
      contentType: "text",
      previous: t
    });
    return t && (t.next = c), t = c, o(a);
  }
  function o(a) {
    if (a === null) {
      e.exit("chunkText"), e.exit("paragraph"), e.consume(a);
      return;
    }
    return v(a) ? (e.consume(a), e.exit("chunkText"), l) : (e.consume(a), o);
  }
}
const Bi = {
  tokenize: ji
}, it = {
  tokenize: Hi
};
function ji(e) {
  const n = this, t = [];
  let r = 0, i, l, o;
  return a;
  function a(E) {
    if (r < t.length) {
      const j = t[r];
      return n.containerState = j[1], e.attempt(j[0].continuation, c, u)(E);
    }
    return u(E);
  }
  function c(E) {
    if (r++, n.containerState._closeFlow) {
      n.containerState._closeFlow = void 0, i && z();
      const j = n.events.length;
      let U = j, y;
      for (; U--; )
        if (n.events[U][0] === "exit" && n.events[U][1].type === "chunkFlow") {
          y = n.events[U][1].end;
          break;
        }
      x(r);
      let O = j;
      for (; O < n.events.length; )
        n.events[O][1].end = {
          ...y
        }, O++;
      return pe(n.events, U + 1, 0, n.events.slice(j)), n.events.length = O, u(E);
    }
    return a(E);
  }
  function u(E) {
    if (r === t.length) {
      if (!i)
        return d(E);
      if (i.currentConstruct && i.currentConstruct.concrete)
        return w(E);
      n.interrupt = !!(i.currentConstruct && !i._gfmTableDynamicInterruptHack);
    }
    return n.containerState = {}, e.check(it, s, f)(E);
  }
  function s(E) {
    return i && z(), x(r), d(E);
  }
  function f(E) {
    return n.parser.lazy[n.now().line] = r !== t.length, o = n.now().offset, w(E);
  }
  function d(E) {
    return n.containerState = {}, e.attempt(it, p, w)(E);
  }
  function p(E) {
    return r++, t.push([n.currentConstruct, n.containerState]), d(E);
  }
  function w(E) {
    if (E === null) {
      i && z(), x(0), e.consume(E);
      return;
    }
    return i = i || n.parser.flow(n.now()), e.enter("chunkFlow", {
      _tokenizer: i,
      contentType: "flow",
      previous: l
    }), C(E);
  }
  function C(E) {
    if (E === null) {
      I(e.exit("chunkFlow"), !0), x(0), e.consume(E);
      return;
    }
    return v(E) ? (e.consume(E), I(e.exit("chunkFlow")), r = 0, n.interrupt = void 0, a) : (e.consume(E), C);
  }
  function I(E, j) {
    const U = n.sliceStream(E);
    if (j && U.push(null), E.previous = l, l && (l.next = E), l = E, i.defineSkip(E.start), i.write(U), n.parser.lazy[E.start.line]) {
      let y = i.events.length;
      for (; y--; )
        if (
          // The token starts before the line ending…
          i.events[y][1].start.offset < o && // …and either is not ended yet…
          (!i.events[y][1].end || // …or ends after it.
          i.events[y][1].end.offset > o)
        )
          return;
      const O = n.events.length;
      let V = O, R, M;
      for (; V--; )
        if (n.events[V][0] === "exit" && n.events[V][1].type === "chunkFlow") {
          if (R) {
            M = n.events[V][1].end;
            break;
          }
          R = !0;
        }
      for (x(r), y = O; y < n.events.length; )
        n.events[y][1].end = {
          ...M
        }, y++;
      pe(n.events, V + 1, 0, n.events.slice(O)), n.events.length = y;
    }
  }
  function x(E) {
    let j = t.length;
    for (; j-- > E; ) {
      const U = t[j];
      n.containerState = U[1], U[0].exit.call(n, e);
    }
    t.length = E;
  }
  function z() {
    i.write([null]), l = void 0, i = void 0, n.containerState._closeFlow = void 0;
  }
}
function Hi(e, n, t) {
  return W(e, e.attempt(this.parser.constructs.document, n, t), "linePrefix", this.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4);
}
function lt(e) {
  if (e === null || J(e) || Ri(e))
    return 1;
  if (_i(e))
    return 2;
}
function Dn(e, n, t) {
  const r = [];
  let i = -1;
  for (; ++i < e.length; ) {
    const l = e[i].resolveAll;
    l && !r.includes(l) && (n = l(n, t), r.push(l));
  }
  return n;
}
const wn = {
  name: "attention",
  resolveAll: Ui,
  tokenize: Vi
};
function Ui(e, n) {
  let t = -1, r, i, l, o, a, c, u, s;
  for (; ++t < e.length; )
    if (e[t][0] === "enter" && e[t][1].type === "attentionSequence" && e[t][1]._close) {
      for (r = t; r--; )
        if (e[r][0] === "exit" && e[r][1].type === "attentionSequence" && e[r][1]._open && // If the markers are the same:
        n.sliceSerialize(e[r][1]).charCodeAt(0) === n.sliceSerialize(e[t][1]).charCodeAt(0)) {
          if ((e[r][1]._close || e[t][1]._open) && (e[t][1].end.offset - e[t][1].start.offset) % 3 && !((e[r][1].end.offset - e[r][1].start.offset + e[t][1].end.offset - e[t][1].start.offset) % 3))
            continue;
          c = e[r][1].end.offset - e[r][1].start.offset > 1 && e[t][1].end.offset - e[t][1].start.offset > 1 ? 2 : 1;
          const f = {
            ...e[r][1].end
          }, d = {
            ...e[t][1].start
          };
          ot(f, -c), ot(d, c), o = {
            type: c > 1 ? "strongSequence" : "emphasisSequence",
            start: f,
            end: {
              ...e[r][1].end
            }
          }, a = {
            type: c > 1 ? "strongSequence" : "emphasisSequence",
            start: {
              ...e[t][1].start
            },
            end: d
          }, l = {
            type: c > 1 ? "strongText" : "emphasisText",
            start: {
              ...e[r][1].end
            },
            end: {
              ...e[t][1].start
            }
          }, i = {
            type: c > 1 ? "strong" : "emphasis",
            start: {
              ...o.start
            },
            end: {
              ...a.end
            }
          }, e[r][1].end = {
            ...o.start
          }, e[t][1].start = {
            ...a.end
          }, u = [], e[r][1].end.offset - e[r][1].start.offset && (u = re(u, [["enter", e[r][1], n], ["exit", e[r][1], n]])), u = re(u, [["enter", i, n], ["enter", o, n], ["exit", o, n], ["enter", l, n]]), u = re(u, Dn(n.parser.constructs.insideSpan.null, e.slice(r + 1, t), n)), u = re(u, [["exit", l, n], ["enter", a, n], ["exit", a, n], ["exit", i, n]]), e[t][1].end.offset - e[t][1].start.offset ? (s = 2, u = re(u, [["enter", e[t][1], n], ["exit", e[t][1], n]])) : s = 0, pe(e, r - 1, t - r + 3, u), t = r + u.length - s - 2;
          break;
        }
    }
  for (t = -1; ++t < e.length; )
    e[t][1].type === "attentionSequence" && (e[t][1].type = "data");
  return e;
}
function Vi(e, n) {
  const t = this.parser.constructs.attentionMarkers.null, r = this.previous, i = lt(r);
  let l;
  return o;
  function o(c) {
    return l = c, e.enter("attentionSequence"), a(c);
  }
  function a(c) {
    if (c === l)
      return e.consume(c), a;
    const u = e.exit("attentionSequence"), s = lt(c), f = !s || s === 2 && i || t.includes(c), d = !i || i === 2 && s || t.includes(r);
    return u._open = !!(l === 42 ? f : f && (i || !d)), u._close = !!(l === 42 ? d : d && (s || !f)), n(c);
  }
}
function ot(e, n) {
  e.column += n, e.offset += n, e._bufferIndex += n;
}
const qi = {
  name: "autolink",
  tokenize: $i
};
function $i(e, n, t) {
  let r = 0;
  return i;
  function i(p) {
    return e.enter("autolink"), e.enter("autolinkMarker"), e.consume(p), e.exit("autolinkMarker"), e.enter("autolinkProtocol"), l;
  }
  function l(p) {
    return ce(p) ? (e.consume(p), o) : p === 64 ? t(p) : u(p);
  }
  function o(p) {
    return p === 43 || p === 45 || p === 46 || te(p) ? (r = 1, a(p)) : u(p);
  }
  function a(p) {
    return p === 58 ? (e.consume(p), r = 0, c) : (p === 43 || p === 45 || p === 46 || te(p)) && r++ < 32 ? (e.consume(p), a) : (r = 0, u(p));
  }
  function c(p) {
    return p === 62 ? (e.exit("autolinkProtocol"), e.enter("autolinkMarker"), e.consume(p), e.exit("autolinkMarker"), e.exit("autolink"), n) : p === null || p === 32 || p === 60 || kn(p) ? t(p) : (e.consume(p), c);
  }
  function u(p) {
    return p === 64 ? (e.consume(p), s) : Ni(p) ? (e.consume(p), u) : t(p);
  }
  function s(p) {
    return te(p) ? f(p) : t(p);
  }
  function f(p) {
    return p === 46 ? (e.consume(p), r = 0, s) : p === 62 ? (e.exit("autolinkProtocol").type = "autolinkEmail", e.enter("autolinkMarker"), e.consume(p), e.exit("autolinkMarker"), e.exit("autolink"), n) : d(p);
  }
  function d(p) {
    if ((p === 45 || te(p)) && r++ < 63) {
      const w = p === 45 ? d : f;
      return e.consume(p), w;
    }
    return t(p);
  }
}
const Ge = {
  partial: !0,
  tokenize: Wi
};
function Wi(e, n, t) {
  return r;
  function r(l) {
    return _(l) ? W(e, i, "linePrefix")(l) : i(l);
  }
  function i(l) {
    return l === null || v(l) ? n(l) : t(l);
  }
}
const Xt = {
  continuation: {
    tokenize: Xi
  },
  exit: Qi,
  name: "blockQuote",
  tokenize: Yi
};
function Yi(e, n, t) {
  const r = this;
  return i;
  function i(o) {
    if (o === 62) {
      const a = r.containerState;
      return a.open || (e.enter("blockQuote", {
        _container: !0
      }), a.open = !0), e.enter("blockQuotePrefix"), e.enter("blockQuoteMarker"), e.consume(o), e.exit("blockQuoteMarker"), l;
    }
    return t(o);
  }
  function l(o) {
    return _(o) ? (e.enter("blockQuotePrefixWhitespace"), e.consume(o), e.exit("blockQuotePrefixWhitespace"), e.exit("blockQuotePrefix"), n) : (e.exit("blockQuotePrefix"), n(o));
  }
}
function Xi(e, n, t) {
  const r = this;
  return i;
  function i(o) {
    return _(o) ? W(e, l, "linePrefix", r.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(o) : l(o);
  }
  function l(o) {
    return e.attempt(Xt, n, t)(o);
  }
}
function Qi(e) {
  e.exit("blockQuote");
}
const Qt = {
  name: "characterEscape",
  tokenize: Ki
};
function Ki(e, n, t) {
  return r;
  function r(l) {
    return e.enter("characterEscape"), e.enter("escapeMarker"), e.consume(l), e.exit("escapeMarker"), i;
  }
  function i(l) {
    return Oi(l) ? (e.enter("characterEscapeValue"), e.consume(l), e.exit("characterEscapeValue"), e.exit("characterEscape"), n) : t(l);
  }
}
const Kt = {
  name: "characterReference",
  tokenize: Gi
};
function Gi(e, n, t) {
  const r = this;
  let i = 0, l, o;
  return a;
  function a(f) {
    return e.enter("characterReference"), e.enter("characterReferenceMarker"), e.consume(f), e.exit("characterReferenceMarker"), c;
  }
  function c(f) {
    return f === 35 ? (e.enter("characterReferenceMarkerNumeric"), e.consume(f), e.exit("characterReferenceMarkerNumeric"), u) : (e.enter("characterReferenceValue"), l = 31, o = te, s(f));
  }
  function u(f) {
    return f === 88 || f === 120 ? (e.enter("characterReferenceMarkerHexadecimal"), e.consume(f), e.exit("characterReferenceMarkerHexadecimal"), e.enter("characterReferenceValue"), l = 6, o = Di, s) : (e.enter("characterReferenceValue"), l = 7, o = bn, s(f));
  }
  function s(f) {
    if (f === 59 && i) {
      const d = e.exit("characterReferenceValue");
      return o === te && !Nn(r.sliceSerialize(d)) ? t(f) : (e.enter("characterReferenceMarker"), e.consume(f), e.exit("characterReferenceMarker"), e.exit("characterReference"), n);
    }
    return o(f) && i++ < l ? (e.consume(f), s) : t(f);
  }
}
const at = {
  partial: !0,
  tokenize: Zi
}, ut = {
  concrete: !0,
  name: "codeFenced",
  tokenize: Ji
};
function Ji(e, n, t) {
  const r = this, i = {
    partial: !0,
    tokenize: U
  };
  let l = 0, o = 0, a;
  return c;
  function c(y) {
    return u(y);
  }
  function u(y) {
    const O = r.events[r.events.length - 1];
    return l = O && O[1].type === "linePrefix" ? O[2].sliceSerialize(O[1], !0).length : 0, a = y, e.enter("codeFenced"), e.enter("codeFencedFence"), e.enter("codeFencedFenceSequence"), s(y);
  }
  function s(y) {
    return y === a ? (o++, e.consume(y), s) : o < 3 ? t(y) : (e.exit("codeFencedFenceSequence"), _(y) ? W(e, f, "whitespace")(y) : f(y));
  }
  function f(y) {
    return y === null || v(y) ? (e.exit("codeFencedFence"), r.interrupt ? n(y) : e.check(at, C, j)(y)) : (e.enter("codeFencedFenceInfo"), e.enter("chunkString", {
      contentType: "string"
    }), d(y));
  }
  function d(y) {
    return y === null || v(y) ? (e.exit("chunkString"), e.exit("codeFencedFenceInfo"), f(y)) : _(y) ? (e.exit("chunkString"), e.exit("codeFencedFenceInfo"), W(e, p, "whitespace")(y)) : y === 96 && y === a ? t(y) : (e.consume(y), d);
  }
  function p(y) {
    return y === null || v(y) ? f(y) : (e.enter("codeFencedFenceMeta"), e.enter("chunkString", {
      contentType: "string"
    }), w(y));
  }
  function w(y) {
    return y === null || v(y) ? (e.exit("chunkString"), e.exit("codeFencedFenceMeta"), f(y)) : y === 96 && y === a ? t(y) : (e.consume(y), w);
  }
  function C(y) {
    return e.attempt(i, j, I)(y);
  }
  function I(y) {
    return e.enter("lineEnding"), e.consume(y), e.exit("lineEnding"), x;
  }
  function x(y) {
    return l > 0 && _(y) ? W(e, z, "linePrefix", l + 1)(y) : z(y);
  }
  function z(y) {
    return y === null || v(y) ? e.check(at, C, j)(y) : (e.enter("codeFlowValue"), E(y));
  }
  function E(y) {
    return y === null || v(y) ? (e.exit("codeFlowValue"), z(y)) : (e.consume(y), E);
  }
  function j(y) {
    return e.exit("codeFenced"), n(y);
  }
  function U(y, O, V) {
    let R = 0;
    return M;
    function M(S) {
      return y.enter("lineEnding"), y.consume(S), y.exit("lineEnding"), A;
    }
    function A(S) {
      return y.enter("codeFencedFence"), _(S) ? W(y, T, "linePrefix", r.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(S) : T(S);
    }
    function T(S) {
      return S === a ? (y.enter("codeFencedFenceSequence"), q(S)) : V(S);
    }
    function q(S) {
      return S === a ? (R++, y.consume(S), q) : R >= o ? (y.exit("codeFencedFenceSequence"), _(S) ? W(y, P, "whitespace")(S) : P(S)) : V(S);
    }
    function P(S) {
      return S === null || v(S) ? (y.exit("codeFencedFence"), O(S)) : V(S);
    }
  }
}
function Zi(e, n, t) {
  const r = this;
  return i;
  function i(o) {
    return o === null ? t(o) : (e.enter("lineEnding"), e.consume(o), e.exit("lineEnding"), l);
  }
  function l(o) {
    return r.parser.lazy[r.now().line] ? t(o) : n(o);
  }
}
const rn = {
  name: "codeIndented",
  tokenize: nl
}, el = {
  partial: !0,
  tokenize: tl
};
function nl(e, n, t) {
  const r = this;
  return i;
  function i(u) {
    return e.enter("codeIndented"), W(e, l, "linePrefix", 5)(u);
  }
  function l(u) {
    const s = r.events[r.events.length - 1];
    return s && s[1].type === "linePrefix" && s[2].sliceSerialize(s[1], !0).length >= 4 ? o(u) : t(u);
  }
  function o(u) {
    return u === null ? c(u) : v(u) ? e.attempt(el, o, c)(u) : (e.enter("codeFlowValue"), a(u));
  }
  function a(u) {
    return u === null || v(u) ? (e.exit("codeFlowValue"), o(u)) : (e.consume(u), a);
  }
  function c(u) {
    return e.exit("codeIndented"), n(u);
  }
}
function tl(e, n, t) {
  const r = this;
  return i;
  function i(o) {
    return r.parser.lazy[r.now().line] ? t(o) : v(o) ? (e.enter("lineEnding"), e.consume(o), e.exit("lineEnding"), i) : W(e, l, "linePrefix", 5)(o);
  }
  function l(o) {
    const a = r.events[r.events.length - 1];
    return a && a[1].type === "linePrefix" && a[2].sliceSerialize(a[1], !0).length >= 4 ? n(o) : v(o) ? i(o) : t(o);
  }
}
const rl = {
  name: "codeText",
  previous: ll,
  resolve: il,
  tokenize: ol
};
function il(e) {
  let n = e.length - 4, t = 3, r, i;
  if ((e[t][1].type === "lineEnding" || e[t][1].type === "space") && (e[n][1].type === "lineEnding" || e[n][1].type === "space")) {
    for (r = t; ++r < n; )
      if (e[r][1].type === "codeTextData") {
        e[t][1].type = "codeTextPadding", e[n][1].type = "codeTextPadding", t += 2, n -= 2;
        break;
      }
  }
  for (r = t - 1, n++; ++r <= n; )
    i === void 0 ? r !== n && e[r][1].type !== "lineEnding" && (i = r) : (r === n || e[r][1].type === "lineEnding") && (e[i][1].type = "codeTextData", r !== i + 2 && (e[i][1].end = e[r - 1][1].end, e.splice(i + 2, r - i - 2), n -= r - i - 2, r = i + 2), i = void 0);
  return e;
}
function ll(e) {
  return e !== 96 || this.events[this.events.length - 1][1].type === "characterEscape";
}
function ol(e, n, t) {
  let r = 0, i, l;
  return o;
  function o(f) {
    return e.enter("codeText"), e.enter("codeTextSequence"), a(f);
  }
  function a(f) {
    return f === 96 ? (e.consume(f), r++, a) : (e.exit("codeTextSequence"), c(f));
  }
  function c(f) {
    return f === null ? t(f) : f === 32 ? (e.enter("space"), e.consume(f), e.exit("space"), c) : f === 96 ? (l = e.enter("codeTextSequence"), i = 0, s(f)) : v(f) ? (e.enter("lineEnding"), e.consume(f), e.exit("lineEnding"), c) : (e.enter("codeTextData"), u(f));
  }
  function u(f) {
    return f === null || f === 32 || f === 96 || v(f) ? (e.exit("codeTextData"), c(f)) : (e.consume(f), u);
  }
  function s(f) {
    return f === 96 ? (e.consume(f), i++, s) : i === r ? (e.exit("codeTextSequence"), e.exit("codeText"), n(f)) : (l.type = "codeTextData", u(f));
  }
}
class al {
  /**
   * @param {ReadonlyArray<T> | null | undefined} [initial]
   *   Initial items (optional).
   * @returns
   *   Splice buffer.
   */
  constructor(n) {
    this.left = n ? [...n] : [], this.right = [];
  }
  /**
   * Array access;
   * does not move the cursor.
   *
   * @param {number} index
   *   Index.
   * @return {T}
   *   Item.
   */
  get(n) {
    if (n < 0 || n >= this.left.length + this.right.length)
      throw new RangeError("Cannot access index `" + n + "` in a splice buffer of size `" + (this.left.length + this.right.length) + "`");
    return n < this.left.length ? this.left[n] : this.right[this.right.length - n + this.left.length - 1];
  }
  /**
   * The length of the splice buffer, one greater than the largest index in the
   * array.
   */
  get length() {
    return this.left.length + this.right.length;
  }
  /**
   * Remove and return `list[0]`;
   * moves the cursor to `0`.
   *
   * @returns {T | undefined}
   *   Item, optional.
   */
  shift() {
    return this.setCursor(0), this.right.pop();
  }
  /**
   * Slice the buffer to get an array;
   * does not move the cursor.
   *
   * @param {number} start
   *   Start.
   * @param {number | null | undefined} [end]
   *   End (optional).
   * @returns {Array<T>}
   *   Array of items.
   */
  slice(n, t) {
    const r = t ?? Number.POSITIVE_INFINITY;
    return r < this.left.length ? this.left.slice(n, r) : n > this.left.length ? this.right.slice(this.right.length - r + this.left.length, this.right.length - n + this.left.length).reverse() : this.left.slice(n).concat(this.right.slice(this.right.length - r + this.left.length).reverse());
  }
  /**
   * Mimics the behavior of Array.prototype.splice() except for the change of
   * interface necessary to avoid segfaults when patching in very large arrays.
   *
   * This operation moves cursor is moved to `start` and results in the cursor
   * placed after any inserted items.
   *
   * @param {number} start
   *   Start;
   *   zero-based index at which to start changing the array;
   *   negative numbers count backwards from the end of the array and values
   *   that are out-of bounds are clamped to the appropriate end of the array.
   * @param {number | null | undefined} [deleteCount=0]
   *   Delete count (default: `0`);
   *   maximum number of elements to delete, starting from start.
   * @param {Array<T> | null | undefined} [items=[]]
   *   Items to include in place of the deleted items (default: `[]`).
   * @return {Array<T>}
   *   Any removed items.
   */
  splice(n, t, r) {
    const i = t || 0;
    this.setCursor(Math.trunc(n));
    const l = this.right.splice(this.right.length - i, Number.POSITIVE_INFINITY);
    return r && Re(this.left, r), l.reverse();
  }
  /**
   * Remove and return the highest-numbered item in the array, so
   * `list[list.length - 1]`;
   * Moves the cursor to `length`.
   *
   * @returns {T | undefined}
   *   Item, optional.
   */
  pop() {
    return this.setCursor(Number.POSITIVE_INFINITY), this.left.pop();
  }
  /**
   * Inserts a single item to the high-numbered side of the array;
   * moves the cursor to `length`.
   *
   * @param {T} item
   *   Item.
   * @returns {undefined}
   *   Nothing.
   */
  push(n) {
    this.setCursor(Number.POSITIVE_INFINITY), this.left.push(n);
  }
  /**
   * Inserts many items to the high-numbered side of the array.
   * Moves the cursor to `length`.
   *
   * @param {Array<T>} items
   *   Items.
   * @returns {undefined}
   *   Nothing.
   */
  pushMany(n) {
    this.setCursor(Number.POSITIVE_INFINITY), Re(this.left, n);
  }
  /**
   * Inserts a single item to the low-numbered side of the array;
   * Moves the cursor to `0`.
   *
   * @param {T} item
   *   Item.
   * @returns {undefined}
   *   Nothing.
   */
  unshift(n) {
    this.setCursor(0), this.right.push(n);
  }
  /**
   * Inserts many items to the low-numbered side of the array;
   * moves the cursor to `0`.
   *
   * @param {Array<T>} items
   *   Items.
   * @returns {undefined}
   *   Nothing.
   */
  unshiftMany(n) {
    this.setCursor(0), Re(this.right, n.reverse());
  }
  /**
   * Move the cursor to a specific position in the array. Requires
   * time proportional to the distance moved.
   *
   * If `n < 0`, the cursor will end up at the beginning.
   * If `n > length`, the cursor will end up at the end.
   *
   * @param {number} n
   *   Position.
   * @return {undefined}
   *   Nothing.
   */
  setCursor(n) {
    if (!(n === this.left.length || n > this.left.length && this.right.length === 0 || n < 0 && this.left.length === 0))
      if (n < this.left.length) {
        const t = this.left.splice(n, Number.POSITIVE_INFINITY);
        Re(this.right, t.reverse());
      } else {
        const t = this.right.splice(this.left.length + this.right.length - n, Number.POSITIVE_INFINITY);
        Re(this.left, t.reverse());
      }
  }
}
function Re(e, n) {
  let t = 0;
  if (n.length < 1e4)
    e.push(...n);
  else
    for (; t < n.length; )
      e.push(...n.slice(t, t + 1e4)), t += 1e4;
}
function Gt(e) {
  const n = {};
  let t = -1, r, i, l, o, a, c, u;
  const s = new al(e);
  for (; ++t < s.length; ) {
    for (; t in n; )
      t = n[t];
    if (r = s.get(t), t && r[1].type === "chunkFlow" && s.get(t - 1)[1].type === "listItemPrefix" && (c = r[1]._tokenizer.events, l = 0, l < c.length && c[l][1].type === "lineEndingBlank" && (l += 2), l < c.length && c[l][1].type === "content"))
      for (; ++l < c.length && c[l][1].type !== "content"; )
        c[l][1].type === "chunkText" && (c[l][1]._isInFirstContentOfListItem = !0, l++);
    if (r[0] === "enter")
      r[1].contentType && (Object.assign(n, ul(s, t)), t = n[t], u = !0);
    else if (r[1]._container) {
      for (l = t, i = void 0; l--; )
        if (o = s.get(l), o[1].type === "lineEnding" || o[1].type === "lineEndingBlank")
          o[0] === "enter" && (i && (s.get(i)[1].type = "lineEndingBlank"), o[1].type = "lineEnding", i = l);
        else if (!(o[1].type === "linePrefix" || o[1].type === "listItemIndent")) break;
      i && (r[1].end = {
        ...s.get(i)[1].start
      }, a = s.slice(i, t), a.unshift(r), s.splice(i, t - i + 1, a));
    }
  }
  return pe(e, 0, Number.POSITIVE_INFINITY, s.slice(0)), !u;
}
function ul(e, n) {
  const t = e.get(n)[1], r = e.get(n)[2];
  let i = n - 1;
  const l = [];
  let o = t._tokenizer;
  o || (o = r.parser[t.contentType](t.start), t._contentTypeTextTrailing && (o._contentTypeTextTrailing = !0));
  const a = o.events, c = [], u = {};
  let s, f, d = -1, p = t, w = 0, C = 0;
  const I = [C];
  for (; p; ) {
    for (; e.get(++i)[1] !== p; )
      ;
    l.push(i), p._tokenizer || (s = r.sliceStream(p), p.next || s.push(null), f && o.defineSkip(p.start), p._isInFirstContentOfListItem && (o._gfmTasklistFirstContentOfListItem = !0), o.write(s), p._isInFirstContentOfListItem && (o._gfmTasklistFirstContentOfListItem = void 0)), f = p, p = p.next;
  }
  for (p = t; ++d < a.length; )
    // Find a void token that includes a break.
    a[d][0] === "exit" && a[d - 1][0] === "enter" && a[d][1].type === a[d - 1][1].type && a[d][1].start.line !== a[d][1].end.line && (C = d + 1, I.push(C), p._tokenizer = void 0, p.previous = void 0, p = p.next);
  for (o.events = [], p ? (p._tokenizer = void 0, p.previous = void 0) : I.pop(), d = I.length; d--; ) {
    const x = a.slice(I[d], I[d + 1]), z = l.pop();
    c.push([z, z + x.length - 1]), e.splice(z, 2, x);
  }
  for (c.reverse(), d = -1; ++d < c.length; )
    u[w + c[d][0]] = w + c[d][1], w += c[d][1] - c[d][0] - 1;
  return u;
}
const sl = {
  resolve: pl,
  tokenize: fl
}, cl = {
  partial: !0,
  tokenize: hl
};
function pl(e) {
  return Gt(e), e;
}
function fl(e, n) {
  let t;
  return r;
  function r(a) {
    return e.enter("content"), t = e.enter("chunkContent", {
      contentType: "content"
    }), i(a);
  }
  function i(a) {
    return a === null ? l(a) : v(a) ? e.check(cl, o, l)(a) : (e.consume(a), i);
  }
  function l(a) {
    return e.exit("chunkContent"), e.exit("content"), n(a);
  }
  function o(a) {
    return e.consume(a), e.exit("chunkContent"), t.next = e.enter("chunkContent", {
      contentType: "content",
      previous: t
    }), t = t.next, i;
  }
}
function hl(e, n, t) {
  const r = this;
  return i;
  function i(o) {
    return e.exit("chunkContent"), e.enter("lineEnding"), e.consume(o), e.exit("lineEnding"), W(e, l, "linePrefix");
  }
  function l(o) {
    if (o === null || v(o))
      return t(o);
    const a = r.events[r.events.length - 1];
    return !r.parser.constructs.disable.null.includes("codeIndented") && a && a[1].type === "linePrefix" && a[2].sliceSerialize(a[1], !0).length >= 4 ? n(o) : e.interrupt(r.parser.constructs.flow, t, n)(o);
  }
}
function Jt(e, n, t, r, i, l, o, a, c) {
  const u = c || Number.POSITIVE_INFINITY;
  let s = 0;
  return f;
  function f(x) {
    return x === 60 ? (e.enter(r), e.enter(i), e.enter(l), e.consume(x), e.exit(l), d) : x === null || x === 32 || x === 41 || kn(x) ? t(x) : (e.enter(r), e.enter(o), e.enter(a), e.enter("chunkString", {
      contentType: "string"
    }), C(x));
  }
  function d(x) {
    return x === 62 ? (e.enter(l), e.consume(x), e.exit(l), e.exit(i), e.exit(r), n) : (e.enter(a), e.enter("chunkString", {
      contentType: "string"
    }), p(x));
  }
  function p(x) {
    return x === 62 ? (e.exit("chunkString"), e.exit(a), d(x)) : x === null || x === 60 || v(x) ? t(x) : (e.consume(x), x === 92 ? w : p);
  }
  function w(x) {
    return x === 60 || x === 62 || x === 92 ? (e.consume(x), p) : p(x);
  }
  function C(x) {
    return !s && (x === null || x === 41 || J(x)) ? (e.exit("chunkString"), e.exit(a), e.exit(o), e.exit(r), n(x)) : s < u && x === 40 ? (e.consume(x), s++, C) : x === 41 ? (e.consume(x), s--, C) : x === null || x === 32 || x === 40 || kn(x) ? t(x) : (e.consume(x), x === 92 ? I : C);
  }
  function I(x) {
    return x === 40 || x === 41 || x === 92 ? (e.consume(x), C) : C(x);
  }
}
function Zt(e, n, t, r, i, l) {
  const o = this;
  let a = 0, c;
  return u;
  function u(p) {
    return e.enter(r), e.enter(i), e.consume(p), e.exit(i), e.enter(l), s;
  }
  function s(p) {
    return a > 999 || p === null || p === 91 || p === 93 && !c || // To do: remove in the future once we’ve switched from
    // `micromark-extension-footnote` to `micromark-extension-gfm-footnote`,
    // which doesn’t need this.
    // Hidden footnotes hook.
    /* c8 ignore next 3 */
    p === 94 && !a && "_hiddenFootnoteSupport" in o.parser.constructs ? t(p) : p === 93 ? (e.exit(l), e.enter(i), e.consume(p), e.exit(i), e.exit(r), n) : v(p) ? (e.enter("lineEnding"), e.consume(p), e.exit("lineEnding"), s) : (e.enter("chunkString", {
      contentType: "string"
    }), f(p));
  }
  function f(p) {
    return p === null || p === 91 || p === 93 || v(p) || a++ > 999 ? (e.exit("chunkString"), s(p)) : (e.consume(p), c || (c = !_(p)), p === 92 ? d : f);
  }
  function d(p) {
    return p === 91 || p === 92 || p === 93 ? (e.consume(p), a++, f) : f(p);
  }
}
function er(e, n, t, r, i, l) {
  let o;
  return a;
  function a(d) {
    return d === 34 || d === 39 || d === 40 ? (e.enter(r), e.enter(i), e.consume(d), e.exit(i), o = d === 40 ? 41 : d, c) : t(d);
  }
  function c(d) {
    return d === o ? (e.enter(i), e.consume(d), e.exit(i), e.exit(r), n) : (e.enter(l), u(d));
  }
  function u(d) {
    return d === o ? (e.exit(l), c(o)) : d === null ? t(d) : v(d) ? (e.enter("lineEnding"), e.consume(d), e.exit("lineEnding"), W(e, u, "linePrefix")) : (e.enter("chunkString", {
      contentType: "string"
    }), s(d));
  }
  function s(d) {
    return d === o || d === null || v(d) ? (e.exit("chunkString"), u(d)) : (e.consume(d), d === 92 ? f : s);
  }
  function f(d) {
    return d === o || d === 92 ? (e.consume(d), s) : s(d);
  }
}
function Be(e, n) {
  let t;
  return r;
  function r(i) {
    return v(i) ? (e.enter("lineEnding"), e.consume(i), e.exit("lineEnding"), t = !0, r) : _(i) ? W(e, r, t ? "linePrefix" : "lineSuffix")(i) : n(i);
  }
}
const ml = {
  name: "definition",
  tokenize: gl
}, dl = {
  partial: !0,
  tokenize: yl
};
function gl(e, n, t) {
  const r = this;
  let i;
  return l;
  function l(p) {
    return e.enter("definition"), o(p);
  }
  function o(p) {
    return Zt.call(
      r,
      e,
      a,
      // Note: we don’t need to reset the way `markdown-rs` does.
      t,
      "definitionLabel",
      "definitionLabelMarker",
      "definitionLabelString"
    )(p);
  }
  function a(p) {
    return i = Pe(r.sliceSerialize(r.events[r.events.length - 1][1]).slice(1, -1)), p === 58 ? (e.enter("definitionMarker"), e.consume(p), e.exit("definitionMarker"), c) : t(p);
  }
  function c(p) {
    return J(p) ? Be(e, u)(p) : u(p);
  }
  function u(p) {
    return Jt(
      e,
      s,
      // Note: we don’t need to reset the way `markdown-rs` does.
      t,
      "definitionDestination",
      "definitionDestinationLiteral",
      "definitionDestinationLiteralMarker",
      "definitionDestinationRaw",
      "definitionDestinationString"
    )(p);
  }
  function s(p) {
    return e.attempt(dl, f, f)(p);
  }
  function f(p) {
    return _(p) ? W(e, d, "whitespace")(p) : d(p);
  }
  function d(p) {
    return p === null || v(p) ? (e.exit("definition"), r.parser.defined.push(i), n(p)) : t(p);
  }
}
function yl(e, n, t) {
  return r;
  function r(a) {
    return J(a) ? Be(e, i)(a) : t(a);
  }
  function i(a) {
    return er(e, l, t, "definitionTitle", "definitionTitleMarker", "definitionTitleString")(a);
  }
  function l(a) {
    return _(a) ? W(e, o, "whitespace")(a) : o(a);
  }
  function o(a) {
    return a === null || v(a) ? n(a) : t(a);
  }
}
const xl = {
  name: "hardBreakEscape",
  tokenize: kl
};
function kl(e, n, t) {
  return r;
  function r(l) {
    return e.enter("hardBreakEscape"), e.consume(l), i;
  }
  function i(l) {
    return v(l) ? (e.exit("hardBreakEscape"), n(l)) : t(l);
  }
}
const bl = {
  name: "headingAtx",
  resolve: wl,
  tokenize: Sl
};
function wl(e, n) {
  let t = e.length - 2, r = 3, i, l;
  return e[r][1].type === "whitespace" && (r += 2), t - 2 > r && e[t][1].type === "whitespace" && (t -= 2), e[t][1].type === "atxHeadingSequence" && (r === t - 1 || t - 4 > r && e[t - 2][1].type === "whitespace") && (t -= r + 1 === t ? 2 : 4), t > r && (i = {
    type: "atxHeadingText",
    start: e[r][1].start,
    end: e[t][1].end
  }, l = {
    type: "chunkText",
    start: e[r][1].start,
    end: e[t][1].end,
    contentType: "text"
  }, pe(e, r, t - r + 1, [["enter", i, n], ["enter", l, n], ["exit", l, n], ["exit", i, n]])), e;
}
function Sl(e, n, t) {
  let r = 0;
  return i;
  function i(s) {
    return e.enter("atxHeading"), l(s);
  }
  function l(s) {
    return e.enter("atxHeadingSequence"), o(s);
  }
  function o(s) {
    return s === 35 && r++ < 6 ? (e.consume(s), o) : s === null || J(s) ? (e.exit("atxHeadingSequence"), a(s)) : t(s);
  }
  function a(s) {
    return s === 35 ? (e.enter("atxHeadingSequence"), c(s)) : s === null || v(s) ? (e.exit("atxHeading"), n(s)) : _(s) ? W(e, a, "whitespace")(s) : (e.enter("atxHeadingText"), u(s));
  }
  function c(s) {
    return s === 35 ? (e.consume(s), c) : (e.exit("atxHeadingSequence"), a(s));
  }
  function u(s) {
    return s === null || s === 35 || J(s) ? (e.exit("atxHeadingText"), a(s)) : (e.consume(s), u);
  }
}
const Cl = [
  "address",
  "article",
  "aside",
  "base",
  "basefont",
  "blockquote",
  "body",
  "caption",
  "center",
  "col",
  "colgroup",
  "dd",
  "details",
  "dialog",
  "dir",
  "div",
  "dl",
  "dt",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "frame",
  "frameset",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "head",
  "header",
  "hr",
  "html",
  "iframe",
  "legend",
  "li",
  "link",
  "main",
  "menu",
  "menuitem",
  "nav",
  "noframes",
  "ol",
  "optgroup",
  "option",
  "p",
  "param",
  "search",
  "section",
  "summary",
  "table",
  "tbody",
  "td",
  "tfoot",
  "th",
  "thead",
  "title",
  "tr",
  "track",
  "ul"
], st = ["pre", "script", "style", "textarea"], El = {
  concrete: !0,
  name: "htmlFlow",
  resolveTo: Al,
  tokenize: Pl
}, Il = {
  partial: !0,
  tokenize: zl
}, Tl = {
  partial: !0,
  tokenize: vl
};
function Al(e) {
  let n = e.length;
  for (; n-- && !(e[n][0] === "enter" && e[n][1].type === "htmlFlow"); )
    ;
  return n > 1 && e[n - 2][1].type === "linePrefix" && (e[n][1].start = e[n - 2][1].start, e[n + 1][1].start = e[n - 2][1].start, e.splice(n - 2, 2)), e;
}
function Pl(e, n, t) {
  const r = this;
  let i, l, o, a, c;
  return u;
  function u(m) {
    return s(m);
  }
  function s(m) {
    return e.enter("htmlFlow"), e.enter("htmlFlowData"), e.consume(m), f;
  }
  function f(m) {
    return m === 33 ? (e.consume(m), d) : m === 47 ? (e.consume(m), l = !0, C) : m === 63 ? (e.consume(m), i = 3, r.interrupt ? n : h) : ce(m) ? (e.consume(m), o = String.fromCharCode(m), I) : t(m);
  }
  function d(m) {
    return m === 45 ? (e.consume(m), i = 2, p) : m === 91 ? (e.consume(m), i = 5, a = 0, w) : ce(m) ? (e.consume(m), i = 4, r.interrupt ? n : h) : t(m);
  }
  function p(m) {
    return m === 45 ? (e.consume(m), r.interrupt ? n : h) : t(m);
  }
  function w(m) {
    const oe = "CDATA[";
    return m === oe.charCodeAt(a++) ? (e.consume(m), a === oe.length ? r.interrupt ? n : T : w) : t(m);
  }
  function C(m) {
    return ce(m) ? (e.consume(m), o = String.fromCharCode(m), I) : t(m);
  }
  function I(m) {
    if (m === null || m === 47 || m === 62 || J(m)) {
      const oe = m === 47, ke = o.toLowerCase();
      return !oe && !l && st.includes(ke) ? (i = 1, r.interrupt ? n(m) : T(m)) : Cl.includes(o.toLowerCase()) ? (i = 6, oe ? (e.consume(m), x) : r.interrupt ? n(m) : T(m)) : (i = 7, r.interrupt && !r.parser.lazy[r.now().line] ? t(m) : l ? z(m) : E(m));
    }
    return m === 45 || te(m) ? (e.consume(m), o += String.fromCharCode(m), I) : t(m);
  }
  function x(m) {
    return m === 62 ? (e.consume(m), r.interrupt ? n : T) : t(m);
  }
  function z(m) {
    return _(m) ? (e.consume(m), z) : M(m);
  }
  function E(m) {
    return m === 47 ? (e.consume(m), M) : m === 58 || m === 95 || ce(m) ? (e.consume(m), j) : _(m) ? (e.consume(m), E) : M(m);
  }
  function j(m) {
    return m === 45 || m === 46 || m === 58 || m === 95 || te(m) ? (e.consume(m), j) : U(m);
  }
  function U(m) {
    return m === 61 ? (e.consume(m), y) : _(m) ? (e.consume(m), U) : E(m);
  }
  function y(m) {
    return m === null || m === 60 || m === 61 || m === 62 || m === 96 ? t(m) : m === 34 || m === 39 ? (e.consume(m), c = m, O) : _(m) ? (e.consume(m), y) : V(m);
  }
  function O(m) {
    return m === c ? (e.consume(m), c = null, R) : m === null || v(m) ? t(m) : (e.consume(m), O);
  }
  function V(m) {
    return m === null || m === 34 || m === 39 || m === 47 || m === 60 || m === 61 || m === 62 || m === 96 || J(m) ? U(m) : (e.consume(m), V);
  }
  function R(m) {
    return m === 47 || m === 62 || _(m) ? E(m) : t(m);
  }
  function M(m) {
    return m === 62 ? (e.consume(m), A) : t(m);
  }
  function A(m) {
    return m === null || v(m) ? T(m) : _(m) ? (e.consume(m), A) : t(m);
  }
  function T(m) {
    return m === 45 && i === 2 ? (e.consume(m), B) : m === 60 && i === 1 ? (e.consume(m), X) : m === 62 && i === 4 ? (e.consume(m), le) : m === 63 && i === 3 ? (e.consume(m), h) : m === 93 && i === 5 ? (e.consume(m), fe) : v(m) && (i === 6 || i === 7) ? (e.exit("htmlFlowData"), e.check(Il, he, q)(m)) : m === null || v(m) ? (e.exit("htmlFlowData"), q(m)) : (e.consume(m), T);
  }
  function q(m) {
    return e.check(Tl, P, he)(m);
  }
  function P(m) {
    return e.enter("lineEnding"), e.consume(m), e.exit("lineEnding"), S;
  }
  function S(m) {
    return m === null || v(m) ? q(m) : (e.enter("htmlFlowData"), T(m));
  }
  function B(m) {
    return m === 45 ? (e.consume(m), h) : T(m);
  }
  function X(m) {
    return m === 47 ? (e.consume(m), o = "", ie) : T(m);
  }
  function ie(m) {
    if (m === 62) {
      const oe = o.toLowerCase();
      return st.includes(oe) ? (e.consume(m), le) : T(m);
    }
    return ce(m) && o.length < 8 ? (e.consume(m), o += String.fromCharCode(m), ie) : T(m);
  }
  function fe(m) {
    return m === 93 ? (e.consume(m), h) : T(m);
  }
  function h(m) {
    return m === 62 ? (e.consume(m), le) : m === 45 && i === 2 ? (e.consume(m), h) : T(m);
  }
  function le(m) {
    return m === null || v(m) ? (e.exit("htmlFlowData"), he(m)) : (e.consume(m), le);
  }
  function he(m) {
    return e.exit("htmlFlow"), n(m);
  }
}
function vl(e, n, t) {
  const r = this;
  return i;
  function i(o) {
    return v(o) ? (e.enter("lineEnding"), e.consume(o), e.exit("lineEnding"), l) : t(o);
  }
  function l(o) {
    return r.parser.lazy[r.now().line] ? t(o) : n(o);
  }
}
function zl(e, n, t) {
  return r;
  function r(i) {
    return e.enter("lineEnding"), e.consume(i), e.exit("lineEnding"), e.attempt(Ge, n, t);
  }
}
const Ll = {
  name: "htmlText",
  tokenize: Nl
};
function Nl(e, n, t) {
  const r = this;
  let i, l, o;
  return a;
  function a(h) {
    return e.enter("htmlText"), e.enter("htmlTextData"), e.consume(h), c;
  }
  function c(h) {
    return h === 33 ? (e.consume(h), u) : h === 47 ? (e.consume(h), U) : h === 63 ? (e.consume(h), E) : ce(h) ? (e.consume(h), V) : t(h);
  }
  function u(h) {
    return h === 45 ? (e.consume(h), s) : h === 91 ? (e.consume(h), l = 0, w) : ce(h) ? (e.consume(h), z) : t(h);
  }
  function s(h) {
    return h === 45 ? (e.consume(h), p) : t(h);
  }
  function f(h) {
    return h === null ? t(h) : h === 45 ? (e.consume(h), d) : v(h) ? (o = f, X(h)) : (e.consume(h), f);
  }
  function d(h) {
    return h === 45 ? (e.consume(h), p) : f(h);
  }
  function p(h) {
    return h === 62 ? B(h) : h === 45 ? d(h) : f(h);
  }
  function w(h) {
    const le = "CDATA[";
    return h === le.charCodeAt(l++) ? (e.consume(h), l === le.length ? C : w) : t(h);
  }
  function C(h) {
    return h === null ? t(h) : h === 93 ? (e.consume(h), I) : v(h) ? (o = C, X(h)) : (e.consume(h), C);
  }
  function I(h) {
    return h === 93 ? (e.consume(h), x) : C(h);
  }
  function x(h) {
    return h === 62 ? B(h) : h === 93 ? (e.consume(h), x) : C(h);
  }
  function z(h) {
    return h === null || h === 62 ? B(h) : v(h) ? (o = z, X(h)) : (e.consume(h), z);
  }
  function E(h) {
    return h === null ? t(h) : h === 63 ? (e.consume(h), j) : v(h) ? (o = E, X(h)) : (e.consume(h), E);
  }
  function j(h) {
    return h === 62 ? B(h) : E(h);
  }
  function U(h) {
    return ce(h) ? (e.consume(h), y) : t(h);
  }
  function y(h) {
    return h === 45 || te(h) ? (e.consume(h), y) : O(h);
  }
  function O(h) {
    return v(h) ? (o = O, X(h)) : _(h) ? (e.consume(h), O) : B(h);
  }
  function V(h) {
    return h === 45 || te(h) ? (e.consume(h), V) : h === 47 || h === 62 || J(h) ? R(h) : t(h);
  }
  function R(h) {
    return h === 47 ? (e.consume(h), B) : h === 58 || h === 95 || ce(h) ? (e.consume(h), M) : v(h) ? (o = R, X(h)) : _(h) ? (e.consume(h), R) : B(h);
  }
  function M(h) {
    return h === 45 || h === 46 || h === 58 || h === 95 || te(h) ? (e.consume(h), M) : A(h);
  }
  function A(h) {
    return h === 61 ? (e.consume(h), T) : v(h) ? (o = A, X(h)) : _(h) ? (e.consume(h), A) : R(h);
  }
  function T(h) {
    return h === null || h === 60 || h === 61 || h === 62 || h === 96 ? t(h) : h === 34 || h === 39 ? (e.consume(h), i = h, q) : v(h) ? (o = T, X(h)) : _(h) ? (e.consume(h), T) : (e.consume(h), P);
  }
  function q(h) {
    return h === i ? (e.consume(h), i = void 0, S) : h === null ? t(h) : v(h) ? (o = q, X(h)) : (e.consume(h), q);
  }
  function P(h) {
    return h === null || h === 34 || h === 39 || h === 60 || h === 61 || h === 96 ? t(h) : h === 47 || h === 62 || J(h) ? R(h) : (e.consume(h), P);
  }
  function S(h) {
    return h === 47 || h === 62 || J(h) ? R(h) : t(h);
  }
  function B(h) {
    return h === 62 ? (e.consume(h), e.exit("htmlTextData"), e.exit("htmlText"), n) : t(h);
  }
  function X(h) {
    return e.exit("htmlTextData"), e.enter("lineEnding"), e.consume(h), e.exit("lineEnding"), ie;
  }
  function ie(h) {
    return _(h) ? W(e, fe, "linePrefix", r.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(h) : fe(h);
  }
  function fe(h) {
    return e.enter("htmlTextData"), o(h);
  }
}
const On = {
  name: "labelEnd",
  resolveAll: Rl,
  resolveTo: Fl,
  tokenize: Ml
}, Dl = {
  tokenize: Bl
}, Ol = {
  tokenize: jl
}, _l = {
  tokenize: Hl
};
function Rl(e) {
  let n = -1;
  const t = [];
  for (; ++n < e.length; ) {
    const r = e[n][1];
    if (t.push(e[n]), r.type === "labelImage" || r.type === "labelLink" || r.type === "labelEnd") {
      const i = r.type === "labelImage" ? 4 : 2;
      r.type = "data", n += i;
    }
  }
  return e.length !== t.length && pe(e, 0, e.length, t), e;
}
function Fl(e, n) {
  let t = e.length, r = 0, i, l, o, a;
  for (; t--; )
    if (i = e[t][1], l) {
      if (i.type === "link" || i.type === "labelLink" && i._inactive)
        break;
      e[t][0] === "enter" && i.type === "labelLink" && (i._inactive = !0);
    } else if (o) {
      if (e[t][0] === "enter" && (i.type === "labelImage" || i.type === "labelLink") && !i._balanced && (l = t, i.type !== "labelLink")) {
        r = 2;
        break;
      }
    } else i.type === "labelEnd" && (o = t);
  const c = {
    type: e[l][1].type === "labelLink" ? "link" : "image",
    start: {
      ...e[l][1].start
    },
    end: {
      ...e[e.length - 1][1].end
    }
  }, u = {
    type: "label",
    start: {
      ...e[l][1].start
    },
    end: {
      ...e[o][1].end
    }
  }, s = {
    type: "labelText",
    start: {
      ...e[l + r + 2][1].end
    },
    end: {
      ...e[o - 2][1].start
    }
  };
  return a = [["enter", c, n], ["enter", u, n]], a = re(a, e.slice(l + 1, l + r + 3)), a = re(a, [["enter", s, n]]), a = re(a, Dn(n.parser.constructs.insideSpan.null, e.slice(l + r + 4, o - 3), n)), a = re(a, [["exit", s, n], e[o - 2], e[o - 1], ["exit", u, n]]), a = re(a, e.slice(o + 1)), a = re(a, [["exit", c, n]]), pe(e, l, e.length, a), e;
}
function Ml(e, n, t) {
  const r = this;
  let i = r.events.length, l, o;
  for (; i--; )
    if ((r.events[i][1].type === "labelImage" || r.events[i][1].type === "labelLink") && !r.events[i][1]._balanced) {
      l = r.events[i][1];
      break;
    }
  return a;
  function a(d) {
    return l ? l._inactive ? f(d) : (o = r.parser.defined.includes(Pe(r.sliceSerialize({
      start: l.end,
      end: r.now()
    }))), e.enter("labelEnd"), e.enter("labelMarker"), e.consume(d), e.exit("labelMarker"), e.exit("labelEnd"), c) : t(d);
  }
  function c(d) {
    return d === 40 ? e.attempt(Dl, s, o ? s : f)(d) : d === 91 ? e.attempt(Ol, s, o ? u : f)(d) : o ? s(d) : f(d);
  }
  function u(d) {
    return e.attempt(_l, s, f)(d);
  }
  function s(d) {
    return n(d);
  }
  function f(d) {
    return l._balanced = !0, t(d);
  }
}
function Bl(e, n, t) {
  return r;
  function r(f) {
    return e.enter("resource"), e.enter("resourceMarker"), e.consume(f), e.exit("resourceMarker"), i;
  }
  function i(f) {
    return J(f) ? Be(e, l)(f) : l(f);
  }
  function l(f) {
    return f === 41 ? s(f) : Jt(e, o, a, "resourceDestination", "resourceDestinationLiteral", "resourceDestinationLiteralMarker", "resourceDestinationRaw", "resourceDestinationString", 32)(f);
  }
  function o(f) {
    return J(f) ? Be(e, c)(f) : s(f);
  }
  function a(f) {
    return t(f);
  }
  function c(f) {
    return f === 34 || f === 39 || f === 40 ? er(e, u, t, "resourceTitle", "resourceTitleMarker", "resourceTitleString")(f) : s(f);
  }
  function u(f) {
    return J(f) ? Be(e, s)(f) : s(f);
  }
  function s(f) {
    return f === 41 ? (e.enter("resourceMarker"), e.consume(f), e.exit("resourceMarker"), e.exit("resource"), n) : t(f);
  }
}
function jl(e, n, t) {
  const r = this;
  return i;
  function i(a) {
    return Zt.call(r, e, l, o, "reference", "referenceMarker", "referenceString")(a);
  }
  function l(a) {
    return r.parser.defined.includes(Pe(r.sliceSerialize(r.events[r.events.length - 1][1]).slice(1, -1))) ? n(a) : t(a);
  }
  function o(a) {
    return t(a);
  }
}
function Hl(e, n, t) {
  return r;
  function r(l) {
    return e.enter("reference"), e.enter("referenceMarker"), e.consume(l), e.exit("referenceMarker"), i;
  }
  function i(l) {
    return l === 93 ? (e.enter("referenceMarker"), e.consume(l), e.exit("referenceMarker"), e.exit("reference"), n) : t(l);
  }
}
const Ul = {
  name: "labelStartImage",
  resolveAll: On.resolveAll,
  tokenize: Vl
};
function Vl(e, n, t) {
  const r = this;
  return i;
  function i(a) {
    return e.enter("labelImage"), e.enter("labelImageMarker"), e.consume(a), e.exit("labelImageMarker"), l;
  }
  function l(a) {
    return a === 91 ? (e.enter("labelMarker"), e.consume(a), e.exit("labelMarker"), e.exit("labelImage"), o) : t(a);
  }
  function o(a) {
    return a === 94 && "_hiddenFootnoteSupport" in r.parser.constructs ? t(a) : n(a);
  }
}
const ql = {
  name: "labelStartLink",
  resolveAll: On.resolveAll,
  tokenize: $l
};
function $l(e, n, t) {
  const r = this;
  return i;
  function i(o) {
    return e.enter("labelLink"), e.enter("labelMarker"), e.consume(o), e.exit("labelMarker"), e.exit("labelLink"), l;
  }
  function l(o) {
    return o === 94 && "_hiddenFootnoteSupport" in r.parser.constructs ? t(o) : n(o);
  }
}
const ln = {
  name: "lineEnding",
  tokenize: Wl
};
function Wl(e, n) {
  return t;
  function t(r) {
    return e.enter("lineEnding"), e.consume(r), e.exit("lineEnding"), W(e, n, "linePrefix");
  }
}
const Xe = {
  name: "thematicBreak",
  tokenize: Yl
};
function Yl(e, n, t) {
  let r = 0, i;
  return l;
  function l(u) {
    return e.enter("thematicBreak"), o(u);
  }
  function o(u) {
    return i = u, a(u);
  }
  function a(u) {
    return u === i ? (e.enter("thematicBreakSequence"), c(u)) : r >= 3 && (u === null || v(u)) ? (e.exit("thematicBreak"), n(u)) : t(u);
  }
  function c(u) {
    return u === i ? (e.consume(u), r++, c) : (e.exit("thematicBreakSequence"), _(u) ? W(e, a, "whitespace")(u) : a(u));
  }
}
const G = {
  continuation: {
    tokenize: Gl
  },
  exit: Zl,
  name: "list",
  tokenize: Kl
}, Xl = {
  partial: !0,
  tokenize: eo
}, Ql = {
  partial: !0,
  tokenize: Jl
};
function Kl(e, n, t) {
  const r = this, i = r.events[r.events.length - 1];
  let l = i && i[1].type === "linePrefix" ? i[2].sliceSerialize(i[1], !0).length : 0, o = 0;
  return a;
  function a(p) {
    const w = r.containerState.type || (p === 42 || p === 43 || p === 45 ? "listUnordered" : "listOrdered");
    if (w === "listUnordered" ? !r.containerState.marker || p === r.containerState.marker : bn(p)) {
      if (r.containerState.type || (r.containerState.type = w, e.enter(w, {
        _container: !0
      })), w === "listUnordered")
        return e.enter("listItemPrefix"), p === 42 || p === 45 ? e.check(Xe, t, u)(p) : u(p);
      if (!r.interrupt || p === 49)
        return e.enter("listItemPrefix"), e.enter("listItemValue"), c(p);
    }
    return t(p);
  }
  function c(p) {
    return bn(p) && ++o < 10 ? (e.consume(p), c) : (!r.interrupt || o < 2) && (r.containerState.marker ? p === r.containerState.marker : p === 41 || p === 46) ? (e.exit("listItemValue"), u(p)) : t(p);
  }
  function u(p) {
    return e.enter("listItemMarker"), e.consume(p), e.exit("listItemMarker"), r.containerState.marker = r.containerState.marker || p, e.check(
      Ge,
      // Can’t be empty when interrupting.
      r.interrupt ? t : s,
      e.attempt(Xl, d, f)
    );
  }
  function s(p) {
    return r.containerState.initialBlankLine = !0, l++, d(p);
  }
  function f(p) {
    return _(p) ? (e.enter("listItemPrefixWhitespace"), e.consume(p), e.exit("listItemPrefixWhitespace"), d) : t(p);
  }
  function d(p) {
    return r.containerState.size = l + r.sliceSerialize(e.exit("listItemPrefix"), !0).length, n(p);
  }
}
function Gl(e, n, t) {
  const r = this;
  return r.containerState._closeFlow = void 0, e.check(Ge, i, l);
  function i(a) {
    return r.containerState.furtherBlankLines = r.containerState.furtherBlankLines || r.containerState.initialBlankLine, W(e, n, "listItemIndent", r.containerState.size + 1)(a);
  }
  function l(a) {
    return r.containerState.furtherBlankLines || !_(a) ? (r.containerState.furtherBlankLines = void 0, r.containerState.initialBlankLine = void 0, o(a)) : (r.containerState.furtherBlankLines = void 0, r.containerState.initialBlankLine = void 0, e.attempt(Ql, n, o)(a));
  }
  function o(a) {
    return r.containerState._closeFlow = !0, r.interrupt = void 0, W(e, e.attempt(G, n, t), "linePrefix", r.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 4)(a);
  }
}
function Jl(e, n, t) {
  const r = this;
  return W(e, i, "listItemIndent", r.containerState.size + 1);
  function i(l) {
    const o = r.events[r.events.length - 1];
    return o && o[1].type === "listItemIndent" && o[2].sliceSerialize(o[1], !0).length === r.containerState.size ? n(l) : t(l);
  }
}
function Zl(e) {
  e.exit(this.containerState.type);
}
function eo(e, n, t) {
  const r = this;
  return W(e, i, "listItemPrefixWhitespace", r.parser.constructs.disable.null.includes("codeIndented") ? void 0 : 5);
  function i(l) {
    const o = r.events[r.events.length - 1];
    return !_(l) && o && o[1].type === "listItemPrefixWhitespace" ? n(l) : t(l);
  }
}
const ct = {
  name: "setextUnderline",
  resolveTo: no,
  tokenize: to
};
function no(e, n) {
  let t = e.length, r, i, l;
  for (; t--; )
    if (e[t][0] === "enter") {
      if (e[t][1].type === "content") {
        r = t;
        break;
      }
      e[t][1].type === "paragraph" && (i = t);
    } else
      e[t][1].type === "content" && e.splice(t, 1), !l && e[t][1].type === "definition" && (l = t);
  const o = {
    type: "setextHeading",
    start: {
      ...e[r][1].start
    },
    end: {
      ...e[e.length - 1][1].end
    }
  };
  return e[i][1].type = "setextHeadingText", l ? (e.splice(i, 0, ["enter", o, n]), e.splice(l + 1, 0, ["exit", e[r][1], n]), e[r][1].end = {
    ...e[l][1].end
  }) : e[r][1] = o, e.push(["exit", o, n]), e;
}
function to(e, n, t) {
  const r = this;
  let i;
  return l;
  function l(u) {
    let s = r.events.length, f;
    for (; s--; )
      if (r.events[s][1].type !== "lineEnding" && r.events[s][1].type !== "linePrefix" && r.events[s][1].type !== "content") {
        f = r.events[s][1].type === "paragraph";
        break;
      }
    return !r.parser.lazy[r.now().line] && (r.interrupt || f) ? (e.enter("setextHeadingLine"), i = u, o(u)) : t(u);
  }
  function o(u) {
    return e.enter("setextHeadingLineSequence"), a(u);
  }
  function a(u) {
    return u === i ? (e.consume(u), a) : (e.exit("setextHeadingLineSequence"), _(u) ? W(e, c, "lineSuffix")(u) : c(u));
  }
  function c(u) {
    return u === null || v(u) ? (e.exit("setextHeadingLine"), n(u)) : t(u);
  }
}
const ro = {
  tokenize: io
};
function io(e) {
  const n = this, t = e.attempt(
    // Try to parse a blank line.
    Ge,
    r,
    // Try to parse initial flow (essentially, only code).
    e.attempt(this.parser.constructs.flowInitial, i, W(e, e.attempt(this.parser.constructs.flow, i, e.attempt(sl, i)), "linePrefix"))
  );
  return t;
  function r(l) {
    if (l === null) {
      e.consume(l);
      return;
    }
    return e.enter("lineEndingBlank"), e.consume(l), e.exit("lineEndingBlank"), n.currentConstruct = void 0, t;
  }
  function i(l) {
    if (l === null) {
      e.consume(l);
      return;
    }
    return e.enter("lineEnding"), e.consume(l), e.exit("lineEnding"), n.currentConstruct = void 0, t;
  }
}
const lo = {
  resolveAll: tr()
}, oo = nr("string"), ao = nr("text");
function nr(e) {
  return {
    resolveAll: tr(e === "text" ? uo : void 0),
    tokenize: n
  };
  function n(t) {
    const r = this, i = this.parser.constructs[e], l = t.attempt(i, o, a);
    return o;
    function o(s) {
      return u(s) ? l(s) : a(s);
    }
    function a(s) {
      if (s === null) {
        t.consume(s);
        return;
      }
      return t.enter("data"), t.consume(s), c;
    }
    function c(s) {
      return u(s) ? (t.exit("data"), l(s)) : (t.consume(s), c);
    }
    function u(s) {
      if (s === null)
        return !0;
      const f = i[s];
      let d = -1;
      if (f)
        for (; ++d < f.length; ) {
          const p = f[d];
          if (!p.previous || p.previous.call(r, r.previous))
            return !0;
        }
      return !1;
    }
  }
}
function tr(e) {
  return n;
  function n(t, r) {
    let i = -1, l;
    for (; ++i <= t.length; )
      l === void 0 ? t[i] && t[i][1].type === "data" && (l = i, i++) : (!t[i] || t[i][1].type !== "data") && (i !== l + 2 && (t[l][1].end = t[i - 1][1].end, t.splice(l + 2, i - l - 2), i = l + 2), l = void 0);
    return e ? e(t, r) : t;
  }
}
function uo(e, n) {
  let t = 0;
  for (; ++t <= e.length; )
    if ((t === e.length || e[t][1].type === "lineEnding") && e[t - 1][1].type === "data") {
      const r = e[t - 1][1], i = n.sliceStream(r);
      let l = i.length, o = -1, a = 0, c;
      for (; l--; ) {
        const u = i[l];
        if (typeof u == "string") {
          for (o = u.length; u.charCodeAt(o - 1) === 32; )
            a++, o--;
          if (o) break;
          o = -1;
        } else if (u === -2)
          c = !0, a++;
        else if (u !== -1) {
          l++;
          break;
        }
      }
      if (n._contentTypeTextTrailing && t === e.length && (a = 0), a) {
        const u = {
          type: t === e.length || c || a < 2 ? "lineSuffix" : "hardBreakTrailing",
          start: {
            _bufferIndex: l ? o : r.start._bufferIndex + o,
            _index: r.start._index + l,
            line: r.end.line,
            column: r.end.column - a,
            offset: r.end.offset - a
          },
          end: {
            ...r.end
          }
        };
        r.end = {
          ...u.start
        }, r.start.offset === r.end.offset ? Object.assign(r, u) : (e.splice(t, 0, ["enter", u, n], ["exit", u, n]), t += 2);
      }
      t++;
    }
  return e;
}
const so = {
  42: G,
  43: G,
  45: G,
  48: G,
  49: G,
  50: G,
  51: G,
  52: G,
  53: G,
  54: G,
  55: G,
  56: G,
  57: G,
  62: Xt
}, co = {
  91: ml
}, po = {
  [-2]: rn,
  [-1]: rn,
  32: rn
}, fo = {
  35: bl,
  42: Xe,
  45: [ct, Xe],
  60: El,
  61: ct,
  95: Xe,
  96: ut,
  126: ut
}, ho = {
  38: Kt,
  92: Qt
}, mo = {
  [-5]: ln,
  [-4]: ln,
  [-3]: ln,
  33: Ul,
  38: Kt,
  42: wn,
  60: [qi, Ll],
  91: ql,
  92: [xl, Qt],
  93: On,
  95: wn,
  96: rl
}, go = {
  null: [wn, lo]
}, yo = {
  null: [42, 95]
}, xo = {
  null: []
}, ko = /* @__PURE__ */ Object.freeze(/* @__PURE__ */ Object.defineProperty({
  __proto__: null,
  attentionMarkers: yo,
  contentInitial: co,
  disable: xo,
  document: so,
  flow: fo,
  flowInitial: po,
  insideSpan: go,
  string: ho,
  text: mo
}, Symbol.toStringTag, { value: "Module" }));
function bo(e, n, t) {
  let r = {
    _bufferIndex: -1,
    _index: 0,
    line: t && t.line || 1,
    column: t && t.column || 1,
    offset: t && t.offset || 0
  };
  const i = {}, l = [];
  let o = [], a = [];
  const c = {
    attempt: O(U),
    check: O(y),
    consume: z,
    enter: E,
    exit: j,
    interrupt: O(y, {
      interrupt: !0
    })
  }, u = {
    code: null,
    containerState: {},
    defineSkip: C,
    events: [],
    now: w,
    parser: e,
    previous: null,
    sliceSerialize: d,
    sliceStream: p,
    write: f
  };
  let s = n.tokenize.call(u, c);
  return n.resolveAll && l.push(n), u;
  function f(A) {
    return o = re(o, A), I(), o[o.length - 1] !== null ? [] : (V(n, 0), u.events = Dn(l, u.events, u), u.events);
  }
  function d(A, T) {
    return So(p(A), T);
  }
  function p(A) {
    return wo(o, A);
  }
  function w() {
    const {
      _bufferIndex: A,
      _index: T,
      line: q,
      column: P,
      offset: S
    } = r;
    return {
      _bufferIndex: A,
      _index: T,
      line: q,
      column: P,
      offset: S
    };
  }
  function C(A) {
    i[A.line] = A.column, M();
  }
  function I() {
    let A;
    for (; r._index < o.length; ) {
      const T = o[r._index];
      if (typeof T == "string")
        for (A = r._index, r._bufferIndex < 0 && (r._bufferIndex = 0); r._index === A && r._bufferIndex < T.length; )
          x(T.charCodeAt(r._bufferIndex));
      else
        x(T);
    }
  }
  function x(A) {
    s = s(A);
  }
  function z(A) {
    v(A) ? (r.line++, r.column = 1, r.offset += A === -3 ? 2 : 1, M()) : A !== -1 && (r.column++, r.offset++), r._bufferIndex < 0 ? r._index++ : (r._bufferIndex++, r._bufferIndex === // Points w/ non-negative `_bufferIndex` reference
    // strings.
    /** @type {string} */
    o[r._index].length && (r._bufferIndex = -1, r._index++)), u.previous = A;
  }
  function E(A, T) {
    const q = T || {};
    return q.type = A, q.start = w(), u.events.push(["enter", q, u]), a.push(q), q;
  }
  function j(A) {
    const T = a.pop();
    return T.end = w(), u.events.push(["exit", T, u]), T;
  }
  function U(A, T) {
    V(A, T.from);
  }
  function y(A, T) {
    T.restore();
  }
  function O(A, T) {
    return q;
    function q(P, S, B) {
      let X, ie, fe, h;
      return Array.isArray(P) ? (
        /* c8 ignore next 1 */
        he(P)
      ) : "tokenize" in P ? (
        // Looks like a construct.
        he([
          /** @type {Construct} */
          P
        ])
      ) : le(P);
      function le(Q) {
        return Le;
        function Le(ge) {
          const Se = ge !== null && Q[ge], Ce = ge !== null && Q.null, qe = [
            // To do: add more extension tests.
            /* c8 ignore next 2 */
            ...Array.isArray(Se) ? Se : Se ? [Se] : [],
            ...Array.isArray(Ce) ? Ce : Ce ? [Ce] : []
          ];
          return he(qe)(ge);
        }
      }
      function he(Q) {
        return X = Q, ie = 0, Q.length === 0 ? B : m(Q[ie]);
      }
      function m(Q) {
        return Le;
        function Le(ge) {
          return h = R(), fe = Q, Q.partial || (u.currentConstruct = Q), Q.name && u.parser.constructs.disable.null.includes(Q.name) ? ke() : Q.tokenize.call(
            // If we do have fields, create an object w/ `context` as its
            // prototype.
            // This allows a “live binding”, which is needed for `interrupt`.
            T ? Object.assign(Object.create(u), T) : u,
            c,
            oe,
            ke
          )(ge);
        }
      }
      function oe(Q) {
        return A(fe, h), S;
      }
      function ke(Q) {
        return h.restore(), ++ie < X.length ? m(X[ie]) : B;
      }
    }
  }
  function V(A, T) {
    A.resolveAll && !l.includes(A) && l.push(A), A.resolve && pe(u.events, T, u.events.length - T, A.resolve(u.events.slice(T), u)), A.resolveTo && (u.events = A.resolveTo(u.events, u));
  }
  function R() {
    const A = w(), T = u.previous, q = u.currentConstruct, P = u.events.length, S = Array.from(a);
    return {
      from: P,
      restore: B
    };
    function B() {
      r = A, u.previous = T, u.currentConstruct = q, u.events.length = P, a = S, M();
    }
  }
  function M() {
    r.line in i && r.column < 2 && (r.column = i[r.line], r.offset += i[r.line] - 1);
  }
}
function wo(e, n) {
  const t = n.start._index, r = n.start._bufferIndex, i = n.end._index, l = n.end._bufferIndex;
  let o;
  if (t === i)
    o = [e[t].slice(r, l)];
  else {
    if (o = e.slice(t, i), r > -1) {
      const a = o[0];
      typeof a == "string" ? o[0] = a.slice(r) : o.shift();
    }
    l > 0 && o.push(e[i].slice(0, l));
  }
  return o;
}
function So(e, n) {
  let t = -1;
  const r = [];
  let i;
  for (; ++t < e.length; ) {
    const l = e[t];
    let o;
    if (typeof l == "string")
      o = l;
    else switch (l) {
      case -5: {
        o = "\r";
        break;
      }
      case -4: {
        o = `
`;
        break;
      }
      case -3: {
        o = `\r
`;
        break;
      }
      case -2: {
        o = n ? " " : "	";
        break;
      }
      case -1: {
        if (!n && i) continue;
        o = " ";
        break;
      }
      default:
        o = String.fromCharCode(l);
    }
    i = l === -2, r.push(o);
  }
  return r.join("");
}
function Co(e) {
  const r = {
    constructs: (
      /** @type {FullNormalizedExtension} */
      vi([ko, ...(e || {}).extensions || []])
    ),
    content: i(Fi),
    defined: [],
    document: i(Bi),
    flow: i(ro),
    lazy: {},
    string: i(oo),
    text: i(ao)
  };
  return r;
  function i(l) {
    return o;
    function o(a) {
      return bo(r, l, a);
    }
  }
}
function Eo(e) {
  for (; !Gt(e); )
    ;
  return e;
}
const pt = /[\0\t\n\r]/g;
function Io() {
  let e = 1, n = "", t = !0, r;
  return i;
  function i(l, o, a) {
    const c = [];
    let u, s, f, d, p;
    for (l = n + (typeof l == "string" ? l.toString() : new TextDecoder(o || void 0).decode(l)), f = 0, n = "", t && (l.charCodeAt(0) === 65279 && f++, t = void 0); f < l.length; ) {
      if (pt.lastIndex = f, u = pt.exec(l), d = u && u.index !== void 0 ? u.index : l.length, p = l.charCodeAt(d), !u) {
        n = l.slice(f);
        break;
      }
      if (p === 10 && f === d && r)
        c.push(-3), r = void 0;
      else
        switch (r && (c.push(-5), r = void 0), f < d && (c.push(l.slice(f, d)), e += d - f), p) {
          case 0: {
            c.push(65533), e++;
            break;
          }
          case 9: {
            for (s = Math.ceil(e / 4) * 4, c.push(-2); e++ < s; ) c.push(-1);
            break;
          }
          case 10: {
            c.push(-4), e = 1;
            break;
          }
          default:
            r = !0, e = 1;
        }
      f = d + 1;
    }
    return a && (r && c.push(-5), n && c.push(n), c.push(null)), c;
  }
}
const To = /\\([!-/:-@[-`{-~])|&(#(?:\d{1,7}|x[\da-f]{1,6})|[\da-z]{1,31});/gi;
function Ao(e) {
  return e.replace(To, Po);
}
function Po(e, n, t) {
  if (n)
    return n;
  if (t.charCodeAt(0) === 35) {
    const i = t.charCodeAt(1), l = i === 120 || i === 88;
    return Yt(t.slice(l ? 2 : 1), l ? 16 : 10);
  }
  return Nn(t) || e;
}
const rr = {}.hasOwnProperty;
function vo(e, n, t) {
  return typeof n != "string" && (t = n, n = void 0), zo(t)(Eo(Co(t).document().write(Io()(e, n, !0))));
}
function zo(e) {
  const n = {
    transforms: [],
    canContainEols: ["emphasis", "fragment", "heading", "paragraph", "strong"],
    enter: {
      autolink: l(Vn),
      autolinkProtocol: R,
      autolinkEmail: R,
      atxHeading: l(jn),
      blockQuote: l(Ce),
      characterEscape: R,
      characterReference: R,
      codeFenced: l(qe),
      codeFencedFenceInfo: o,
      codeFencedFenceMeta: o,
      codeIndented: l(qe, o),
      codeText: l(mr, o),
      codeTextData: R,
      data: R,
      codeFlowValue: R,
      definition: l(dr),
      definitionDestinationString: o,
      definitionLabelString: o,
      definitionTitleString: o,
      emphasis: l(gr),
      hardBreakEscape: l(Hn),
      hardBreakTrailing: l(Hn),
      htmlFlow: l(Un, o),
      htmlFlowData: R,
      htmlText: l(Un, o),
      htmlTextData: R,
      image: l(yr),
      label: o,
      link: l(Vn),
      listItem: l(xr),
      listItemValue: d,
      listOrdered: l(qn, f),
      listUnordered: l(qn),
      paragraph: l(kr),
      reference: m,
      referenceString: o,
      resourceDestinationString: o,
      resourceTitleString: o,
      setextHeading: l(jn),
      strong: l(br),
      thematicBreak: l(Sr)
    },
    exit: {
      atxHeading: c(),
      atxHeadingSequence: U,
      autolink: c(),
      autolinkEmail: Se,
      autolinkProtocol: ge,
      blockQuote: c(),
      characterEscapeValue: M,
      characterReferenceMarkerHexadecimal: ke,
      characterReferenceMarkerNumeric: ke,
      characterReferenceValue: Q,
      characterReference: Le,
      codeFenced: c(I),
      codeFencedFence: C,
      codeFencedFenceInfo: p,
      codeFencedFenceMeta: w,
      codeFlowValue: M,
      codeIndented: c(x),
      codeText: c(S),
      codeTextData: M,
      data: M,
      definition: c(),
      definitionDestinationString: j,
      definitionLabelString: z,
      definitionTitleString: E,
      emphasis: c(),
      hardBreakEscape: c(T),
      hardBreakTrailing: c(T),
      htmlFlow: c(q),
      htmlFlowData: M,
      htmlText: c(P),
      htmlTextData: M,
      image: c(X),
      label: fe,
      labelText: ie,
      lineEnding: A,
      link: c(B),
      listItem: c(),
      listOrdered: c(),
      listUnordered: c(),
      paragraph: c(),
      referenceString: oe,
      resourceDestinationString: h,
      resourceTitleString: le,
      resource: he,
      setextHeading: c(V),
      setextHeadingLineSequence: O,
      setextHeadingText: y,
      strong: c(),
      thematicBreak: c()
    }
  };
  ir(n, (e || {}).mdastExtensions || []);
  const t = {};
  return r;
  function r(g) {
    let b = {
      type: "root",
      children: []
    };
    const L = {
      stack: [b],
      tokenStack: [],
      config: n,
      enter: a,
      exit: u,
      buffer: o,
      resume: s,
      data: t
    }, D = [];
    let H = -1;
    for (; ++H < g.length; )
      if (g[H][1].type === "listOrdered" || g[H][1].type === "listUnordered")
        if (g[H][0] === "enter")
          D.push(H);
        else {
          const ae = D.pop();
          H = i(g, ae, H);
        }
    for (H = -1; ++H < g.length; ) {
      const ae = n[g[H][0]];
      rr.call(ae, g[H][1].type) && ae[g[H][1].type].call(Object.assign({
        sliceSerialize: g[H][2].sliceSerialize
      }, L), g[H][1]);
    }
    if (L.tokenStack.length > 0) {
      const ae = L.tokenStack[L.tokenStack.length - 1];
      (ae[1] || ft).call(L, void 0, ae[0]);
    }
    for (b.position = {
      start: ye(g.length > 0 ? g[0][1].start : {
        line: 1,
        column: 1,
        offset: 0
      }),
      end: ye(g.length > 0 ? g[g.length - 2][1].end : {
        line: 1,
        column: 1,
        offset: 0
      })
    }, H = -1; ++H < n.transforms.length; )
      b = n.transforms[H](b) || b;
    return b;
  }
  function i(g, b, L) {
    let D = b - 1, H = -1, ae = !1, be, me, Ne, De;
    for (; ++D <= L; ) {
      const ee = g[D];
      switch (ee[1].type) {
        case "listUnordered":
        case "listOrdered":
        case "blockQuote": {
          ee[0] === "enter" ? H++ : H--, De = void 0;
          break;
        }
        case "lineEndingBlank": {
          ee[0] === "enter" && (be && !De && !H && !Ne && (Ne = D), De = void 0);
          break;
        }
        case "linePrefix":
        case "listItemValue":
        case "listItemMarker":
        case "listItemPrefix":
        case "listItemPrefixWhitespace":
          break;
        default:
          De = void 0;
      }
      if (!H && ee[0] === "enter" && ee[1].type === "listItemPrefix" || H === -1 && ee[0] === "exit" && (ee[1].type === "listUnordered" || ee[1].type === "listOrdered")) {
        if (be) {
          let Ee = D;
          for (me = void 0; Ee--; ) {
            const de = g[Ee];
            if (de[1].type === "lineEnding" || de[1].type === "lineEndingBlank") {
              if (de[0] === "exit") continue;
              me && (g[me][1].type = "lineEndingBlank", ae = !0), de[1].type = "lineEnding", me = Ee;
            } else if (!(de[1].type === "linePrefix" || de[1].type === "blockQuotePrefix" || de[1].type === "blockQuotePrefixWhitespace" || de[1].type === "blockQuoteMarker" || de[1].type === "listItemIndent")) break;
          }
          Ne && (!me || Ne < me) && (be._spread = !0), be.end = Object.assign({}, me ? g[me][1].start : ee[1].end), g.splice(me || D, 0, ["exit", be, ee[2]]), D++, L++;
        }
        if (ee[1].type === "listItemPrefix") {
          const Ee = {
            type: "listItem",
            _spread: !1,
            start: Object.assign({}, ee[1].start),
            // @ts-expect-error: we’ll add `end` in a second.
            end: void 0
          };
          be = Ee, g.splice(D, 0, ["enter", Ee, ee[2]]), D++, L++, Ne = void 0, De = !0;
        }
      }
    }
    return g[b][1]._spread = ae, L;
  }
  function l(g, b) {
    return L;
    function L(D) {
      a.call(this, g(D), D), b && b.call(this, D);
    }
  }
  function o() {
    this.stack.push({
      type: "fragment",
      children: []
    });
  }
  function a(g, b, L) {
    this.stack[this.stack.length - 1].children.push(g), this.stack.push(g), this.tokenStack.push([b, L || void 0]), g.position = {
      start: ye(b.start),
      // @ts-expect-error: `end` will be patched later.
      end: void 0
    };
  }
  function c(g) {
    return b;
    function b(L) {
      g && g.call(this, L), u.call(this, L);
    }
  }
  function u(g, b) {
    const L = this.stack.pop(), D = this.tokenStack.pop();
    if (D)
      D[0].type !== g.type && (b ? b.call(this, g, D[0]) : (D[1] || ft).call(this, g, D[0]));
    else throw new Error("Cannot close `" + g.type + "` (" + Me({
      start: g.start,
      end: g.end
    }) + "): it’s not open");
    L.position.end = ye(g.end);
  }
  function s() {
    return Ai(this.stack.pop());
  }
  function f() {
    this.data.expectingFirstListItemValue = !0;
  }
  function d(g) {
    if (this.data.expectingFirstListItemValue) {
      const b = this.stack[this.stack.length - 2];
      b.start = Number.parseInt(this.sliceSerialize(g), 10), this.data.expectingFirstListItemValue = void 0;
    }
  }
  function p() {
    const g = this.resume(), b = this.stack[this.stack.length - 1];
    b.lang = g;
  }
  function w() {
    const g = this.resume(), b = this.stack[this.stack.length - 1];
    b.meta = g;
  }
  function C() {
    this.data.flowCodeInside || (this.buffer(), this.data.flowCodeInside = !0);
  }
  function I() {
    const g = this.resume(), b = this.stack[this.stack.length - 1];
    b.value = g.replace(/^(\r?\n|\r)|(\r?\n|\r)$/g, ""), this.data.flowCodeInside = void 0;
  }
  function x() {
    const g = this.resume(), b = this.stack[this.stack.length - 1];
    b.value = g.replace(/(\r?\n|\r)$/g, "");
  }
  function z(g) {
    const b = this.resume(), L = this.stack[this.stack.length - 1];
    L.label = b, L.identifier = Pe(this.sliceSerialize(g)).toLowerCase();
  }
  function E() {
    const g = this.resume(), b = this.stack[this.stack.length - 1];
    b.title = g;
  }
  function j() {
    const g = this.resume(), b = this.stack[this.stack.length - 1];
    b.url = g;
  }
  function U(g) {
    const b = this.stack[this.stack.length - 1];
    if (!b.depth) {
      const L = this.sliceSerialize(g).length;
      b.depth = L;
    }
  }
  function y() {
    this.data.setextHeadingSlurpLineEnding = !0;
  }
  function O(g) {
    const b = this.stack[this.stack.length - 1];
    b.depth = this.sliceSerialize(g).codePointAt(0) === 61 ? 1 : 2;
  }
  function V() {
    this.data.setextHeadingSlurpLineEnding = void 0;
  }
  function R(g) {
    const L = this.stack[this.stack.length - 1].children;
    let D = L[L.length - 1];
    (!D || D.type !== "text") && (D = wr(), D.position = {
      start: ye(g.start),
      // @ts-expect-error: we’ll add `end` later.
      end: void 0
    }, L.push(D)), this.stack.push(D);
  }
  function M(g) {
    const b = this.stack.pop();
    b.value += this.sliceSerialize(g), b.position.end = ye(g.end);
  }
  function A(g) {
    const b = this.stack[this.stack.length - 1];
    if (this.data.atHardBreak) {
      const L = b.children[b.children.length - 1];
      L.position.end = ye(g.end), this.data.atHardBreak = void 0;
      return;
    }
    !this.data.setextHeadingSlurpLineEnding && n.canContainEols.includes(b.type) && (R.call(this, g), M.call(this, g));
  }
  function T() {
    this.data.atHardBreak = !0;
  }
  function q() {
    const g = this.resume(), b = this.stack[this.stack.length - 1];
    b.value = g;
  }
  function P() {
    const g = this.resume(), b = this.stack[this.stack.length - 1];
    b.value = g;
  }
  function S() {
    const g = this.resume(), b = this.stack[this.stack.length - 1];
    b.value = g;
  }
  function B() {
    const g = this.stack[this.stack.length - 1];
    if (this.data.inReference) {
      const b = this.data.referenceType || "shortcut";
      g.type += "Reference", g.referenceType = b, delete g.url, delete g.title;
    } else
      delete g.identifier, delete g.label;
    this.data.referenceType = void 0;
  }
  function X() {
    const g = this.stack[this.stack.length - 1];
    if (this.data.inReference) {
      const b = this.data.referenceType || "shortcut";
      g.type += "Reference", g.referenceType = b, delete g.url, delete g.title;
    } else
      delete g.identifier, delete g.label;
    this.data.referenceType = void 0;
  }
  function ie(g) {
    const b = this.sliceSerialize(g), L = this.stack[this.stack.length - 2];
    L.label = Ao(b), L.identifier = Pe(b).toLowerCase();
  }
  function fe() {
    const g = this.stack[this.stack.length - 1], b = this.resume(), L = this.stack[this.stack.length - 1];
    if (this.data.inReference = !0, L.type === "link") {
      const D = g.children;
      L.children = D;
    } else
      L.alt = b;
  }
  function h() {
    const g = this.resume(), b = this.stack[this.stack.length - 1];
    b.url = g;
  }
  function le() {
    const g = this.resume(), b = this.stack[this.stack.length - 1];
    b.title = g;
  }
  function he() {
    this.data.inReference = void 0;
  }
  function m() {
    this.data.referenceType = "collapsed";
  }
  function oe(g) {
    const b = this.resume(), L = this.stack[this.stack.length - 1];
    L.label = b, L.identifier = Pe(this.sliceSerialize(g)).toLowerCase(), this.data.referenceType = "full";
  }
  function ke(g) {
    this.data.characterReferenceType = g.type;
  }
  function Q(g) {
    const b = this.sliceSerialize(g), L = this.data.characterReferenceType;
    let D;
    L ? (D = Yt(b, L === "characterReferenceMarkerNumeric" ? 10 : 16), this.data.characterReferenceType = void 0) : D = Nn(b);
    const H = this.stack[this.stack.length - 1];
    H.value += D;
  }
  function Le(g) {
    const b = this.stack.pop();
    b.position.end = ye(g.end);
  }
  function ge(g) {
    M.call(this, g);
    const b = this.stack[this.stack.length - 1];
    b.url = this.sliceSerialize(g);
  }
  function Se(g) {
    M.call(this, g);
    const b = this.stack[this.stack.length - 1];
    b.url = "mailto:" + this.sliceSerialize(g);
  }
  function Ce() {
    return {
      type: "blockquote",
      children: []
    };
  }
  function qe() {
    return {
      type: "code",
      lang: null,
      meta: null,
      value: ""
    };
  }
  function mr() {
    return {
      type: "inlineCode",
      value: ""
    };
  }
  function dr() {
    return {
      type: "definition",
      identifier: "",
      label: null,
      title: null,
      url: ""
    };
  }
  function gr() {
    return {
      type: "emphasis",
      children: []
    };
  }
  function jn() {
    return {
      type: "heading",
      // @ts-expect-error `depth` will be set later.
      depth: 0,
      children: []
    };
  }
  function Hn() {
    return {
      type: "break"
    };
  }
  function Un() {
    return {
      type: "html",
      value: ""
    };
  }
  function yr() {
    return {
      type: "image",
      title: null,
      url: "",
      alt: null
    };
  }
  function Vn() {
    return {
      type: "link",
      title: null,
      url: "",
      children: []
    };
  }
  function qn(g) {
    return {
      type: "list",
      ordered: g.type === "listOrdered",
      start: null,
      spread: g._spread,
      children: []
    };
  }
  function xr(g) {
    return {
      type: "listItem",
      spread: g._spread,
      checked: null,
      children: []
    };
  }
  function kr() {
    return {
      type: "paragraph",
      children: []
    };
  }
  function br() {
    return {
      type: "strong",
      children: []
    };
  }
  function wr() {
    return {
      type: "text",
      value: ""
    };
  }
  function Sr() {
    return {
      type: "thematicBreak"
    };
  }
}
function ye(e) {
  return {
    line: e.line,
    column: e.column,
    offset: e.offset
  };
}
function ir(e, n) {
  let t = -1;
  for (; ++t < n.length; ) {
    const r = n[t];
    Array.isArray(r) ? ir(e, r) : Lo(e, r);
  }
}
function Lo(e, n) {
  let t;
  for (t in n)
    if (rr.call(n, t))
      switch (t) {
        case "canContainEols": {
          const r = n[t];
          r && e[t].push(...r);
          break;
        }
        case "transforms": {
          const r = n[t];
          r && e[t].push(...r);
          break;
        }
        case "enter":
        case "exit": {
          const r = n[t];
          r && Object.assign(e[t], r);
          break;
        }
      }
}
function ft(e, n) {
  throw e ? new Error("Cannot close `" + e.type + "` (" + Me({
    start: e.start,
    end: e.end
  }) + "): a different token (`" + n.type + "`, " + Me({
    start: n.start,
    end: n.end
  }) + ") is open") : new Error("Cannot close document, a token (`" + n.type + "`, " + Me({
    start: n.start,
    end: n.end
  }) + ") is still open");
}
function No(e) {
  const n = this;
  n.parser = t;
  function t(r) {
    return vo(r, {
      ...n.data("settings"),
      ...e,
      // Note: these options are not in the readme.
      // The goal is for them to be set by plugins on `data` instead of being
      // passed by users.
      extensions: n.data("micromarkExtensions") || [],
      mdastExtensions: n.data("fromMarkdownExtensions") || []
    });
  }
}
function Do(e, n) {
  const t = {
    type: "element",
    tagName: "blockquote",
    properties: {},
    children: e.wrap(e.all(n), !0)
  };
  return e.patch(n, t), e.applyData(n, t);
}
function Oo(e, n) {
  const t = { type: "element", tagName: "br", properties: {}, children: [] };
  return e.patch(n, t), [e.applyData(n, t), { type: "text", value: `
` }];
}
function _o(e, n) {
  const t = n.value ? n.value + `
` : "", r = {};
  n.lang && (r.className = ["language-" + n.lang]);
  let i = {
    type: "element",
    tagName: "code",
    properties: r,
    children: [{ type: "text", value: t }]
  };
  return n.meta && (i.data = { meta: n.meta }), e.patch(n, i), i = e.applyData(n, i), i = { type: "element", tagName: "pre", properties: {}, children: [i] }, e.patch(n, i), i;
}
function Ro(e, n) {
  const t = {
    type: "element",
    tagName: "del",
    properties: {},
    children: e.all(n)
  };
  return e.patch(n, t), e.applyData(n, t);
}
function Fo(e, n) {
  const t = {
    type: "element",
    tagName: "em",
    properties: {},
    children: e.all(n)
  };
  return e.patch(n, t), e.applyData(n, t);
}
function Mo(e, n) {
  const t = typeof e.options.clobberPrefix == "string" ? e.options.clobberPrefix : "user-content-", r = String(n.identifier).toUpperCase(), i = ze(r.toLowerCase()), l = e.footnoteOrder.indexOf(r);
  let o, a = e.footnoteCounts.get(r);
  a === void 0 ? (a = 0, e.footnoteOrder.push(r), o = e.footnoteOrder.length) : o = l + 1, a += 1, e.footnoteCounts.set(r, a);
  const c = {
    type: "element",
    tagName: "a",
    properties: {
      href: "#" + t + "fn-" + i,
      id: t + "fnref-" + i + (a > 1 ? "-" + a : ""),
      dataFootnoteRef: !0,
      ariaDescribedBy: ["footnote-label"]
    },
    children: [{ type: "text", value: String(o) }]
  };
  e.patch(n, c);
  const u = {
    type: "element",
    tagName: "sup",
    properties: {},
    children: [c]
  };
  return e.patch(n, u), e.applyData(n, u);
}
function Bo(e, n) {
  const t = {
    type: "element",
    tagName: "h" + n.depth,
    properties: {},
    children: e.all(n)
  };
  return e.patch(n, t), e.applyData(n, t);
}
function jo(e, n) {
  if (e.options.allowDangerousHtml) {
    const t = { type: "raw", value: n.value };
    return e.patch(n, t), e.applyData(n, t);
  }
}
function lr(e, n) {
  const t = n.referenceType;
  let r = "]";
  if (t === "collapsed" ? r += "[]" : t === "full" && (r += "[" + (n.label || n.identifier) + "]"), n.type === "imageReference")
    return [{ type: "text", value: "![" + n.alt + r }];
  const i = e.all(n), l = i[0];
  l && l.type === "text" ? l.value = "[" + l.value : i.unshift({ type: "text", value: "[" });
  const o = i[i.length - 1];
  return o && o.type === "text" ? o.value += r : i.push({ type: "text", value: r }), i;
}
function Ho(e, n) {
  const t = String(n.identifier).toUpperCase(), r = e.definitionById.get(t);
  if (!r)
    return lr(e, n);
  const i = { src: ze(r.url || ""), alt: n.alt };
  r.title !== null && r.title !== void 0 && (i.title = r.title);
  const l = { type: "element", tagName: "img", properties: i, children: [] };
  return e.patch(n, l), e.applyData(n, l);
}
function Uo(e, n) {
  const t = { src: ze(n.url) };
  n.alt !== null && n.alt !== void 0 && (t.alt = n.alt), n.title !== null && n.title !== void 0 && (t.title = n.title);
  const r = { type: "element", tagName: "img", properties: t, children: [] };
  return e.patch(n, r), e.applyData(n, r);
}
function Vo(e, n) {
  const t = { type: "text", value: n.value.replace(/\r?\n|\r/g, " ") };
  e.patch(n, t);
  const r = {
    type: "element",
    tagName: "code",
    properties: {},
    children: [t]
  };
  return e.patch(n, r), e.applyData(n, r);
}
function qo(e, n) {
  const t = String(n.identifier).toUpperCase(), r = e.definitionById.get(t);
  if (!r)
    return lr(e, n);
  const i = { href: ze(r.url || "") };
  r.title !== null && r.title !== void 0 && (i.title = r.title);
  const l = {
    type: "element",
    tagName: "a",
    properties: i,
    children: e.all(n)
  };
  return e.patch(n, l), e.applyData(n, l);
}
function $o(e, n) {
  const t = { href: ze(n.url) };
  n.title !== null && n.title !== void 0 && (t.title = n.title);
  const r = {
    type: "element",
    tagName: "a",
    properties: t,
    children: e.all(n)
  };
  return e.patch(n, r), e.applyData(n, r);
}
function Wo(e, n, t) {
  const r = e.all(n), i = t ? Yo(t) : or(n), l = {}, o = [];
  if (typeof n.checked == "boolean") {
    const s = r[0];
    let f;
    s && s.type === "element" && s.tagName === "p" ? f = s : (f = { type: "element", tagName: "p", properties: {}, children: [] }, r.unshift(f)), f.children.length > 0 && f.children.unshift({ type: "text", value: " " }), f.children.unshift({
      type: "element",
      tagName: "input",
      properties: { type: "checkbox", checked: n.checked, disabled: !0 },
      children: []
    }), l.className = ["task-list-item"];
  }
  let a = -1;
  for (; ++a < r.length; ) {
    const s = r[a];
    (i || a !== 0 || s.type !== "element" || s.tagName !== "p") && o.push({ type: "text", value: `
` }), s.type === "element" && s.tagName === "p" && !i ? o.push(...s.children) : o.push(s);
  }
  const c = r[r.length - 1];
  c && (i || c.type !== "element" || c.tagName !== "p") && o.push({ type: "text", value: `
` });
  const u = { type: "element", tagName: "li", properties: l, children: o };
  return e.patch(n, u), e.applyData(n, u);
}
function Yo(e) {
  let n = !1;
  if (e.type === "list") {
    n = e.spread || !1;
    const t = e.children;
    let r = -1;
    for (; !n && ++r < t.length; )
      n = or(t[r]);
  }
  return n;
}
function or(e) {
  const n = e.spread;
  return n ?? e.children.length > 1;
}
function Xo(e, n) {
  const t = {}, r = e.all(n);
  let i = -1;
  for (typeof n.start == "number" && n.start !== 1 && (t.start = n.start); ++i < r.length; ) {
    const o = r[i];
    if (o.type === "element" && o.tagName === "li" && o.properties && Array.isArray(o.properties.className) && o.properties.className.includes("task-list-item")) {
      t.className = ["contains-task-list"];
      break;
    }
  }
  const l = {
    type: "element",
    tagName: n.ordered ? "ol" : "ul",
    properties: t,
    children: e.wrap(r, !0)
  };
  return e.patch(n, l), e.applyData(n, l);
}
function Qo(e, n) {
  const t = {
    type: "element",
    tagName: "p",
    properties: {},
    children: e.all(n)
  };
  return e.patch(n, t), e.applyData(n, t);
}
function Ko(e, n) {
  const t = { type: "root", children: e.wrap(e.all(n)) };
  return e.patch(n, t), e.applyData(n, t);
}
function Go(e, n) {
  const t = {
    type: "element",
    tagName: "strong",
    properties: {},
    children: e.all(n)
  };
  return e.patch(n, t), e.applyData(n, t);
}
function Jo(e, n) {
  const t = e.all(n), r = t.shift(), i = [];
  if (r) {
    const o = {
      type: "element",
      tagName: "thead",
      properties: {},
      children: e.wrap([r], !0)
    };
    e.patch(n.children[0], o), i.push(o);
  }
  if (t.length > 0) {
    const o = {
      type: "element",
      tagName: "tbody",
      properties: {},
      children: e.wrap(t, !0)
    }, a = Pn(n.children[1]), c = jt(n.children[n.children.length - 1]);
    a && c && (o.position = { start: a, end: c }), i.push(o);
  }
  const l = {
    type: "element",
    tagName: "table",
    properties: {},
    children: e.wrap(i, !0)
  };
  return e.patch(n, l), e.applyData(n, l);
}
function Zo(e, n, t) {
  const r = t ? t.children : void 0, l = (r ? r.indexOf(n) : 1) === 0 ? "th" : "td", o = t && t.type === "table" ? t.align : void 0, a = o ? o.length : n.children.length;
  let c = -1;
  const u = [];
  for (; ++c < a; ) {
    const f = n.children[c], d = {}, p = o ? o[c] : void 0;
    p && (d.align = p);
    let w = { type: "element", tagName: l, properties: d, children: [] };
    f && (w.children = e.all(f), e.patch(f, w), w = e.applyData(f, w)), u.push(w);
  }
  const s = {
    type: "element",
    tagName: "tr",
    properties: {},
    children: e.wrap(u, !0)
  };
  return e.patch(n, s), e.applyData(n, s);
}
function ea(e, n) {
  const t = {
    type: "element",
    tagName: "td",
    // Assume body cell.
    properties: {},
    children: e.all(n)
  };
  return e.patch(n, t), e.applyData(n, t);
}
const ht = 9, mt = 32;
function na(e) {
  const n = String(e), t = /\r?\n|\r/g;
  let r = t.exec(n), i = 0;
  const l = [];
  for (; r; )
    l.push(
      dt(n.slice(i, r.index), i > 0, !0),
      r[0]
    ), i = r.index + r[0].length, r = t.exec(n);
  return l.push(dt(n.slice(i), i > 0, !1)), l.join("");
}
function dt(e, n, t) {
  let r = 0, i = e.length;
  if (n) {
    let l = e.codePointAt(r);
    for (; l === ht || l === mt; )
      r++, l = e.codePointAt(r);
  }
  if (t) {
    let l = e.codePointAt(i - 1);
    for (; l === ht || l === mt; )
      i--, l = e.codePointAt(i - 1);
  }
  return i > r ? e.slice(r, i) : "";
}
function ta(e, n) {
  const t = { type: "text", value: na(String(n.value)) };
  return e.patch(n, t), e.applyData(n, t);
}
function ra(e, n) {
  const t = {
    type: "element",
    tagName: "hr",
    properties: {},
    children: []
  };
  return e.patch(n, t), e.applyData(n, t);
}
const ia = {
  blockquote: Do,
  break: Oo,
  code: _o,
  delete: Ro,
  emphasis: Fo,
  footnoteReference: Mo,
  heading: Bo,
  html: jo,
  imageReference: Ho,
  image: Uo,
  inlineCode: Vo,
  linkReference: qo,
  link: $o,
  listItem: Wo,
  list: Xo,
  paragraph: Qo,
  // @ts-expect-error: root is different, but hard to type.
  root: Ko,
  strong: Go,
  table: Jo,
  tableCell: ea,
  tableRow: Zo,
  text: ta,
  thematicBreak: ra,
  toml: $e,
  yaml: $e,
  definition: $e,
  footnoteDefinition: $e
};
function $e() {
}
const ar = -1, Je = 0, je = 1, Qe = 2, _n = 3, Rn = 4, Fn = 5, Mn = 6, ur = 7, sr = 8, gt = typeof self == "object" ? self : globalThis, la = (e, n) => {
  const t = (i, l) => (e.set(l, i), i), r = (i) => {
    if (e.has(i))
      return e.get(i);
    const [l, o] = n[i];
    switch (l) {
      case Je:
      case ar:
        return t(o, i);
      case je: {
        const a = t([], i);
        for (const c of o)
          a.push(r(c));
        return a;
      }
      case Qe: {
        const a = t({}, i);
        for (const [c, u] of o)
          a[r(c)] = r(u);
        return a;
      }
      case _n:
        return t(new Date(o), i);
      case Rn: {
        const { source: a, flags: c } = o;
        return t(new RegExp(a, c), i);
      }
      case Fn: {
        const a = t(/* @__PURE__ */ new Map(), i);
        for (const [c, u] of o)
          a.set(r(c), r(u));
        return a;
      }
      case Mn: {
        const a = t(/* @__PURE__ */ new Set(), i);
        for (const c of o)
          a.add(r(c));
        return a;
      }
      case ur: {
        const { name: a, message: c } = o;
        return t(new gt[a](c), i);
      }
      case sr:
        return t(BigInt(o), i);
      case "BigInt":
        return t(Object(BigInt(o)), i);
      case "ArrayBuffer":
        return t(new Uint8Array(o).buffer, o);
      case "DataView": {
        const { buffer: a } = new Uint8Array(o);
        return t(new DataView(a), o);
      }
    }
    return t(new gt[l](o), i);
  };
  return r;
}, yt = (e) => la(/* @__PURE__ */ new Map(), e)(0), Te = "", { toString: oa } = {}, { keys: aa } = Object, Fe = (e) => {
  const n = typeof e;
  if (n !== "object" || !e)
    return [Je, n];
  const t = oa.call(e).slice(8, -1);
  switch (t) {
    case "Array":
      return [je, Te];
    case "Object":
      return [Qe, Te];
    case "Date":
      return [_n, Te];
    case "RegExp":
      return [Rn, Te];
    case "Map":
      return [Fn, Te];
    case "Set":
      return [Mn, Te];
    case "DataView":
      return [je, t];
  }
  return t.includes("Array") ? [je, t] : t.includes("Error") ? [ur, t] : [Qe, t];
}, We = ([e, n]) => e === Je && (n === "function" || n === "symbol"), ua = (e, n, t, r) => {
  const i = (o, a) => {
    const c = r.push(o) - 1;
    return t.set(a, c), c;
  }, l = (o) => {
    if (t.has(o))
      return t.get(o);
    let [a, c] = Fe(o);
    switch (a) {
      case Je: {
        let s = o;
        switch (c) {
          case "bigint":
            a = sr, s = o.toString();
            break;
          case "function":
          case "symbol":
            if (e)
              throw new TypeError("unable to serialize " + c);
            s = null;
            break;
          case "undefined":
            return i([ar], o);
        }
        return i([a, s], o);
      }
      case je: {
        if (c) {
          let d = o;
          return c === "DataView" ? d = new Uint8Array(o.buffer) : c === "ArrayBuffer" && (d = new Uint8Array(o)), i([c, [...d]], o);
        }
        const s = [], f = i([a, s], o);
        for (const d of o)
          s.push(l(d));
        return f;
      }
      case Qe: {
        if (c)
          switch (c) {
            case "BigInt":
              return i([c, o.toString()], o);
            case "Boolean":
            case "Number":
            case "String":
              return i([c, o.valueOf()], o);
          }
        if (n && "toJSON" in o)
          return l(o.toJSON());
        const s = [], f = i([a, s], o);
        for (const d of aa(o))
          (e || !We(Fe(o[d]))) && s.push([l(d), l(o[d])]);
        return f;
      }
      case _n:
        return i([a, o.toISOString()], o);
      case Rn: {
        const { source: s, flags: f } = o;
        return i([a, { source: s, flags: f }], o);
      }
      case Fn: {
        const s = [], f = i([a, s], o);
        for (const [d, p] of o)
          (e || !(We(Fe(d)) || We(Fe(p)))) && s.push([l(d), l(p)]);
        return f;
      }
      case Mn: {
        const s = [], f = i([a, s], o);
        for (const d of o)
          (e || !We(Fe(d))) && s.push(l(d));
        return f;
      }
    }
    const { message: u } = o;
    return i([a, { name: c, message: u }], o);
  };
  return l;
}, xt = (e, { json: n, lossy: t } = {}) => {
  const r = [];
  return ua(!(n || t), !!n, /* @__PURE__ */ new Map(), r)(e), r;
}, Ke = typeof structuredClone == "function" ? (
  /* c8 ignore start */
  (e, n) => n && ("json" in n || "lossy" in n) ? yt(xt(e, n)) : structuredClone(e)
) : (e, n) => yt(xt(e, n));
function sa(e, n) {
  const t = [{ type: "text", value: "↩" }];
  return n > 1 && t.push({
    type: "element",
    tagName: "sup",
    properties: {},
    children: [{ type: "text", value: String(n) }]
  }), t;
}
function ca(e, n) {
  return "Back to reference " + (e + 1) + (n > 1 ? "-" + n : "");
}
function pa(e) {
  const n = typeof e.options.clobberPrefix == "string" ? e.options.clobberPrefix : "user-content-", t = e.options.footnoteBackContent || sa, r = e.options.footnoteBackLabel || ca, i = e.options.footnoteLabel || "Footnotes", l = e.options.footnoteLabelTagName || "h2", o = e.options.footnoteLabelProperties || {
    className: ["sr-only"]
  }, a = [];
  let c = -1;
  for (; ++c < e.footnoteOrder.length; ) {
    const u = e.footnoteById.get(
      e.footnoteOrder[c]
    );
    if (!u)
      continue;
    const s = e.all(u), f = String(u.identifier).toUpperCase(), d = ze(f.toLowerCase());
    let p = 0;
    const w = [], C = e.footnoteCounts.get(f);
    for (; C !== void 0 && ++p <= C; ) {
      w.length > 0 && w.push({ type: "text", value: " " });
      let z = typeof t == "string" ? t : t(c, p);
      typeof z == "string" && (z = { type: "text", value: z }), w.push({
        type: "element",
        tagName: "a",
        properties: {
          href: "#" + n + "fnref-" + d + (p > 1 ? "-" + p : ""),
          dataFootnoteBackref: "",
          ariaLabel: typeof r == "string" ? r : r(c, p),
          className: ["data-footnote-backref"]
        },
        children: Array.isArray(z) ? z : [z]
      });
    }
    const I = s[s.length - 1];
    if (I && I.type === "element" && I.tagName === "p") {
      const z = I.children[I.children.length - 1];
      z && z.type === "text" ? z.value += " " : I.children.push({ type: "text", value: " " }), I.children.push(...w);
    } else
      s.push(...w);
    const x = {
      type: "element",
      tagName: "li",
      properties: { id: n + "fn-" + d },
      children: e.wrap(s, !0)
    };
    e.patch(u, x), a.push(x);
  }
  if (a.length !== 0)
    return {
      type: "element",
      tagName: "section",
      properties: { dataFootnotes: !0, className: ["footnotes"] },
      children: [
        {
          type: "element",
          tagName: l,
          properties: {
            ...Ke(o),
            id: "footnote-label"
          },
          children: [{ type: "text", value: i }]
        },
        { type: "text", value: `
` },
        {
          type: "element",
          tagName: "ol",
          properties: {},
          children: e.wrap(a, !0)
        },
        { type: "text", value: `
` }
      ]
    };
}
const cr = (
  // Note: overloads in JSDoc can’t yet use different `@template`s.
  /**
   * @type {(
   *   (<Condition extends string>(test: Condition) => (node: unknown, index?: number | null | undefined, parent?: Parent | null | undefined, context?: unknown) => node is Node & {type: Condition}) &
   *   (<Condition extends Props>(test: Condition) => (node: unknown, index?: number | null | undefined, parent?: Parent | null | undefined, context?: unknown) => node is Node & Condition) &
   *   (<Condition extends TestFunction>(test: Condition) => (node: unknown, index?: number | null | undefined, parent?: Parent | null | undefined, context?: unknown) => node is Node & Predicate<Condition, Node>) &
   *   ((test?: null | undefined) => (node?: unknown, index?: number | null | undefined, parent?: Parent | null | undefined, context?: unknown) => node is Node) &
   *   ((test?: Test) => Check)
   * )}
   */
  /**
   * @param {Test} [test]
   * @returns {Check}
   */
  (function(e) {
    if (e == null)
      return da;
    if (typeof e == "function")
      return Ze(e);
    if (typeof e == "object")
      return Array.isArray(e) ? fa(e) : (
        // Cast because `ReadonlyArray` goes into the above but `isArray`
        // narrows to `Array`.
        ha(
          /** @type {Props} */
          e
        )
      );
    if (typeof e == "string")
      return ma(e);
    throw new Error("Expected function, string, or object as test");
  })
);
function fa(e) {
  const n = [];
  let t = -1;
  for (; ++t < e.length; )
    n[t] = cr(e[t]);
  return Ze(r);
  function r(...i) {
    let l = -1;
    for (; ++l < n.length; )
      if (n[l].apply(this, i)) return !0;
    return !1;
  }
}
function ha(e) {
  const n = (
    /** @type {Record<string, unknown>} */
    e
  );
  return Ze(t);
  function t(r) {
    const i = (
      /** @type {Record<string, unknown>} */
      /** @type {unknown} */
      r
    );
    let l;
    for (l in e)
      if (i[l] !== n[l]) return !1;
    return !0;
  }
}
function ma(e) {
  return Ze(n);
  function n(t) {
    return t && t.type === e;
  }
}
function Ze(e) {
  return n;
  function n(t, r, i) {
    return !!(ga(t) && e.call(
      this,
      t,
      typeof r == "number" ? r : void 0,
      i || void 0
    ));
  }
}
function da() {
  return !0;
}
function ga(e) {
  return e !== null && typeof e == "object" && "type" in e;
}
const pr = [], ya = !0, kt = !1, xa = "skip";
function ka(e, n, t, r) {
  let i;
  typeof n == "function" && typeof t != "function" ? (r = t, t = n) : i = n;
  const l = cr(i), o = r ? -1 : 1;
  a(e, void 0, [])();
  function a(c, u, s) {
    const f = (
      /** @type {Record<string, unknown>} */
      c && typeof c == "object" ? c : {}
    );
    if (typeof f.type == "string") {
      const p = (
        // `hast`
        typeof f.tagName == "string" ? f.tagName : (
          // `xast`
          typeof f.name == "string" ? f.name : void 0
        )
      );
      Object.defineProperty(d, "name", {
        value: "node (" + (c.type + (p ? "<" + p + ">" : "")) + ")"
      });
    }
    return d;
    function d() {
      let p = pr, w, C, I;
      if ((!n || l(c, u, s[s.length - 1] || void 0)) && (p = ba(t(c, s)), p[0] === kt))
        return p;
      if ("children" in c && c.children) {
        const x = (
          /** @type {UnistParent} */
          c
        );
        if (x.children && p[0] !== xa)
          for (C = (r ? x.children.length : -1) + o, I = s.concat(x); C > -1 && C < x.children.length; ) {
            const z = x.children[C];
            if (w = a(z, C, I)(), w[0] === kt)
              return w;
            C = typeof w[1] == "number" ? w[1] : C + o;
          }
      }
      return p;
    }
  }
}
function ba(e) {
  return Array.isArray(e) ? e : typeof e == "number" ? [ya, e] : e == null ? pr : [e];
}
function fr(e, n, t, r) {
  let i, l, o;
  typeof n == "function" && typeof t != "function" ? (l = void 0, o = n, i = t) : (l = n, o = t, i = r), ka(e, l, a, i);
  function a(c, u) {
    const s = u[u.length - 1], f = s ? s.children.indexOf(c) : void 0;
    return o(c, f, s);
  }
}
const Sn = {}.hasOwnProperty, wa = {};
function Sa(e, n) {
  const t = n || wa, r = /* @__PURE__ */ new Map(), i = /* @__PURE__ */ new Map(), l = /* @__PURE__ */ new Map(), o = { ...ia, ...t.handlers }, a = {
    all: u,
    applyData: Ea,
    definitionById: r,
    footnoteById: i,
    footnoteCounts: l,
    footnoteOrder: [],
    handlers: o,
    one: c,
    options: t,
    patch: Ca,
    wrap: Ta
  };
  return fr(e, function(s) {
    if (s.type === "definition" || s.type === "footnoteDefinition") {
      const f = s.type === "definition" ? r : i, d = String(s.identifier).toUpperCase();
      f.has(d) || f.set(d, s);
    }
  }), a;
  function c(s, f) {
    const d = s.type, p = a.handlers[d];
    if (Sn.call(a.handlers, d) && p)
      return p(a, s, f);
    if (a.options.passThrough && a.options.passThrough.includes(d)) {
      if ("children" in s) {
        const { children: C, ...I } = s, x = Ke(I);
        return x.children = a.all(s), x;
      }
      return Ke(s);
    }
    return (a.options.unknownHandler || Ia)(a, s, f);
  }
  function u(s) {
    const f = [];
    if ("children" in s) {
      const d = s.children;
      let p = -1;
      for (; ++p < d.length; ) {
        const w = a.one(d[p], s);
        if (w) {
          if (p && d[p - 1].type === "break" && (!Array.isArray(w) && w.type === "text" && (w.value = bt(w.value)), !Array.isArray(w) && w.type === "element")) {
            const C = w.children[0];
            C && C.type === "text" && (C.value = bt(C.value));
          }
          Array.isArray(w) ? f.push(...w) : f.push(w);
        }
      }
    }
    return f;
  }
}
function Ca(e, n) {
  e.position && (n.position = li(e));
}
function Ea(e, n) {
  let t = n;
  if (e && e.data) {
    const r = e.data.hName, i = e.data.hChildren, l = e.data.hProperties;
    if (typeof r == "string")
      if (t.type === "element")
        t.tagName = r;
      else {
        const o = "children" in t ? t.children : [t];
        t = { type: "element", tagName: r, properties: {}, children: o };
      }
    t.type === "element" && l && Object.assign(t.properties, Ke(l)), "children" in t && t.children && i !== null && i !== void 0 && (t.children = i);
  }
  return t;
}
function Ia(e, n) {
  const t = n.data || {}, r = "value" in n && !(Sn.call(t, "hProperties") || Sn.call(t, "hChildren")) ? { type: "text", value: n.value } : {
    type: "element",
    tagName: "div",
    properties: {},
    children: e.all(n)
  };
  return e.patch(n, r), e.applyData(n, r);
}
function Ta(e, n) {
  const t = [];
  let r = -1;
  for (n && t.push({ type: "text", value: `
` }); ++r < e.length; )
    r && t.push({ type: "text", value: `
` }), t.push(e[r]);
  return n && e.length > 0 && t.push({ type: "text", value: `
` }), t;
}
function bt(e) {
  let n = 0, t = e.charCodeAt(n);
  for (; t === 9 || t === 32; )
    n++, t = e.charCodeAt(n);
  return e.slice(n);
}
function wt(e, n) {
  const t = Sa(e, n), r = t.one(e, void 0), i = pa(t), l = Array.isArray(r) ? { type: "root", children: r } : r || { type: "root", children: [] };
  return i && l.children.push({ type: "text", value: `
` }, i), l;
}
function Aa(e, n) {
  return e && "run" in e ? async function(t, r) {
    const i = (
      /** @type {HastRoot} */
      wt(t, { file: r, ...n })
    );
    await e.run(i, r);
  } : function(t, r) {
    return (
      /** @type {HastRoot} */
      wt(t, { file: r, ...e || n })
    );
  };
}
function St(e) {
  if (e)
    throw e;
}
var on, Ct;
function Pa() {
  if (Ct) return on;
  Ct = 1;
  var e = Object.prototype.hasOwnProperty, n = Object.prototype.toString, t = Object.defineProperty, r = Object.getOwnPropertyDescriptor, i = function(u) {
    return typeof Array.isArray == "function" ? Array.isArray(u) : n.call(u) === "[object Array]";
  }, l = function(u) {
    if (!u || n.call(u) !== "[object Object]")
      return !1;
    var s = e.call(u, "constructor"), f = u.constructor && u.constructor.prototype && e.call(u.constructor.prototype, "isPrototypeOf");
    if (u.constructor && !s && !f)
      return !1;
    var d;
    for (d in u)
      ;
    return typeof d > "u" || e.call(u, d);
  }, o = function(u, s) {
    t && s.name === "__proto__" ? t(u, s.name, {
      enumerable: !0,
      configurable: !0,
      value: s.newValue,
      writable: !0
    }) : u[s.name] = s.newValue;
  }, a = function(u, s) {
    if (s === "__proto__")
      if (e.call(u, s)) {
        if (r)
          return r(u, s).value;
      } else return;
    return u[s];
  };
  return on = function c() {
    var u, s, f, d, p, w, C = arguments[0], I = 1, x = arguments.length, z = !1;
    for (typeof C == "boolean" && (z = C, C = arguments[1] || {}, I = 2), (C == null || typeof C != "object" && typeof C != "function") && (C = {}); I < x; ++I)
      if (u = arguments[I], u != null)
        for (s in u)
          f = a(C, s), d = a(u, s), C !== d && (z && d && (l(d) || (p = i(d))) ? (p ? (p = !1, w = f && i(f) ? f : []) : w = f && l(f) ? f : {}, o(C, { name: s, newValue: c(z, w, d) })) : typeof d < "u" && o(C, { name: s, newValue: d }));
    return C;
  }, on;
}
var va = Pa();
const an = /* @__PURE__ */ Bt(va);
function Cn(e) {
  if (typeof e != "object" || e === null)
    return !1;
  const n = Object.getPrototypeOf(e);
  return (n === null || n === Object.prototype || Object.getPrototypeOf(n) === null) && !(Symbol.toStringTag in e) && !(Symbol.iterator in e);
}
function za() {
  const e = [], n = { run: t, use: r };
  return n;
  function t(...i) {
    let l = -1;
    const o = i.pop();
    if (typeof o != "function")
      throw new TypeError("Expected function as last argument, not " + o);
    a(null, ...i);
    function a(c, ...u) {
      const s = e[++l];
      let f = -1;
      if (c) {
        o(c);
        return;
      }
      for (; ++f < i.length; )
        (u[f] === null || u[f] === void 0) && (u[f] = i[f]);
      i = u, s ? La(s, a)(...u) : o(null, ...u);
    }
  }
  function r(i) {
    if (typeof i != "function")
      throw new TypeError(
        "Expected `middelware` to be a function, not " + i
      );
    return e.push(i), n;
  }
}
function La(e, n) {
  let t;
  return r;
  function r(...o) {
    const a = e.length > o.length;
    let c;
    a && o.push(i);
    try {
      c = e.apply(this, o);
    } catch (u) {
      const s = (
        /** @type {Error} */
        u
      );
      if (a && t)
        throw s;
      return i(s);
    }
    a || (c && c.then && typeof c.then == "function" ? c.then(l, i) : c instanceof Error ? i(c) : l(c));
  }
  function i(o, ...a) {
    t || (t = !0, n(o, ...a));
  }
  function l(o) {
    i(null, o);
  }
}
const se = { basename: Na, dirname: Da, extname: Oa, join: _a, sep: "/" };
function Na(e, n) {
  if (n !== void 0 && typeof n != "string")
    throw new TypeError('"ext" argument must be a string');
  Ve(e);
  let t = 0, r = -1, i = e.length, l;
  if (n === void 0 || n.length === 0 || n.length > e.length) {
    for (; i--; )
      if (e.codePointAt(i) === 47) {
        if (l) {
          t = i + 1;
          break;
        }
      } else r < 0 && (l = !0, r = i + 1);
    return r < 0 ? "" : e.slice(t, r);
  }
  if (n === e)
    return "";
  let o = -1, a = n.length - 1;
  for (; i--; )
    if (e.codePointAt(i) === 47) {
      if (l) {
        t = i + 1;
        break;
      }
    } else
      o < 0 && (l = !0, o = i + 1), a > -1 && (e.codePointAt(i) === n.codePointAt(a--) ? a < 0 && (r = i) : (a = -1, r = o));
  return t === r ? r = o : r < 0 && (r = e.length), e.slice(t, r);
}
function Da(e) {
  if (Ve(e), e.length === 0)
    return ".";
  let n = -1, t = e.length, r;
  for (; --t; )
    if (e.codePointAt(t) === 47) {
      if (r) {
        n = t;
        break;
      }
    } else r || (r = !0);
  return n < 0 ? e.codePointAt(0) === 47 ? "/" : "." : n === 1 && e.codePointAt(0) === 47 ? "//" : e.slice(0, n);
}
function Oa(e) {
  Ve(e);
  let n = e.length, t = -1, r = 0, i = -1, l = 0, o;
  for (; n--; ) {
    const a = e.codePointAt(n);
    if (a === 47) {
      if (o) {
        r = n + 1;
        break;
      }
      continue;
    }
    t < 0 && (o = !0, t = n + 1), a === 46 ? i < 0 ? i = n : l !== 1 && (l = 1) : i > -1 && (l = -1);
  }
  return i < 0 || t < 0 || // We saw a non-dot character immediately before the dot.
  l === 0 || // The (right-most) trimmed path component is exactly `..`.
  l === 1 && i === t - 1 && i === r + 1 ? "" : e.slice(i, t);
}
function _a(...e) {
  let n = -1, t;
  for (; ++n < e.length; )
    Ve(e[n]), e[n] && (t = t === void 0 ? e[n] : t + "/" + e[n]);
  return t === void 0 ? "." : Ra(t);
}
function Ra(e) {
  Ve(e);
  const n = e.codePointAt(0) === 47;
  let t = Fa(e, !n);
  return t.length === 0 && !n && (t = "."), t.length > 0 && e.codePointAt(e.length - 1) === 47 && (t += "/"), n ? "/" + t : t;
}
function Fa(e, n) {
  let t = "", r = 0, i = -1, l = 0, o = -1, a, c;
  for (; ++o <= e.length; ) {
    if (o < e.length)
      a = e.codePointAt(o);
    else {
      if (a === 47)
        break;
      a = 47;
    }
    if (a === 47) {
      if (!(i === o - 1 || l === 1)) if (i !== o - 1 && l === 2) {
        if (t.length < 2 || r !== 2 || t.codePointAt(t.length - 1) !== 46 || t.codePointAt(t.length - 2) !== 46) {
          if (t.length > 2) {
            if (c = t.lastIndexOf("/"), c !== t.length - 1) {
              c < 0 ? (t = "", r = 0) : (t = t.slice(0, c), r = t.length - 1 - t.lastIndexOf("/")), i = o, l = 0;
              continue;
            }
          } else if (t.length > 0) {
            t = "", r = 0, i = o, l = 0;
            continue;
          }
        }
        n && (t = t.length > 0 ? t + "/.." : "..", r = 2);
      } else
        t.length > 0 ? t += "/" + e.slice(i + 1, o) : t = e.slice(i + 1, o), r = o - i - 1;
      i = o, l = 0;
    } else a === 46 && l > -1 ? l++ : l = -1;
  }
  return t;
}
function Ve(e) {
  if (typeof e != "string")
    throw new TypeError(
      "Path must be a string. Received " + JSON.stringify(e)
    );
}
const Ma = { cwd: Ba };
function Ba() {
  return "/";
}
function En(e) {
  return !!(e !== null && typeof e == "object" && "href" in e && e.href && "protocol" in e && e.protocol && // @ts-expect-error: indexing is fine.
  e.auth === void 0);
}
function ja(e) {
  if (typeof e == "string")
    e = new URL(e);
  else if (!En(e)) {
    const n = new TypeError(
      'The "path" argument must be of type string or an instance of URL. Received `' + e + "`"
    );
    throw n.code = "ERR_INVALID_ARG_TYPE", n;
  }
  if (e.protocol !== "file:") {
    const n = new TypeError("The URL must be of scheme file");
    throw n.code = "ERR_INVALID_URL_SCHEME", n;
  }
  return Ha(e);
}
function Ha(e) {
  if (e.hostname !== "") {
    const r = new TypeError(
      'File URL host must be "localhost" or empty on darwin'
    );
    throw r.code = "ERR_INVALID_FILE_URL_HOST", r;
  }
  const n = e.pathname;
  let t = -1;
  for (; ++t < n.length; )
    if (n.codePointAt(t) === 37 && n.codePointAt(t + 1) === 50) {
      const r = n.codePointAt(t + 2);
      if (r === 70 || r === 102) {
        const i = new TypeError(
          "File URL path must not include encoded / characters"
        );
        throw i.code = "ERR_INVALID_FILE_URL_PATH", i;
      }
    }
  return decodeURIComponent(n);
}
const un = (
  /** @type {const} */
  [
    "history",
    "path",
    "basename",
    "stem",
    "extname",
    "dirname"
  ]
);
class hr {
  /**
   * Create a new virtual file.
   *
   * `options` is treated as:
   *
   * *   `string` or `Uint8Array` — `{value: options}`
   * *   `URL` — `{path: options}`
   * *   `VFile` — shallow copies its data over to the new file
   * *   `object` — all fields are shallow copied over to the new file
   *
   * Path related fields are set in the following order (least specific to
   * most specific): `history`, `path`, `basename`, `stem`, `extname`,
   * `dirname`.
   *
   * You cannot set `dirname` or `extname` without setting either `history`,
   * `path`, `basename`, or `stem` too.
   *
   * @param {Compatible | null | undefined} [value]
   *   File value.
   * @returns
   *   New instance.
   */
  constructor(n) {
    let t;
    n ? En(n) ? t = { path: n } : typeof n == "string" || Ua(n) ? t = { value: n } : t = n : t = {}, this.cwd = "cwd" in t ? "" : Ma.cwd(), this.data = {}, this.history = [], this.messages = [], this.value, this.map, this.result, this.stored;
    let r = -1;
    for (; ++r < un.length; ) {
      const l = un[r];
      l in t && t[l] !== void 0 && t[l] !== null && (this[l] = l === "history" ? [...t[l]] : t[l]);
    }
    let i;
    for (i in t)
      un.includes(i) || (this[i] = t[i]);
  }
  /**
   * Get the basename (including extname) (example: `'index.min.js'`).
   *
   * @returns {string | undefined}
   *   Basename.
   */
  get basename() {
    return typeof this.path == "string" ? se.basename(this.path) : void 0;
  }
  /**
   * Set basename (including extname) (`'index.min.js'`).
   *
   * Cannot contain path separators (`'/'` on unix, macOS, and browsers, `'\'`
   * on windows).
   * Cannot be nullified (use `file.path = file.dirname` instead).
   *
   * @param {string} basename
   *   Basename.
   * @returns {undefined}
   *   Nothing.
   */
  set basename(n) {
    cn(n, "basename"), sn(n, "basename"), this.path = se.join(this.dirname || "", n);
  }
  /**
   * Get the parent path (example: `'~'`).
   *
   * @returns {string | undefined}
   *   Dirname.
   */
  get dirname() {
    return typeof this.path == "string" ? se.dirname(this.path) : void 0;
  }
  /**
   * Set the parent path (example: `'~'`).
   *
   * Cannot be set if there’s no `path` yet.
   *
   * @param {string | undefined} dirname
   *   Dirname.
   * @returns {undefined}
   *   Nothing.
   */
  set dirname(n) {
    Et(this.basename, "dirname"), this.path = se.join(n || "", this.basename);
  }
  /**
   * Get the extname (including dot) (example: `'.js'`).
   *
   * @returns {string | undefined}
   *   Extname.
   */
  get extname() {
    return typeof this.path == "string" ? se.extname(this.path) : void 0;
  }
  /**
   * Set the extname (including dot) (example: `'.js'`).
   *
   * Cannot contain path separators (`'/'` on unix, macOS, and browsers, `'\'`
   * on windows).
   * Cannot be set if there’s no `path` yet.
   *
   * @param {string | undefined} extname
   *   Extname.
   * @returns {undefined}
   *   Nothing.
   */
  set extname(n) {
    if (sn(n, "extname"), Et(this.dirname, "extname"), n) {
      if (n.codePointAt(0) !== 46)
        throw new Error("`extname` must start with `.`");
      if (n.includes(".", 1))
        throw new Error("`extname` cannot contain multiple dots");
    }
    this.path = se.join(this.dirname, this.stem + (n || ""));
  }
  /**
   * Get the full path (example: `'~/index.min.js'`).
   *
   * @returns {string}
   *   Path.
   */
  get path() {
    return this.history[this.history.length - 1];
  }
  /**
   * Set the full path (example: `'~/index.min.js'`).
   *
   * Cannot be nullified.
   * You can set a file URL (a `URL` object with a `file:` protocol) which will
   * be turned into a path with `url.fileURLToPath`.
   *
   * @param {URL | string} path
   *   Path.
   * @returns {undefined}
   *   Nothing.
   */
  set path(n) {
    En(n) && (n = ja(n)), cn(n, "path"), this.path !== n && this.history.push(n);
  }
  /**
   * Get the stem (basename w/o extname) (example: `'index.min'`).
   *
   * @returns {string | undefined}
   *   Stem.
   */
  get stem() {
    return typeof this.path == "string" ? se.basename(this.path, this.extname) : void 0;
  }
  /**
   * Set the stem (basename w/o extname) (example: `'index.min'`).
   *
   * Cannot contain path separators (`'/'` on unix, macOS, and browsers, `'\'`
   * on windows).
   * Cannot be nullified (use `file.path = file.dirname` instead).
   *
   * @param {string} stem
   *   Stem.
   * @returns {undefined}
   *   Nothing.
   */
  set stem(n) {
    cn(n, "stem"), sn(n, "stem"), this.path = se.join(this.dirname || "", n + (this.extname || ""));
  }
  // Normal prototypal methods.
  /**
   * Create a fatal message for `reason` associated with the file.
   *
   * The `fatal` field of the message is set to `true` (error; file not usable)
   * and the `file` field is set to the current file path.
   * The message is added to the `messages` field on `file`.
   *
   * > 🪦 **Note**: also has obsolete signatures.
   *
   * @overload
   * @param {string} reason
   * @param {MessageOptions | null | undefined} [options]
   * @returns {never}
   *
   * @overload
   * @param {string} reason
   * @param {Node | NodeLike | null | undefined} parent
   * @param {string | null | undefined} [origin]
   * @returns {never}
   *
   * @overload
   * @param {string} reason
   * @param {Point | Position | null | undefined} place
   * @param {string | null | undefined} [origin]
   * @returns {never}
   *
   * @overload
   * @param {string} reason
   * @param {string | null | undefined} [origin]
   * @returns {never}
   *
   * @overload
   * @param {Error | VFileMessage} cause
   * @param {Node | NodeLike | null | undefined} parent
   * @param {string | null | undefined} [origin]
   * @returns {never}
   *
   * @overload
   * @param {Error | VFileMessage} cause
   * @param {Point | Position | null | undefined} place
   * @param {string | null | undefined} [origin]
   * @returns {never}
   *
   * @overload
   * @param {Error | VFileMessage} cause
   * @param {string | null | undefined} [origin]
   * @returns {never}
   *
   * @param {Error | VFileMessage | string} causeOrReason
   *   Reason for message, should use markdown.
   * @param {Node | NodeLike | MessageOptions | Point | Position | string | null | undefined} [optionsOrParentOrPlace]
   *   Configuration (optional).
   * @param {string | null | undefined} [origin]
   *   Place in code where the message originates (example:
   *   `'my-package:my-rule'` or `'my-rule'`).
   * @returns {never}
   *   Never.
   * @throws {VFileMessage}
   *   Message.
   */
  fail(n, t, r) {
    const i = this.message(n, t, r);
    throw i.fatal = !0, i;
  }
  /**
   * Create an info message for `reason` associated with the file.
   *
   * The `fatal` field of the message is set to `undefined` (info; change
   * likely not needed) and the `file` field is set to the current file path.
   * The message is added to the `messages` field on `file`.
   *
   * > 🪦 **Note**: also has obsolete signatures.
   *
   * @overload
   * @param {string} reason
   * @param {MessageOptions | null | undefined} [options]
   * @returns {VFileMessage}
   *
   * @overload
   * @param {string} reason
   * @param {Node | NodeLike | null | undefined} parent
   * @param {string | null | undefined} [origin]
   * @returns {VFileMessage}
   *
   * @overload
   * @param {string} reason
   * @param {Point | Position | null | undefined} place
   * @param {string | null | undefined} [origin]
   * @returns {VFileMessage}
   *
   * @overload
   * @param {string} reason
   * @param {string | null | undefined} [origin]
   * @returns {VFileMessage}
   *
   * @overload
   * @param {Error | VFileMessage} cause
   * @param {Node | NodeLike | null | undefined} parent
   * @param {string | null | undefined} [origin]
   * @returns {VFileMessage}
   *
   * @overload
   * @param {Error | VFileMessage} cause
   * @param {Point | Position | null | undefined} place
   * @param {string | null | undefined} [origin]
   * @returns {VFileMessage}
   *
   * @overload
   * @param {Error | VFileMessage} cause
   * @param {string | null | undefined} [origin]
   * @returns {VFileMessage}
   *
   * @param {Error | VFileMessage | string} causeOrReason
   *   Reason for message, should use markdown.
   * @param {Node | NodeLike | MessageOptions | Point | Position | string | null | undefined} [optionsOrParentOrPlace]
   *   Configuration (optional).
   * @param {string | null | undefined} [origin]
   *   Place in code where the message originates (example:
   *   `'my-package:my-rule'` or `'my-rule'`).
   * @returns {VFileMessage}
   *   Message.
   */
  info(n, t, r) {
    const i = this.message(n, t, r);
    return i.fatal = void 0, i;
  }
  /**
   * Create a message for `reason` associated with the file.
   *
   * The `fatal` field of the message is set to `false` (warning; change may be
   * needed) and the `file` field is set to the current file path.
   * The message is added to the `messages` field on `file`.
   *
   * > 🪦 **Note**: also has obsolete signatures.
   *
   * @overload
   * @param {string} reason
   * @param {MessageOptions | null | undefined} [options]
   * @returns {VFileMessage}
   *
   * @overload
   * @param {string} reason
   * @param {Node | NodeLike | null | undefined} parent
   * @param {string | null | undefined} [origin]
   * @returns {VFileMessage}
   *
   * @overload
   * @param {string} reason
   * @param {Point | Position | null | undefined} place
   * @param {string | null | undefined} [origin]
   * @returns {VFileMessage}
   *
   * @overload
   * @param {string} reason
   * @param {string | null | undefined} [origin]
   * @returns {VFileMessage}
   *
   * @overload
   * @param {Error | VFileMessage} cause
   * @param {Node | NodeLike | null | undefined} parent
   * @param {string | null | undefined} [origin]
   * @returns {VFileMessage}
   *
   * @overload
   * @param {Error | VFileMessage} cause
   * @param {Point | Position | null | undefined} place
   * @param {string | null | undefined} [origin]
   * @returns {VFileMessage}
   *
   * @overload
   * @param {Error | VFileMessage} cause
   * @param {string | null | undefined} [origin]
   * @returns {VFileMessage}
   *
   * @param {Error | VFileMessage | string} causeOrReason
   *   Reason for message, should use markdown.
   * @param {Node | NodeLike | MessageOptions | Point | Position | string | null | undefined} [optionsOrParentOrPlace]
   *   Configuration (optional).
   * @param {string | null | undefined} [origin]
   *   Place in code where the message originates (example:
   *   `'my-package:my-rule'` or `'my-rule'`).
   * @returns {VFileMessage}
   *   Message.
   */
  message(n, t, r) {
    const i = new K(
      // @ts-expect-error: the overloads are fine.
      n,
      t,
      r
    );
    return this.path && (i.name = this.path + ":" + i.name, i.file = this.path), i.fatal = !1, this.messages.push(i), i;
  }
  /**
   * Serialize the file.
   *
   * > **Note**: which encodings are supported depends on the engine.
   * > For info on Node.js, see:
   * > <https://nodejs.org/api/util.html#whatwg-supported-encodings>.
   *
   * @param {string | null | undefined} [encoding='utf8']
   *   Character encoding to understand `value` as when it’s a `Uint8Array`
   *   (default: `'utf-8'`).
   * @returns {string}
   *   Serialized file.
   */
  toString(n) {
    return this.value === void 0 ? "" : typeof this.value == "string" ? this.value : new TextDecoder(n || void 0).decode(this.value);
  }
}
function sn(e, n) {
  if (e && e.includes(se.sep))
    throw new Error(
      "`" + n + "` cannot be a path: did not expect `" + se.sep + "`"
    );
}
function cn(e, n) {
  if (!e)
    throw new Error("`" + n + "` cannot be empty");
}
function Et(e, n) {
  if (!e)
    throw new Error("Setting `" + n + "` requires `path` to be set too");
}
function Ua(e) {
  return !!(e && typeof e == "object" && "byteLength" in e && "byteOffset" in e);
}
const Va = (
  /**
   * @type {new <Parameters extends Array<unknown>, Result>(property: string | symbol) => (...parameters: Parameters) => Result}
   */
  /** @type {unknown} */
  /**
   * @this {Function}
   * @param {string | symbol} property
   * @returns {(...parameters: Array<unknown>) => unknown}
   */
  (function(e) {
    const r = (
      /** @type {Record<string | symbol, Function>} */
      // Prototypes do exist.
      // type-coverage:ignore-next-line
      this.constructor.prototype
    ), i = r[e], l = function() {
      return i.apply(l, arguments);
    };
    return Object.setPrototypeOf(l, r), l;
  })
), qa = {}.hasOwnProperty;
class Bn extends Va {
  /**
   * Create a processor.
   */
  constructor() {
    super("copy"), this.Compiler = void 0, this.Parser = void 0, this.attachers = [], this.compiler = void 0, this.freezeIndex = -1, this.frozen = void 0, this.namespace = {}, this.parser = void 0, this.transformers = za();
  }
  /**
   * Copy a processor.
   *
   * @deprecated
   *   This is a private internal method and should not be used.
   * @returns {Processor<ParseTree, HeadTree, TailTree, CompileTree, CompileResult>}
   *   New *unfrozen* processor ({@linkcode Processor}) that is
   *   configured to work the same as its ancestor.
   *   When the descendant processor is configured in the future it does not
   *   affect the ancestral processor.
   */
  copy() {
    const n = (
      /** @type {Processor<ParseTree, HeadTree, TailTree, CompileTree, CompileResult>} */
      new Bn()
    );
    let t = -1;
    for (; ++t < this.attachers.length; ) {
      const r = this.attachers[t];
      n.use(...r);
    }
    return n.data(an(!0, {}, this.namespace)), n;
  }
  /**
   * Configure the processor with info available to all plugins.
   * Information is stored in an object.
   *
   * Typically, options can be given to a specific plugin, but sometimes it
   * makes sense to have information shared with several plugins.
   * For example, a list of HTML elements that are self-closing, which is
   * needed during all phases.
   *
   * > **Note**: setting information cannot occur on *frozen* processors.
   * > Call the processor first to create a new unfrozen processor.
   *
   * > **Note**: to register custom data in TypeScript, augment the
   * > {@linkcode Data} interface.
   *
   * @example
   *   This example show how to get and set info:
   *
   *   ```js
   *   import {unified} from 'unified'
   *
   *   const processor = unified().data('alpha', 'bravo')
   *
   *   processor.data('alpha') // => 'bravo'
   *
   *   processor.data() // => {alpha: 'bravo'}
   *
   *   processor.data({charlie: 'delta'})
   *
   *   processor.data() // => {charlie: 'delta'}
   *   ```
   *
   * @template {keyof Data} Key
   *
   * @overload
   * @returns {Data}
   *
   * @overload
   * @param {Data} dataset
   * @returns {Processor<ParseTree, HeadTree, TailTree, CompileTree, CompileResult>}
   *
   * @overload
   * @param {Key} key
   * @returns {Data[Key]}
   *
   * @overload
   * @param {Key} key
   * @param {Data[Key]} value
   * @returns {Processor<ParseTree, HeadTree, TailTree, CompileTree, CompileResult>}
   *
   * @param {Data | Key} [key]
   *   Key to get or set, or entire dataset to set, or nothing to get the
   *   entire dataset (optional).
   * @param {Data[Key]} [value]
   *   Value to set (optional).
   * @returns {unknown}
   *   The current processor when setting, the value at `key` when getting, or
   *   the entire dataset when getting without key.
   */
  data(n, t) {
    return typeof n == "string" ? arguments.length === 2 ? (hn("data", this.frozen), this.namespace[n] = t, this) : qa.call(this.namespace, n) && this.namespace[n] || void 0 : n ? (hn("data", this.frozen), this.namespace = n, this) : this.namespace;
  }
  /**
   * Freeze a processor.
   *
   * Frozen processors are meant to be extended and not to be configured
   * directly.
   *
   * When a processor is frozen it cannot be unfrozen.
   * New processors working the same way can be created by calling the
   * processor.
   *
   * It’s possible to freeze processors explicitly by calling `.freeze()`.
   * Processors freeze automatically when `.parse()`, `.run()`, `.runSync()`,
   * `.stringify()`, `.process()`, or `.processSync()` are called.
   *
   * @returns {Processor<ParseTree, HeadTree, TailTree, CompileTree, CompileResult>}
   *   The current processor.
   */
  freeze() {
    if (this.frozen)
      return this;
    const n = (
      /** @type {Processor} */
      /** @type {unknown} */
      this
    );
    for (; ++this.freezeIndex < this.attachers.length; ) {
      const [t, ...r] = this.attachers[this.freezeIndex];
      if (r[0] === !1)
        continue;
      r[0] === !0 && (r[0] = void 0);
      const i = t.call(n, ...r);
      typeof i == "function" && this.transformers.use(i);
    }
    return this.frozen = !0, this.freezeIndex = Number.POSITIVE_INFINITY, this;
  }
  /**
   * Parse text to a syntax tree.
   *
   * > **Note**: `parse` freezes the processor if not already *frozen*.
   *
   * > **Note**: `parse` performs the parse phase, not the run phase or other
   * > phases.
   *
   * @param {Compatible | undefined} [file]
   *   file to parse (optional); typically `string` or `VFile`; any value
   *   accepted as `x` in `new VFile(x)`.
   * @returns {ParseTree extends undefined ? Node : ParseTree}
   *   Syntax tree representing `file`.
   */
  parse(n) {
    this.freeze();
    const t = Ye(n), r = this.parser || this.Parser;
    return pn("parse", r), r(String(t), t);
  }
  /**
   * Process the given file as configured on the processor.
   *
   * > **Note**: `process` freezes the processor if not already *frozen*.
   *
   * > **Note**: `process` performs the parse, run, and stringify phases.
   *
   * @overload
   * @param {Compatible | undefined} file
   * @param {ProcessCallback<VFileWithOutput<CompileResult>>} done
   * @returns {undefined}
   *
   * @overload
   * @param {Compatible | undefined} [file]
   * @returns {Promise<VFileWithOutput<CompileResult>>}
   *
   * @param {Compatible | undefined} [file]
   *   File (optional); typically `string` or `VFile`]; any value accepted as
   *   `x` in `new VFile(x)`.
   * @param {ProcessCallback<VFileWithOutput<CompileResult>> | undefined} [done]
   *   Callback (optional).
   * @returns {Promise<VFile> | undefined}
   *   Nothing if `done` is given.
   *   Otherwise a promise, rejected with a fatal error or resolved with the
   *   processed file.
   *
   *   The parsed, transformed, and compiled value is available at
   *   `file.value` (see note).
   *
   *   > **Note**: unified typically compiles by serializing: most
   *   > compilers return `string` (or `Uint8Array`).
   *   > Some compilers, such as the one configured with
   *   > [`rehype-react`][rehype-react], return other values (in this case, a
   *   > React tree).
   *   > If you’re using a compiler that doesn’t serialize, expect different
   *   > result values.
   *   >
   *   > To register custom results in TypeScript, add them to
   *   > {@linkcode CompileResultMap}.
   *
   *   [rehype-react]: https://github.com/rehypejs/rehype-react
   */
  process(n, t) {
    const r = this;
    return this.freeze(), pn("process", this.parser || this.Parser), fn("process", this.compiler || this.Compiler), t ? i(void 0, t) : new Promise(i);
    function i(l, o) {
      const a = Ye(n), c = (
        /** @type {HeadTree extends undefined ? Node : HeadTree} */
        /** @type {unknown} */
        r.parse(a)
      );
      r.run(c, a, function(s, f, d) {
        if (s || !f || !d)
          return u(s);
        const p = (
          /** @type {CompileTree extends undefined ? Node : CompileTree} */
          /** @type {unknown} */
          f
        ), w = r.stringify(p, d);
        Ya(w) ? d.value = w : d.result = w, u(
          s,
          /** @type {VFileWithOutput<CompileResult>} */
          d
        );
      });
      function u(s, f) {
        s || !f ? o(s) : l ? l(f) : t(void 0, f);
      }
    }
  }
  /**
   * Process the given file as configured on the processor.
   *
   * An error is thrown if asynchronous transforms are configured.
   *
   * > **Note**: `processSync` freezes the processor if not already *frozen*.
   *
   * > **Note**: `processSync` performs the parse, run, and stringify phases.
   *
   * @param {Compatible | undefined} [file]
   *   File (optional); typically `string` or `VFile`; any value accepted as
   *   `x` in `new VFile(x)`.
   * @returns {VFileWithOutput<CompileResult>}
   *   The processed file.
   *
   *   The parsed, transformed, and compiled value is available at
   *   `file.value` (see note).
   *
   *   > **Note**: unified typically compiles by serializing: most
   *   > compilers return `string` (or `Uint8Array`).
   *   > Some compilers, such as the one configured with
   *   > [`rehype-react`][rehype-react], return other values (in this case, a
   *   > React tree).
   *   > If you’re using a compiler that doesn’t serialize, expect different
   *   > result values.
   *   >
   *   > To register custom results in TypeScript, add them to
   *   > {@linkcode CompileResultMap}.
   *
   *   [rehype-react]: https://github.com/rehypejs/rehype-react
   */
  processSync(n) {
    let t = !1, r;
    return this.freeze(), pn("processSync", this.parser || this.Parser), fn("processSync", this.compiler || this.Compiler), this.process(n, i), Tt("processSync", "process", t), r;
    function i(l, o) {
      t = !0, St(l), r = o;
    }
  }
  /**
   * Run *transformers* on a syntax tree.
   *
   * > **Note**: `run` freezes the processor if not already *frozen*.
   *
   * > **Note**: `run` performs the run phase, not other phases.
   *
   * @overload
   * @param {HeadTree extends undefined ? Node : HeadTree} tree
   * @param {RunCallback<TailTree extends undefined ? Node : TailTree>} done
   * @returns {undefined}
   *
   * @overload
   * @param {HeadTree extends undefined ? Node : HeadTree} tree
   * @param {Compatible | undefined} file
   * @param {RunCallback<TailTree extends undefined ? Node : TailTree>} done
   * @returns {undefined}
   *
   * @overload
   * @param {HeadTree extends undefined ? Node : HeadTree} tree
   * @param {Compatible | undefined} [file]
   * @returns {Promise<TailTree extends undefined ? Node : TailTree>}
   *
   * @param {HeadTree extends undefined ? Node : HeadTree} tree
   *   Tree to transform and inspect.
   * @param {(
   *   RunCallback<TailTree extends undefined ? Node : TailTree> |
   *   Compatible
   * )} [file]
   *   File associated with `node` (optional); any value accepted as `x` in
   *   `new VFile(x)`.
   * @param {RunCallback<TailTree extends undefined ? Node : TailTree>} [done]
   *   Callback (optional).
   * @returns {Promise<TailTree extends undefined ? Node : TailTree> | undefined}
   *   Nothing if `done` is given.
   *   Otherwise, a promise rejected with a fatal error or resolved with the
   *   transformed tree.
   */
  run(n, t, r) {
    It(n), this.freeze();
    const i = this.transformers;
    return !r && typeof t == "function" && (r = t, t = void 0), r ? l(void 0, r) : new Promise(l);
    function l(o, a) {
      const c = Ye(t);
      i.run(n, c, u);
      function u(s, f, d) {
        const p = (
          /** @type {TailTree extends undefined ? Node : TailTree} */
          f || n
        );
        s ? a(s) : o ? o(p) : r(void 0, p, d);
      }
    }
  }
  /**
   * Run *transformers* on a syntax tree.
   *
   * An error is thrown if asynchronous transforms are configured.
   *
   * > **Note**: `runSync` freezes the processor if not already *frozen*.
   *
   * > **Note**: `runSync` performs the run phase, not other phases.
   *
   * @param {HeadTree extends undefined ? Node : HeadTree} tree
   *   Tree to transform and inspect.
   * @param {Compatible | undefined} [file]
   *   File associated with `node` (optional); any value accepted as `x` in
   *   `new VFile(x)`.
   * @returns {TailTree extends undefined ? Node : TailTree}
   *   Transformed tree.
   */
  runSync(n, t) {
    let r = !1, i;
    return this.run(n, t, l), Tt("runSync", "run", r), i;
    function l(o, a) {
      St(o), i = a, r = !0;
    }
  }
  /**
   * Compile a syntax tree.
   *
   * > **Note**: `stringify` freezes the processor if not already *frozen*.
   *
   * > **Note**: `stringify` performs the stringify phase, not the run phase
   * > or other phases.
   *
   * @param {CompileTree extends undefined ? Node : CompileTree} tree
   *   Tree to compile.
   * @param {Compatible | undefined} [file]
   *   File associated with `node` (optional); any value accepted as `x` in
   *   `new VFile(x)`.
   * @returns {CompileResult extends undefined ? Value : CompileResult}
   *   Textual representation of the tree (see note).
   *
   *   > **Note**: unified typically compiles by serializing: most compilers
   *   > return `string` (or `Uint8Array`).
   *   > Some compilers, such as the one configured with
   *   > [`rehype-react`][rehype-react], return other values (in this case, a
   *   > React tree).
   *   > If you’re using a compiler that doesn’t serialize, expect different
   *   > result values.
   *   >
   *   > To register custom results in TypeScript, add them to
   *   > {@linkcode CompileResultMap}.
   *
   *   [rehype-react]: https://github.com/rehypejs/rehype-react
   */
  stringify(n, t) {
    this.freeze();
    const r = Ye(t), i = this.compiler || this.Compiler;
    return fn("stringify", i), It(n), i(n, r);
  }
  /**
   * Configure the processor to use a plugin, a list of usable values, or a
   * preset.
   *
   * If the processor is already using a plugin, the previous plugin
   * configuration is changed based on the options that are passed in.
   * In other words, the plugin is not added a second time.
   *
   * > **Note**: `use` cannot be called on *frozen* processors.
   * > Call the processor first to create a new unfrozen processor.
   *
   * @example
   *   There are many ways to pass plugins to `.use()`.
   *   This example gives an overview:
   *
   *   ```js
   *   import {unified} from 'unified'
   *
   *   unified()
   *     // Plugin with options:
   *     .use(pluginA, {x: true, y: true})
   *     // Passing the same plugin again merges configuration (to `{x: true, y: false, z: true}`):
   *     .use(pluginA, {y: false, z: true})
   *     // Plugins:
   *     .use([pluginB, pluginC])
   *     // Two plugins, the second with options:
   *     .use([pluginD, [pluginE, {}]])
   *     // Preset with plugins and settings:
   *     .use({plugins: [pluginF, [pluginG, {}]], settings: {position: false}})
   *     // Settings only:
   *     .use({settings: {position: false}})
   *   ```
   *
   * @template {Array<unknown>} [Parameters=[]]
   * @template {Node | string | undefined} [Input=undefined]
   * @template [Output=Input]
   *
   * @overload
   * @param {Preset | null | undefined} [preset]
   * @returns {Processor<ParseTree, HeadTree, TailTree, CompileTree, CompileResult>}
   *
   * @overload
   * @param {PluggableList} list
   * @returns {Processor<ParseTree, HeadTree, TailTree, CompileTree, CompileResult>}
   *
   * @overload
   * @param {Plugin<Parameters, Input, Output>} plugin
   * @param {...(Parameters | [boolean])} parameters
   * @returns {UsePlugin<ParseTree, HeadTree, TailTree, CompileTree, CompileResult, Input, Output>}
   *
   * @param {PluggableList | Plugin | Preset | null | undefined} value
   *   Usable value.
   * @param {...unknown} parameters
   *   Parameters, when a plugin is given as a usable value.
   * @returns {Processor<ParseTree, HeadTree, TailTree, CompileTree, CompileResult>}
   *   Current processor.
   */
  use(n, ...t) {
    const r = this.attachers, i = this.namespace;
    if (hn("use", this.frozen), n != null) if (typeof n == "function")
      c(n, t);
    else if (typeof n == "object")
      Array.isArray(n) ? a(n) : o(n);
    else
      throw new TypeError("Expected usable value, not `" + n + "`");
    return this;
    function l(u) {
      if (typeof u == "function")
        c(u, []);
      else if (typeof u == "object")
        if (Array.isArray(u)) {
          const [s, ...f] = (
            /** @type {PluginTuple<Array<unknown>>} */
            u
          );
          c(s, f);
        } else
          o(u);
      else
        throw new TypeError("Expected usable value, not `" + u + "`");
    }
    function o(u) {
      if (!("plugins" in u) && !("settings" in u))
        throw new Error(
          "Expected usable value but received an empty preset, which is probably a mistake: presets typically come with `plugins` and sometimes with `settings`, but this has neither"
        );
      a(u.plugins), u.settings && (i.settings = an(!0, i.settings, u.settings));
    }
    function a(u) {
      let s = -1;
      if (u != null) if (Array.isArray(u))
        for (; ++s < u.length; ) {
          const f = u[s];
          l(f);
        }
      else
        throw new TypeError("Expected a list of plugins, not `" + u + "`");
    }
    function c(u, s) {
      let f = -1, d = -1;
      for (; ++f < r.length; )
        if (r[f][0] === u) {
          d = f;
          break;
        }
      if (d === -1)
        r.push([u, ...s]);
      else if (s.length > 0) {
        let [p, ...w] = s;
        const C = r[d][1];
        Cn(C) && Cn(p) && (p = an(!0, C, p)), r[d] = [u, p, ...w];
      }
    }
  }
}
const $a = new Bn().freeze();
function pn(e, n) {
  if (typeof n != "function")
    throw new TypeError("Cannot `" + e + "` without `parser`");
}
function fn(e, n) {
  if (typeof n != "function")
    throw new TypeError("Cannot `" + e + "` without `compiler`");
}
function hn(e, n) {
  if (n)
    throw new Error(
      "Cannot call `" + e + "` on a frozen processor.\nCreate a new processor first, by calling it: use `processor()` instead of `processor`."
    );
}
function It(e) {
  if (!Cn(e) || typeof e.type != "string")
    throw new TypeError("Expected node, got `" + e + "`");
}
function Tt(e, n, t) {
  if (!t)
    throw new Error(
      "`" + e + "` finished async. Use `" + n + "` instead"
    );
}
function Ye(e) {
  return Wa(e) ? e : new hr(e);
}
function Wa(e) {
  return !!(e && typeof e == "object" && "message" in e && "messages" in e);
}
function Ya(e) {
  return typeof e == "string" || Xa(e);
}
function Xa(e) {
  return !!(e && typeof e == "object" && "byteLength" in e && "byteOffset" in e);
}
const Qa = "https://github.com/remarkjs/react-markdown/blob/main/changelog.md", At = [], Pt = { allowDangerousHtml: !0 }, Ka = /^(https?|ircs?|mailto|xmpp)$/i, Ga = [
  { from: "astPlugins", id: "remove-buggy-html-in-markdown-parser" },
  { from: "allowDangerousHtml", id: "remove-buggy-html-in-markdown-parser" },
  {
    from: "allowNode",
    id: "replace-allownode-allowedtypes-and-disallowedtypes",
    to: "allowElement"
  },
  {
    from: "allowedTypes",
    id: "replace-allownode-allowedtypes-and-disallowedtypes",
    to: "allowedElements"
  },
  {
    from: "disallowedTypes",
    id: "replace-allownode-allowedtypes-and-disallowedtypes",
    to: "disallowedElements"
  },
  { from: "escapeHtml", id: "remove-buggy-html-in-markdown-parser" },
  { from: "includeElementIndex", id: "#remove-includeelementindex" },
  {
    from: "includeNodeIndex",
    id: "change-includenodeindex-to-includeelementindex"
  },
  { from: "linkTarget", id: "remove-linktarget" },
  { from: "plugins", id: "change-plugins-to-remarkplugins", to: "remarkPlugins" },
  { from: "rawSourcePos", id: "#remove-rawsourcepos" },
  { from: "renderers", id: "change-renderers-to-components", to: "components" },
  { from: "source", id: "change-source-to-children", to: "children" },
  { from: "sourcePos", id: "#remove-sourcepos" },
  { from: "transformImageUri", id: "#add-urltransform", to: "urlTransform" },
  { from: "transformLinkUri", id: "#add-urltransform", to: "urlTransform" }
];
function vt(e) {
  const n = Ja(e), t = Za(e);
  return eu(n.runSync(n.parse(t), t), e);
}
function Ja(e) {
  const n = e.rehypePlugins || At, t = e.remarkPlugins || At, r = e.remarkRehypeOptions ? { ...e.remarkRehypeOptions, ...Pt } : Pt;
  return $a().use(No).use(t).use(Aa, r).use(n);
}
function Za(e) {
  const n = e.children || "", t = new hr();
  return typeof n == "string" && (t.value = n), t;
}
function eu(e, n) {
  const t = n.allowedElements, r = n.allowElement, i = n.components, l = n.disallowedElements, o = n.skipHtml, a = n.unwrapDisallowed, c = n.urlTransform || nu;
  for (const s of Ga)
    Object.hasOwn(n, s.from) && ("" + s.from + (s.to ? "use `" + s.to + "` instead" : "remove it") + Qa + s.id, void 0);
  return n.className && (e = {
    type: "element",
    tagName: "div",
    properties: { className: n.className },
    // Assume no doctypes.
    children: (
      /** @type {Array<ElementContent>} */
      e.type === "root" ? e.children : [e]
    )
  }), fr(e, u), ci(e, {
    Fragment: Cr,
    // @ts-expect-error
    // React components are allowed to return numbers,
    // but not according to the types in hast-util-to-jsx-runtime
    components: i,
    ignoreInvalidStyle: !0,
    jsx: F,
    jsxs: ue,
    passKeys: !0,
    passNode: !0
  });
  function u(s, f, d) {
    if (s.type === "raw" && d && typeof f == "number")
      return o ? d.children.splice(f, 1) : d.children[f] = { type: "text", value: s.value }, f;
    if (s.type === "element") {
      let p;
      for (p in tn)
        if (Object.hasOwn(tn, p) && Object.hasOwn(s.properties, p)) {
          const w = s.properties[p], C = tn[p];
          (C === null || C.includes(s.tagName)) && (s.properties[p] = c(String(w || ""), p, s));
        }
    }
    if (s.type === "element") {
      let p = t ? !t.includes(s.tagName) : l ? l.includes(s.tagName) : !1;
      if (!p && r && typeof f == "number" && (p = !r(s, f, d)), p && d && typeof f == "number")
        return a && s.children ? d.children.splice(f, 1, ...s.children) : d.children.splice(f, 1), f;
    }
  }
}
function nu(e) {
  const n = e.indexOf(":"), t = e.indexOf("?"), r = e.indexOf("#"), i = e.indexOf("/");
  return (
    // If there is no protocol, it’s relative.
    n === -1 || // If the first colon is after a `?`, `#`, or `/`, it’s not a protocol.
    i !== -1 && n > i || t !== -1 && n > t || r !== -1 && n > r || // It is a protocol, it should be allowed.
    Ka.test(e.slice(0, n)) ? e : ""
  );
}
const tu = ({ docUrl: e }) => {
  const [n, t] = Ir(e, {
    suspense: !0
  }), [r, i] = Ar(""), l = Pr(null);
  vr(() => {
    l.current?.scrollIntoView({ behavior: "smooth" });
  }, [n?.messages]);
  const o = () => {
    if (!r.trim())
      return;
    const a = {
      id: `msg-${Date.now()}-${Math.random()}`,
      role: "user",
      type: "text",
      content: r,
      timestamp: Date.now()
    };
    t((c) => {
      c.messages || (c.messages = []), c.messages.push(a);
    }), i("");
  };
  return n ? /* @__PURE__ */ ue("div", { className: "h-full w-full flex flex-col", children: [
    /* @__PURE__ */ ue("div", { className: "flex items-center gap-2 px-4 py-2 border-b", children: [
      /* @__PURE__ */ F(Or, { size: 16 }),
      /* @__PURE__ */ F("span", { className: "font-semibold", children: "Chat" })
    ] }),
    n.agentDocUrls && n.agentDocUrls.length > 0 && /* @__PURE__ */ F("div", { className: "px-4 py-2 border-b bg-base-200", children: /* @__PURE__ */ ue("div", { className: "flex items-center gap-2 text-sm", children: [
      /* @__PURE__ */ F(Dr, { size: 14 }),
      /* @__PURE__ */ F("span", { className: "font-medium", children: "Attached agents:" }),
      /* @__PURE__ */ F("div", { className: "flex gap-2 flex-wrap", children: n.agentDocUrls.map((a, c) => {
        const { documentId: u } = Er(a);
        return /* @__PURE__ */ ue(
          "a",
          {
            className: "badge badge-sm badge-primary cursor-pointer",
            title: a,
            href: `#doc=${u}&tool=bot`,
            children: [
              "Agent ",
              c + 1
            ]
          },
          a
        );
      }) })
    ] }) }),
    /* @__PURE__ */ ue("div", { className: "flex-1 overflow-y-auto flex flex-col p-4 gap-1 min-h-0", children: [
      n.messages.map((a, c) => {
        if (a.role === "user")
          return /* @__PURE__ */ F("div", { className: "chat chat-end", children: /* @__PURE__ */ F("div", { className: "chat-bubble chat-bubble-primary", children: /* @__PURE__ */ F(vt, { children: a.content }) }) }, a.id || c);
        if (a.type === "thinking")
          return a.inProgress && !a.content ? null : /* @__PURE__ */ F("div", { className: "chat chat-start", children: /* @__PURE__ */ F("div", { className: "chat-bubble chat-bubble-info text-info-content", children: /* @__PURE__ */ ue("div", { className: "flex items-center gap-2", children: [
            /* @__PURE__ */ F("span", { className: "font-medium", children: a.description }),
            a.inProgress && /* @__PURE__ */ F("span", { className: "loading loading-dots loading-xs" })
          ] }) }) }, a.id || c);
        if (a.type === "action") {
          if (!a.actionId)
            return null;
          const u = a.status === "success" ? "✓" : a.status === "error" ? "✗" : /* @__PURE__ */ F("span", { className: "loading loading-dots loading-xs" }), s = a.status === "success" ? "chat-bubble-success" : a.status === "error" ? "chat-bubble-error" : "chat-bubble-warning";
          return /* @__PURE__ */ F("div", { className: "chat chat-start", children: /* @__PURE__ */ ue("div", { className: `chat-bubble ${s}`, children: [
            /* @__PURE__ */ ue("div", { className: "flex items-center gap-2", children: [
              /* @__PURE__ */ F("span", { children: a.description }),
              /* @__PURE__ */ F("span", { children: u })
            ] }),
            a.error && /* @__PURE__ */ F("div", { className: "text-xs opacity-80 mt-1", children: a.error })
          ] }) }, a.id || c);
        }
        return a.type === "text" ? !a.content || !a.content.trim() ? null : /* @__PURE__ */ F("div", { className: "chat chat-start", children: /* @__PURE__ */ F("div", { className: "chat-bubble", children: /* @__PURE__ */ F(vt, { children: a.content }) }) }, a.id || c) : null;
      }),
      /* @__PURE__ */ F("div", { ref: l })
    ] }),
    /* @__PURE__ */ F("div", { className: "flex flex-col gap-2 p-2", children: /* @__PURE__ */ ue("div", { className: "relative", children: [
      /* @__PURE__ */ F(
        "textarea",
        {
          value: r,
          className: "textarea textarea-bordered w-full h-20 resize-none",
          onChange: (a) => i(a.target.value),
          onKeyDown: (a) => {
            a.key === "Enter" && !a.shiftKey && (a.preventDefault(), r.trim() && o());
          },
          placeholder: "Type your message..."
        }
      ),
      /* @__PURE__ */ F(
        "button",
        {
          onClick: o,
          className: "btn btn-ghost btn-sm absolute bottom-2 right-2 h-8 w-8 min-h-0 p-0",
          disabled: !r.trim(),
          children: /* @__PURE__ */ F(_r, { size: 16 })
        }
      )
    ] }) })
  ] }) : /* @__PURE__ */ F("div", { className: "flex justify-center items-center h-full p-4", children: /* @__PURE__ */ F("div", { className: "alert", children: /* @__PURE__ */ F("span", { children: "Loading..." }) }) });
}, uu = Tr(tu);
export {
  uu as renderChat
};
