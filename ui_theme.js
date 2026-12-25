(() => {
  if (window.__XIAOYA_UI_THEME__) return;

  const ICONS = {
    download:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7.5 10.5 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/></svg>',
    refresh:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 12a8.5 8.5 0 1 1-2.49-6.01"/><polyline points="20.5 3.5 20.5 9 15 9"/></svg>',
    close:
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    folder:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 18.5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5.5a2 2 0 0 1 2-2h5l2 2.5h9a2 2 0 0 1 2 2z"/></svg>',
    list:
      '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="8" y1="6.5" x2="20" y2="6.5"/><line x1="8" y1="12" x2="20" y2="12"/><line x1="8" y1="17.5" x2="20" y2="17.5"/><circle cx="4.2" cy="6.5" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.2" cy="12" r="1.1" fill="currentColor" stroke="none"/><circle cx="4.2" cy="17.5" r="1.1" fill="currentColor" stroke="none"/></svg>',
    file:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 2.5H7A2.5 2.5 0 0 0 4.5 5v14A2.5 2.5 0 0 0 7 21.5h10a2.5 2.5 0 0 0 2.5-2.5V8z"/><polyline points="14 2.5 14 8 19.5 8"/><line x1="8.5" y1="13" x2="15.5" y2="13"/><line x1="8.5" y1="16.5" x2="13" y2="16.5"/></svg>',
    slides:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="12.5" rx="2.5"/><line x1="8" y1="20" x2="16" y2="20"/><line x1="12" y1="16.5" x2="12" y2="20"/></svg>',
    summary:
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 19.5A2.5 2.5 0 0 1 7 17h12.5"/><path d="M7 2.5h12.5v19H7A2.5 2.5 0 0 1 4.5 19V5A2.5 2.5 0 0 1 7 2.5z"/><line x1="9" y1="7.5" x2="15.5" y2="7.5"/><line x1="9" y1="11.5" x2="14" y2="11.5"/></svg>',
    lock:
      '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    external:
      '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
  };

  /* --------------------------------------------------------------------------
   * Apple iOS 26 / macOS 26 Liquid Glass Optical Engine (ported from 0kzh/glisse)
   * -------------------------------------------------------------------------- */

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  const BEZEL_LUT = (() => {
    const samples = new Float32Array(256);
    let most = 0;
    for (let i = 0; i < samples.length; i += 1) {
      const t = Math.max(0.004, i / (samples.length - 1));
      const surface = Math.pow(1 - Math.pow(1 - t, 4), 0.25);
      const incident = Math.atan(Math.pow(1 - t, 3) / Math.pow(surface, 3));
      const refracted = Math.asin(Math.sin(incident) / 1.5);
      samples[i] = Math.tan(incident - refracted) * (0.6 + surface);
      if (samples[i] > most) most = samples[i];
    }
    for (let i = 0; i < samples.length; i += 1) samples[i] /= most;
    return samples;
  })();

  const sampleBezel = (t) => {
    const at = clamp(t, 0, 1) * (BEZEL_LUT.length - 1);
    const lo = Math.floor(at);
    const a = BEZEL_LUT[lo];
    const b = BEZEL_LUT[Math.min(lo + 1, BEZEL_LUT.length - 1)];
    return a + (b - a) * (at - lo);
  };

  const edgeOf = (x, y, halfW, halfH, r, out) => {
    const qx = Math.abs(x) - halfW + r;
    const qy = Math.abs(y) - halfH + r;
    if (qx > 0 && qy > 0) {
      const len = Math.hypot(qx, qy);
      out.distance = len - r;
      out.x = len > 1e-5 ? qx / len : 0.7071;
      out.y = len > 1e-5 ? qy / len : 0.7071;
    } else if (qx > qy) {
      out.distance = qx - r;
      out.x = 1;
      out.y = 0;
    } else {
      out.distance = qy - r;
      out.x = 0;
      out.y = 1;
    }
  };

  const pixelsToDataUrl = (cols, rows, data) => {
    const c = document.createElement('canvas');
    c.width = cols;
    c.height = rows;
    const ctx = c.getContext('2d');
    ctx.putImageData(new ImageData(data, cols, rows), 0, 0);
    return c.toDataURL('image/png');
  };

  const buildGlisseMaps = ({
    width,
    height,
    radius,
    maxDepth = 32,
    depthRatio = 0.28,
    rimShine = 0.55,
    edgeRgba = [0, 0, 0, 0.12],
    density = Math.min(2, window.devicePixelRatio || 1),
  }) => {
    const w = Math.max(40, Math.round(width));
    const h = Math.max(32, Math.round(height));
    const r = clamp(radius, 0, Math.min(w, h) / 2);
    const halfW = w / 2;
    const halfH = h / 2;
    const depth = Math.min(maxDepth, Math.min(w, h) * depthRatio);

    const dispCols = w;
    const dispRows = h;
    const acrossData = new Uint8ClampedArray(dispCols * dispRows * 4);
    const downData = new Uint8ClampedArray(dispCols * dispRows * 4);
    const maskData = new Uint8ClampedArray(dispCols * dispRows * 4);
    const at = { distance: 0, x: 0, y: 0 };

    for (let row = 0; row < dispRows; row += 1) {
      const y = row + 0.5 - halfH;
      for (let col = 0; col < dispCols; col += 1) {
        const x = col + 0.5 - halfW;
        edgeOf(x, y, halfW, halfH, r, at);
        const idx = (row * dispCols + col) * 4;
        if (at.distance >= 0 || -at.distance >= depth) {
          acrossData[idx] = acrossData[idx + 1] = acrossData[idx + 2] = 128;
          acrossData[idx + 3] = 255;
          downData[idx] = downData[idx + 1] = downData[idx + 2] = 128;
          downData[idx + 3] = 255;
          continue;
        }
        const amount = sampleBezel(-at.distance / depth);
        const alpha = Math.min(1, amount * 20, -at.distance);
        const pullX = Math.sign(x) * at.x * amount;
        const pullY = Math.sign(y) * at.y * amount;
        const gx = Math.round(128 - pullX * 127);
        const gy = Math.round(128 - pullY * 127);
        acrossData[idx] = acrossData[idx + 1] = acrossData[idx + 2] = gx;
        acrossData[idx + 3] = 255;
        downData[idx] = downData[idx + 1] = downData[idx + 2] = gy;
        downData[idx + 3] = 255;
        maskData[idx] = maskData[idx + 1] = maskData[idx + 2] = 255;
        maskData[idx + 3] = Math.round(alpha * 255);
      }
    }

    const rimCols = Math.max(1, Math.round(w * density));
    const rimRows = Math.max(1, Math.round(h * density));
    const rimData = new Uint8ClampedArray(rimCols * rimRows * 4);
    const RIM_WIDTH = 1.65;
    const INNER_SHEEN = 3.2;
    const EDGE_WIDTH = 0.65;
    const halfPx = 0.5 / density;
    const band = INNER_SHEEN + 2 / density;

    for (let row = 0; row < rimRows; row += 1) {
      const y = ((row + 0.5) / rimRows) * h - halfH;
      const downDist = halfH - Math.abs(y);
      const inner = downDist > band ? halfW - Math.max(band, downDist < r ? r : 0) : 0;
      const skipFrom = inner > 0 ? Math.ceil(((halfW - inner) / w) * rimCols) : rimCols;
      const skipTo = rimCols - skipFrom;

      for (let col = 0; col < rimCols; col += 1) {
        if (col === skipFrom && skipTo > skipFrom) col = skipTo;
        const x = ((col + 0.5) / rimCols) * w - halfW;
        edgeOf(x, y, halfW, halfH, r, at);
        const d = -at.distance;
        if (d < -halfPx || d > INNER_SHEEN) continue;

        const nx = Math.sign(x) * at.x;
        const ny = Math.sign(y) * at.y;
        const facing = Math.abs(nx + ny);
        const along = Math.max(0, d) / (RIM_WIDTH * Math.sqrt(Math.max(1, facing)));
        const cover = clamp((d + halfPx) * density, 0, 1);
        const lined = clamp((Math.min(EDGE_WIDTH, d + halfPx) - Math.max(0, d - halfPx)) * density, 0, 1);

        const crispRim =
          along < 1 ? rimShine * Math.pow(Math.min(1, facing), 1.35) * (1 - Math.pow(along, 1.45)) * cover : 0;
        const softGlow =
          d >= 0 && d < INNER_SHEEN
            ? rimShine * 0.24 * Math.pow(Math.min(1, facing), 1.2) * Math.pow(1 - d / INNER_SHEEN, 2.2) * cover
            : 0;
        const light = Math.min(1, crispRim + softGlow);
        const line = edgeRgba[3] * lined * (1 - light);
        const alpha = light + line;
        if (alpha <= 0.002) continue;

        const idx = (row * rimCols + col) * 4;
        rimData[idx] = Math.round((255 * light + edgeRgba[0] * line) / alpha);
        rimData[idx + 1] = Math.round((255 * light + edgeRgba[1] * line) / alpha);
        rimData[idx + 2] = Math.round((255 * light + edgeRgba[2] * line) / alpha);
        rimData[idx + 3] = Math.round(clamp(alpha, 0, 1) * 255);
      }
    }

    return {
      width: w,
      height: h,
      depth,
      acrossUrl: pixelsToDataUrl(dispCols, dispRows, acrossData),
      downUrl: pixelsToDataUrl(dispCols, dispRows, downData),
      maskUrl: pixelsToDataUrl(dispCols, dispRows, maskData),
      rimUrl: pixelsToDataUrl(rimCols, rimRows, rimData),
    };
  };

  const ensureFilterSvg = (rootNode) => {
    let svg = rootNode.getElementById?.('xy-glisse-svg');
    if (svg) return svg;
    const ns = 'http://www.w3.org/2000/svg';
    svg = document.createElementNS(ns, 'svg');
    svg.id = 'xy-glisse-svg';
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText =
      'position:fixed;top:0;left:0;width:0;height:0;overflow:hidden;pointer-events:none;';
    const defs = document.createElementNS(ns, 'defs');
    svg.appendChild(defs);
    rootNode.appendChild(svg);
    return svg;
  };

  let filterSeq = 0;

  const applyGlisseGlass = ({
    rootNode,
    element,
    baseId,
    width,
    height,
    radius,
    maxDepth = 32,
    depthRatio = 0.28,
    strength = 1.65,
    dispersion = 0.55,
    blurPx = 10,
    saturate = 1.85,
    brightness = 1.03,
    isDark = false,
  }) => {
    if (!rootNode || !element) return;
    const rimShine = isDark ? 0.34 : 0.72;
    const edgeRgba = isDark ? [255, 255, 255, 0.14] : [15, 23, 42, 0.11];

    const maps = buildGlisseMaps({
      width,
      height,
      radius,
      maxDepth,
      depthRatio,
      rimShine,
      edgeRgba,
    });

    const svg = ensureFilterSvg(rootNode);
    const defs = svg.querySelector('defs');
    const ns = 'http://www.w3.org/2000/svg';

    for (const old of defs.querySelectorAll(`[data-slot="${baseId}"]`)) {
      old.remove();
    }

    filterSeq += 1;
    const filterId = `${baseId}-${filterSeq}`;
    const reach = maps.depth * strength;
    const spectrum = [1 + 0.18 * dispersion, 1 + 0.09 * dispersion, 1];
    const [sR, sG, sB] = spectrum.map((m) => (reach * m).toFixed(2));

    const filter = document.createElementNS(ns, 'filter');
    filter.id = filterId;
    filter.setAttribute('data-slot', baseId);
    filter.setAttribute('x', '0');
    filter.setAttribute('y', '0');
    filter.setAttribute('width', String(maps.width));
    filter.setAttribute('height', String(maps.height));
    filter.setAttribute('filterUnits', 'userSpaceOnUse');
    filter.setAttribute('primitiveUnits', 'userSpaceOnUse');
    filter.setAttribute('color-interpolation-filters', 'sRGB');

    filter.innerHTML = `
      <feImage href="${maps.acrossUrl}" x="0" y="0" width="${maps.width}" height="${maps.height}" preserveAspectRatio="none" result="acrossRaw" />
      <feImage href="${maps.downUrl}" x="0" y="0" width="${maps.width}" height="${maps.height}" preserveAspectRatio="none" result="downRaw" />
      <feImage href="${maps.maskUrl}" x="0" y="0" width="${maps.width}" height="${maps.height}" preserveAspectRatio="none" result="bezelMask" />
      <feComponentTransfer in="acrossRaw" result="acrossPull">
        <feFuncA type="linear" slope="0" intercept="0.5" />
      </feComponentTransfer>
      <feComponentTransfer in="downRaw" result="downPull">
        <feFuncA type="linear" slope="0" intercept="0.5" />
      </feComponentTransfer>

      <feDisplacementMap in="SourceGraphic" in2="acrossPull" scale="${sR}" xChannelSelector="R" yChannelSelector="A" result="rx" />
      <feDisplacementMap in="rx" in2="downPull" scale="${sR}" xChannelSelector="A" yChannelSelector="R" result="rayR" />
      <feColorMatrix in="rayR" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="cR" />

      <feDisplacementMap in="SourceGraphic" in2="acrossPull" scale="${sG}" xChannelSelector="R" yChannelSelector="A" result="gx" />
      <feDisplacementMap in="gx" in2="downPull" scale="${sG}" xChannelSelector="A" yChannelSelector="R" result="rayG" />
      <feColorMatrix in="rayG" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="cG" />

      <feDisplacementMap in="SourceGraphic" in2="acrossPull" scale="${sB}" xChannelSelector="R" yChannelSelector="A" result="bx" />
      <feDisplacementMap in="bx" in2="downPull" scale="${sB}" xChannelSelector="A" yChannelSelector="R" result="rayB" />
      <feColorMatrix in="rayB" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="cB" />

      <feComposite in="cR" in2="cG" operator="arithmetic" k2="1" k3="1" result="cRG" />
      <feComposite in="cRG" in2="cB" operator="arithmetic" k2="1" k3="1" result="bent" />

      <feComposite in="bent" in2="bezelMask" operator="in" result="bentBezel" />
      <feComposite in="SourceGraphic" in2="bezelMask" operator="out" result="flatCenter" />
      <feComposite in="bentBezel" in2="flatCenter" operator="arithmetic" k2="1" k3="1" />
    `;
    defs.appendChild(filter);

    const bf = `blur(${blurPx}px) url(#${filterId}) saturate(${saturate}) brightness(${brightness})`;
    element.style.backdropFilter = bf;
    element.style.webkitBackdropFilter = `blur(${blurPx}px) saturate(${saturate}) brightness(${brightness})`;
    element.style.setProperty('--lg-rim', `url("${maps.rimUrl}")`);
  };

  const BASE_CSS = `
    :host {
      --font-ui: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", sans-serif;
      --font-display: -apple-system, BlinkMacSystemFont, "SF Pro Display", "PingFang SC", sans-serif;
      --font-mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace;

      --lg-dock-bg: light-dark(rgb(255 255 255 / 0.34), rgb(34 36 44 / 0.44));
      --lg-panel-bg: light-dark(rgb(252 253 255 / 0.56), rgb(26 28 36 / 0.58));
      --lg-control-bg: light-dark(rgb(255 255 255 / 0.34), rgb(255 255 255 / 0.09));
      --lg-control-hover: light-dark(rgb(255 255 255 / 0.62), rgb(255 255 255 / 0.16));
      --lg-control-active: light-dark(rgb(255 255 255 / 0.78), rgb(255 255 255 / 0.24));
      --lg-seg-track: light-dark(rgb(118 118 128 / 0.14), rgb(0 0 0 / 0.28));
      --lg-seg-thumb: light-dark(rgb(255 255 255 / 0.88), rgb(235 235 245 / 0.24));
      --lg-row-hover: light-dark(rgb(255 255 255 / 0.52), rgb(255 255 255 / 0.1));

      --lg-sep: light-dark(rgb(60 60 67 / 0.12), rgb(235 235 245 / 0.14));
      --lg-rim-top: light-dark(rgb(255 255 255 / 0.75), rgb(255 255 255 / 0.24));
      --lg-rim-line: light-dark(rgb(0 0 0 / 0.07), rgb(255 255 255 / 0.12));

      --ink-1: light-dark(rgb(0 0 0 / 0.88), rgb(255 255 255 / 0.94));
      --ink-2: light-dark(rgb(36 40 50 / 0.72), rgb(235 235 245 / 0.74));
      --ink-3: light-dark(rgb(60 60 67 / 0.58), rgb(235 235 245 / 0.52));

      --accent: light-dark(#0088ff, #0091ff);
      --accent-glass: light-dark(rgb(0 136 255 / 0.84), rgb(0 145 255 / 0.82));
      --accent-glass-hover: light-dark(rgb(0 122 240 / 0.92), rgb(26 158 255 / 0.92));
      --accent-soft: light-dark(rgb(0 136 255 / 0.12), rgb(0 145 255 / 0.22));
      --ink-on-accent: #ffffff;

      --ico-bg: light-dark(rgb(15 23 42 / 0.055), rgb(255 255 255 / 0.09));
      --ico-ppt: light-dark(#c25823, #f3a175);
      --ico-pdf: light-dark(#c13537, #f48c8e);
      --ico-doc: light-dark(#1f60d0, #82b0ff);
      --ico-md: light-dark(#3b4252, #cdd5e3);

      --ok-dot: light-dark(#34c759, #30d158);
      --idle-dot: light-dark(#98a0ae, #6d7482);
      --danger: light-dark(#ff383c, #ff4245);
      --danger-soft: light-dark(rgb(255 56 60 / 0.11), rgb(255 66 69 / 0.18));
      --danger-line: light-dark(rgb(255 56 60 / 0.24), rgb(255 66 69 / 0.32));

      --shadow-dock: light-dark(
        0 12px 36px rgb(15 23 42 / 0.14), 0 1px 4px rgb(15 23 42 / 0.07),
        0 16px 44px rgb(0 0 0 / 0.52), 0 2px 8px rgb(0 0 0 / 0.34)
      );
      --shadow-panel: light-dark(
        0 26px 68px rgb(15 23 42 / 0.18), 0 2px 12px rgb(15 23 42 / 0.07),
        0 30px 76px rgb(0 0 0 / 0.62), 0 3px 14px rgb(0 0 0 / 0.38)
      );

      --r-row: 12px;
      --r-panel: 26px;
      --r-pill: 999px;

      --ease-spring: cubic-bezier(0.22, 1, 0.36, 1);
      --ease: cubic-bezier(0.25, 0.1, 0.25, 1);
      --t-fast: 140ms;
      --t-mid: 240ms;

      color-scheme: light dark;
      font-family: var(--font-ui);
      color: var(--ink-1);
      -webkit-font-smoothing: antialiased;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    /* Match edgeOf(exponent=2) geometry to 0px so rimMap hugs the exact outer glass silhouette */
    .xy-row,
    .xy-file-ico,
    .xy-cb {
      corner-shape: squircle;
    }

    /* Floating macOS 26 Liquid Glass Dock (independent backdrop root) */
    .xy-dock {
      position: fixed;
      bottom: 16px;
      left: 50%;
      transform: translateX(-50%);
      pointer-events: auto;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 48px;
      max-width: calc(100vw - 24px);
      padding: 5px 6px 5px 15px;
      border-radius: var(--r-pill);
      background-color: var(--lg-dock-bg);
      box-shadow: var(--shadow-dock);
      color: var(--ink-1);
      font-size: 13px;
      line-height: 1.45;
      user-select: none;
      white-space: nowrap;
      overflow: hidden;
    }

    .xy-dock::after,
    .xy-popover::after {
      content: "";
      position: absolute;
      inset: 0;
      border-radius: inherit;
      pointer-events: none;
      background: radial-gradient(
        circle 200px at var(--mx, 50%) var(--my, 50%),
        light-dark(rgb(255 255 255 / 0.28), rgb(255 255 255 / 0.1)),
        light-dark(rgb(255 255 255 / 0.08), rgb(255 255 255 / 0.03)) 52%,
        transparent 75%
      );
      opacity: var(--glint, 0);
      transition: opacity 220ms var(--ease);
      z-index: 2;
    }

    .xy-rim-overlay {
      position: absolute;
      inset: 0;
      border-radius: inherit;
      background-image: var(--lg-rim, none);
      background-size: 100% 100%;
      pointer-events: none;
      z-index: 3;
    }

    .xy-dock > *:not(.xy-rim-overlay) {
      position: relative;
      z-index: 1;
    }

    .xy-identity {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      padding-right: 4px;
    }

    .xy-dot {
      width: 7px;
      height: 7px;
      border-radius: var(--r-pill);
      background: var(--ok-dot);
      box-shadow: 0 0 0 2.5px light-dark(rgb(52 199 89 / 0.2), rgb(48 209 88 / 0.22));
      flex-shrink: 0;
      transition: background var(--t-fast) var(--ease);
    }
    .xy-dot.idle { background: var(--idle-dot); box-shadow: none; }
    .xy-dot.busy { background: var(--accent); box-shadow: 0 0 0 2.5px var(--accent-soft); }
    .xy-dot.danger { background: var(--danger); box-shadow: 0 0 0 2.5px var(--danger-soft); }

    .xy-course-title {
      font-family: var(--font-display);
      font-size: 13.5px;
      font-weight: 600;
      letter-spacing: -0.01em;
      color: var(--ink-1);
      max-width: 196px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xy-status {
      font-size: 12px;
      color: var(--ink-3);
      max-width: 140px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .xy-vdiv {
      width: 1px;
      height: 18px;
      background: var(--lg-sep);
      margin: 0 2px;
      flex-shrink: 0;
    }

    .xy-actions {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .xy-dock-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 36px;
      padding: 0 13px;
      border: 0;
      border-radius: var(--r-pill);
      background: transparent;
      color: var(--ink-1);
      font: 500 13px/1 var(--font-ui);
      cursor: pointer;
      transition:
        background var(--t-fast) var(--ease),
        box-shadow var(--t-fast) var(--ease),
        transform var(--t-fast) var(--ease-spring);
    }
    .xy-dock-btn:hover:not(:disabled) {
      background: var(--lg-control-bg);
      box-shadow: inset 0 0.5px 0 var(--lg-rim-top), 0 0 0 0.5px var(--lg-rim-line);
    }
    .xy-dock-btn:active:not(:disabled) {
      transform: scale(0.96);
      background: var(--lg-control-active);
    }
    .xy-dock-btn:disabled { opacity: 0.35; cursor: not-allowed; }
    .xy-dock-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
    .xy-dock-btn.open {
      background: var(--lg-control-hover);
      box-shadow:
        inset 0 0.5px 0 var(--lg-rim-top),
        0 0 0 0.5px var(--lg-rim-line),
        0 1px 4px light-dark(rgb(0 0 0 / 0.08), rgb(0 0 0 / 0.28));
    }

    .xy-dock-btn.primary {
      background: var(--accent-glass);
      color: var(--ink-on-accent);
      box-shadow:
        inset 0 1px 0.5px rgb(255 255 255 / 0.42),
        inset 0 -0.5px 0.5px rgb(0 0 0 / 0.16),
        0 2px 10px light-dark(rgb(0 136 255 / 0.28), rgb(0 145 255 / 0.34));
      padding: 0 15px;
    }
    .xy-dock-btn.primary:hover:not(:disabled) {
      background: var(--accent-glass-hover);
    }

    /* Sibling macOS 26 Liquid Glass Sheet */
    .xy-popover {
      position: fixed;
      bottom: 78px;
      left: 50%;
      width: 486px;
      max-width: calc(100vw - 24px);
      max-height: min(556px, calc(100dvh - 104px));
      display: flex;
      flex-direction: column;
      overflow: hidden;
      background-color: var(--lg-panel-bg);
      color: var(--ink-1);
      border-radius: var(--r-panel);
      box-shadow: var(--shadow-panel);
      white-space: normal;
      opacity: 0;
      transform: translate(-50%, 10px) scale(0.975);
      transform-origin: center bottom;
      pointer-events: none;
      visibility: hidden;
      transition:
        opacity var(--t-mid) var(--ease-spring),
        transform var(--t-mid) var(--ease-spring),
        visibility 0s linear var(--t-mid);
    }
    .xy-popover.open {
      opacity: 1;
      transform: translate(-50%, 0) scale(1);
      pointer-events: auto;
      visibility: visible;
      transition:
        opacity var(--t-mid) var(--ease-spring),
        transform var(--t-mid) var(--ease-spring),
        visibility 0s;
    }

    .xy-popover > *:not(.xy-rim-overlay) {
      position: relative;
      z-index: 1;
    }

    @media (prefers-reduced-motion: reduce) {
      .xy-popover { transform: translateX(-50%); transition: opacity var(--t-fast) linear; }
      .xy-popover.open { transform: translateX(-50%); }
      .xy-seg-thumb { transition: none !important; }
    }

    .xy-pop-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 18px 20px 14px;
      flex-shrink: 0;
    }

    .xy-pop-title-wrap { min-width: 0; flex: 1; }

    .xy-pop-title {
      font-family: var(--font-display);
      font-size: 16px;
      font-weight: 600;
      letter-spacing: -0.02em;
      line-height: 1.35;
      color: var(--ink-1);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      text-wrap: balance;
    }

    .xy-pop-sub {
      font-size: 12px;
      line-height: 1.45;
      color: var(--ink-3);
      margin-top: 2px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    .xy-head-tools {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .xy-icon-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border: 0;
      border-radius: var(--r-pill);
      background: var(--lg-control-bg);
      box-shadow: inset 0 0.5px 0 var(--lg-rim-top), 0 0 0 0.5px var(--lg-rim-line);
      color: var(--ink-2);
      cursor: pointer;
      transition:
        background var(--t-fast) var(--ease),
        color var(--t-fast) var(--ease),
        transform var(--t-fast) var(--ease-spring);
    }
    .xy-icon-btn:hover:not(:disabled) {
      background: var(--lg-control-hover);
      color: var(--ink-1);
    }
    .xy-icon-btn:active:not(:disabled) {
      transform: scale(0.92);
      background: var(--lg-control-active);
    }
    .xy-icon-btn:disabled { opacity: 0.35; cursor: not-allowed; }
    .xy-icon-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

    .xy-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 0 20px 12px;
      border-bottom: 1px solid var(--lg-sep);
      flex-shrink: 0;
    }

    .xy-seg-track {
      position: relative;
      display: inline-flex;
      align-items: center;
      padding: 3px;
      border-radius: var(--r-pill);
      background: var(--lg-seg-track);
      box-shadow: inset 0 0.5px 1.5px light-dark(rgb(0 0 0 / 0.06), rgb(0 0 0 / 0.3));
      min-width: 0;
      overflow-x: auto;
      scrollbar-width: none;
    }
    .xy-seg-track::-webkit-scrollbar { display: none; }

    .xy-seg-thumb {
      position: absolute;
      top: 3px;
      left: 0;
      height: calc(100% - 6px);
      border-radius: var(--r-pill);
      background: var(--lg-seg-thumb);
      box-shadow:
        0 1px 4px light-dark(rgb(0 0 0 / 0.1), rgb(0 0 0 / 0.35)),
        inset 0 0.5px 0 var(--lg-rim-top);
      pointer-events: none;
      opacity: 0;
      transition:
        transform 240ms var(--ease-spring),
        width 240ms var(--ease-spring),
        opacity 140ms var(--ease);
    }

    .xy-tab {
      position: relative;
      z-index: 1;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 28px;
      padding: 0 11px;
      border: 0;
      border-radius: var(--r-pill);
      background: transparent;
      color: var(--ink-2);
      font: 500 12px/1 var(--font-ui);
      cursor: pointer;
      white-space: nowrap;
      transition: color var(--t-fast) var(--ease);
    }
    .xy-tab:hover { color: var(--ink-1); }
    .xy-tab.active { color: var(--ink-1); font-weight: 600; }
    .xy-tab:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }

    .xy-tab-count {
      font-size: 11px;
      font-weight: 400;
      color: var(--ink-3);
      font-variant-numeric: tabular-nums;
    }
    .xy-tab.active .xy-tab-count { color: var(--ink-2); }

    .xy-toolbar-action {
      display: inline-flex;
      align-items: center;
      height: 30px;
      padding: 0 9px;
      border: 0;
      border-radius: var(--r-pill);
      background: transparent;
      color: var(--ink-2);
      font: 500 12px/1 var(--font-ui);
      cursor: pointer;
      flex-shrink: 0;
      transition: background var(--t-fast) var(--ease), color var(--t-fast) var(--ease);
    }
    .xy-toolbar-action:hover:not(:disabled) {
      background: var(--lg-control-bg);
      color: var(--ink-1);
    }
    .xy-toolbar-action:disabled { opacity: 0.35; cursor: not-allowed; }
    .xy-toolbar-action:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

    .xy-list-scroll {
      flex: 1;
      min-height: 168px;
      overflow-y: auto;
      padding: 8px 10px;
    }
    .xy-list-scroll::-webkit-scrollbar { width: 5px; }
    .xy-list-scroll::-webkit-scrollbar-thumb {
      background: light-dark(rgb(0 0 0 / 0.14), rgb(255 255 255 / 0.18));
      border-radius: 999px;
    }

    .xy-error-bar {
      margin: 4px 10px 8px;
      padding: 9px 12px;
      border-radius: var(--r-row);
      background: var(--danger-soft);
      border: 1px solid var(--danger-line);
      color: var(--danger);
      font-size: 12.5px;
      line-height: 1.5;
    }

    .xy-group-label {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 10px 4px;
      margin: 6px 2px 2px;
      border-top: 1px solid var(--lg-sep);
      font-size: 11.5px;
      font-weight: 500;
      color: var(--ink-3);
      font-variant-numeric: tabular-nums;
    }

    .xy-row {
      display: flex;
      align-items: center;
      gap: 11px;
      min-height: 46px;
      padding: 6px 10px;
      border-radius: var(--r-row);
      cursor: pointer;
      transition:
        background var(--t-fast) var(--ease),
        box-shadow var(--t-fast) var(--ease);
    }
    .xy-row:hover {
      background: var(--lg-row-hover);
      box-shadow:
        inset 0 0.5px 0 var(--lg-rim-top),
        0 0 0 0.5px var(--lg-rim-line);
    }
    .xy-row.restricted { cursor: default; }
    .xy-row.restricted:hover { background: transparent; box-shadow: none; }

    .xy-cb {
      appearance: none;
      -webkit-appearance: none;
      width: 17px;
      height: 17px;
      margin: 0;
      flex-shrink: 0;
      border-radius: 5.5px;
      border: 1px solid light-dark(rgb(0 0 0 / 0.22), rgb(255 255 255 / 0.28));
      background: light-dark(rgb(255 255 255 / 0.56), rgb(255 255 255 / 0.08));
      cursor: pointer;
      display: inline-grid;
      place-content: center;
      transition:
        background var(--t-fast) var(--ease),
        border-color var(--t-fast) var(--ease),
        box-shadow var(--t-fast) var(--ease),
        transform var(--t-fast) var(--ease-spring);
    }
    .xy-cb:active:not(:disabled) { transform: scale(0.9); }
    .xy-cb::after {
      content: "";
      width: 8.5px;
      height: 4.8px;
      border-left: 1.9px solid var(--ink-on-accent);
      border-bottom: 1.9px solid var(--ink-on-accent);
      transform: translateY(-1px) rotate(-45deg) scale(0);
      transition: transform var(--t-fast) var(--ease-spring);
    }
    .xy-cb:checked {
      background: var(--accent);
      border-color: var(--accent);
      box-shadow:
        inset 0 1px 0.5px rgb(255 255 255 / 0.36),
        0 1px 3px light-dark(rgb(0 136 255 / 0.28), rgb(0 145 255 / 0.36));
    }
    .xy-cb:checked::after { transform: translateY(-1px) rotate(-45deg) scale(1); }
    .xy-cb:disabled { opacity: 0.35; cursor: not-allowed; }
    .xy-cb:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

    .xy-file-ico {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 29px;
      height: 29px;
      border-radius: 8px;
      background: var(--ico-bg);
      box-shadow: inset 0 0.5px 0 var(--lg-rim-top);
      color: var(--ico-md);
      flex-shrink: 0;
    }
    .xy-file-ico.ppt { color: var(--ico-ppt); }
    .xy-file-ico.pdf { color: var(--ico-pdf); }
    .xy-file-ico.doc { color: var(--ico-doc); }
    .xy-file-ico.locked { color: var(--ink-3); opacity: 0.72; }

    .xy-file-body { min-width: 0; flex: 1; }

    .xy-file-name {
      font-size: 13px;
      font-weight: 500;
      line-height: 1.38;
      color: var(--ink-1);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .xy-row.restricted .xy-file-name { color: var(--ink-2); }

    .xy-file-sub {
      font-size: 11.5px;
      line-height: 1.42;
      color: var(--ink-3);
      margin-top: 1px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xy-ext {
      font: 500 11px/1 var(--font-mono);
      color: var(--ink-3);
      flex-shrink: 0;
      letter-spacing: 0.03em;
    }

    .xy-preview-link {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      height: 28px;
      padding: 0 9px;
      border-radius: var(--r-pill);
      color: var(--ink-2);
      font-size: 11.5px;
      text-decoration: none;
      flex-shrink: 0;
      transition: background var(--t-fast) var(--ease), color var(--t-fast) var(--ease);
    }
    .xy-preview-link:hover {
      background: var(--lg-control-bg);
      color: var(--ink-1);
    }
    .xy-preview-link:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

    .xy-empty-msg {
      padding: 36px 24px;
      text-align: center;
      font-size: 12.5px;
      line-height: 1.6;
      color: var(--ink-3);
    }

    .xy-pop-foot {
      flex-shrink: 0;
      padding: 12px 20px 16px;
      border-top: 1px solid var(--lg-sep);
    }

    .xy-foot-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }

    .xy-foot-summary {
      font-size: 12px;
      color: var(--ink-2);
      font-variant-numeric: tabular-nums;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xy-btn-group {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    .xy-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      height: 36px;
      padding: 0 14px;
      border-radius: var(--r-pill);
      border: 0;
      background: var(--lg-control-bg);
      box-shadow: inset 0 0.5px 0 var(--lg-rim-top), 0 0 0 0.5px var(--lg-rim-line);
      color: var(--ink-1);
      font: 500 13px/1 var(--font-ui);
      cursor: pointer;
      white-space: nowrap;
      transition:
        background var(--t-fast) var(--ease),
        box-shadow var(--t-fast) var(--ease),
        transform var(--t-fast) var(--ease-spring);
    }
    .xy-btn:hover:not(:disabled) { background: var(--lg-control-hover); }
    .xy-btn:active:not(:disabled) { transform: scale(0.96); background: var(--lg-control-active); }
    .xy-btn:disabled { opacity: 0.35; cursor: not-allowed; }
    .xy-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

    .xy-btn.primary {
      background: var(--accent-glass);
      color: var(--ink-on-accent);
      box-shadow:
        inset 0 1px 0.5px rgb(255 255 255 / 0.42),
        inset 0 -0.5px 0.5px rgb(0 0 0 / 0.16),
        0 2px 10px light-dark(rgb(0 136 255 / 0.28), rgb(0 145 255 / 0.34));
      padding: 0 18px;
    }
    .xy-btn.primary:hover:not(:disabled) { background: var(--accent-glass-hover); }

    .xy-progress {
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px solid var(--lg-sep);
    }

    .xy-progress-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      color: var(--ink-1);
      font-variant-numeric: tabular-nums;
    }

    .xy-bar-track {
      height: 4px;
      border-radius: var(--r-pill);
      background: var(--lg-seg-track);
      overflow: hidden;
      margin: 7px 0 5px;
    }

    .xy-bar-fill {
      height: 100%;
      width: 0%;
      border-radius: var(--r-pill);
      background: var(--accent);
      transition: width var(--t-mid) var(--ease), background var(--t-fast) var(--ease);
    }
    .xy-bar-fill.ok { background: var(--ok-dot); }
    .xy-bar-fill.danger { background: var(--danger); }

    .xy-progress-file {
      font: 11.5px/1.45 var(--font-mono);
      color: var(--ink-3);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .xy-link-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      height: 28px;
      padding: 0 9px;
      border: 0;
      border-radius: var(--r-pill);
      background: transparent;
      color: var(--accent);
      font: 500 12px/1 var(--font-ui);
      cursor: pointer;
      transition: background var(--t-fast) var(--ease);
    }
    .xy-link-btn:hover { background: var(--accent-soft); }
    .xy-link-btn.muted { color: var(--ink-2); }
    .xy-link-btn.muted:hover { background: var(--lg-control-bg); color: var(--ink-1); }
    .xy-link-btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }

    .xy-fail-list {
      margin: 6px 0 0;
      padding-left: 16px;
      max-height: 72px;
      overflow-y: auto;
      font-size: 11.5px;
      line-height: 1.5;
      color: var(--danger);
    }

    @media (max-width: 640px) {
      .xy-dock {
        bottom: 12px;
        height: 46px;
        padding: 4px 5px 4px 12px;
        gap: 4px;
      }
      .xy-course-title { max-width: 112px; }
      .xy-status { display: none; }
      .xy-dock-btn { height: 34px; padding: 0 10px; font-size: 12.5px; }
      .xy-dock-btn.primary { padding: 0 12px; }
      .xy-popover {
        bottom: 70px;
        width: calc(100vw - 20px);
        max-height: calc(100dvh - 86px);
        border-radius: 22px;
      }
      .xy-pop-head { padding: 15px 16px 12px; }
      .xy-toolbar { padding: 0 16px 10px; gap: 6px; }
      .xy-tab { padding: 0 8px; }
      .xy-list-scroll { padding: 6px 8px; }
      .xy-row { padding: 6px 8px; }
      .xy-pop-foot { padding: 11px 16px 14px; }
      .xy-foot-row { flex-wrap: wrap; }
      .xy-btn-group { width: 100%; }
      .xy-btn.primary { flex: 1; }
    }
  `;

  window.__XIAOYA_UI_THEME__ = {
    ICONS,
    BASE_CSS,
    applyGlisseGlass,
  };
})();
