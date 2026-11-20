import{K as e,Vt as t}from"./CloseCircleFilled-CKdnx5CV.js";var n=`accept acceptcharset accesskey action allowfullscreen allowtransparency
alt async autocomplete autofocus autoplay capture cellpadding cellspacing challenge
charset checked classid classname colspan cols content contenteditable contextmenu
controls coords crossorigin data datetime default defer dir disabled download draggable
enctype form formaction formenctype formmethod formnovalidate formtarget frameborder
headers height hidden high href hreflang htmlfor for httpequiv icon id inputmode integrity
is keyparams keytype kind label lang list loop low manifest marginheight marginwidth max maxlength media
mediagroup method min minlength multiple muted name novalidate nonce open
optimum pattern placeholder poster preload radiogroup readonly rel required
reversed role rowspan rows sandbox scope scoped scrolling seamless selected
shape size sizes span spellcheck src srcdoc srclang srcset start step style
summary tabindex target title type usemap value width wmode wrap onCopy onCut onPaste onCompositionend onCompositionstart onCompositionupdate onKeydown
    onKeypress onKeyup onFocus onBlur onChange onInput onSubmit onClick onContextmenu onDoubleclick onDblclick
    onDrag onDragend onDragenter onDragexit onDragleave onDragover onDragstart onDrop onMousedown
    onMouseenter onMouseleave onMousemove onMouseout onMouseover onMouseup onSelect onTouchcancel
    onTouchend onTouchmove onTouchstart onTouchstartPassive onTouchmovePassive onScroll onWheel onAbort onCanplay onCanplaythrough
    onDurationchange onEmptied onEncrypted onEnded onError onLoadeddata onLoadedmetadata
    onLoadstart onPause onPlay onPlaying onProgress onRatechange onSeeked onSeeking onStalled onSuspend onTimeupdate onVolumechange onWaiting onLoad onError`.split(/[\s\n]+/),r=`aria-`,i=`data-`;function a(e,t){return e.indexOf(t)===0}function o(e){let o=arguments.length>1&&arguments[1]!==void 0&&arguments[1],s;s=o===!1?{aria:!0,data:!0,attr:!0}:o===!0?{aria:!0}:t({},o);let c={};return Object.keys(e).forEach(t=>{(s.aria&&(t===`role`||a(t,r))||s.data&&a(t,i)||s.attr&&(n.includes(t)||n.includes(t.toLowerCase())))&&(c[t]=e[t])}),c}var s=()=>e()&&window.document.documentElement,c=t=>{if(e()&&window.document.documentElement){let e=Array.isArray(t)?t:[t],{documentElement:n}=window.document;return e.some(e=>e in n.style)}return!1},l=(e,t)=>{if(!c(e))return!1;let n=document.createElement(`div`),r=n.style[e];return n.style[e]=t,n.style[e]!==r};function u(e,t){return!Array.isArray(e)&&t!==void 0?l(e,t):c(e)}var d,f=()=>{if(!s())return!1;if(d!==void 0)return d;let e=document.createElement(`div`);return e.style.display=`flex`,e.style.flexDirection=`column`,e.style.rowGap=`1px`,e.appendChild(document.createElement(`div`)),e.appendChild(document.createElement(`div`)),document.body.appendChild(e),d=e.scrollHeight===1,document.body.removeChild(e),d};export{o as i,f as n,u as r,s as t};