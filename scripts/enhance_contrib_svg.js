#!/usr/bin/env node
/**
 * Post-processes the generated github-profile-3d-contrib SVG to apply:
 *  - Cohesive teal/cyan/slate monochrome palette for the language donut & legend
 *  - Rounded dark-teal container border frame (rx="16")
 *  - Clean bottom stats bar (Contributions · Active days · Busiest day)
 *  - GitHub-safe pure-CSS animations (Skyline Rise, Peak Glow, Radar Sonar,
 *    Donut Load Fade-In, Live Beacon) with prefers-reduced-motion support
 *
 * Usage:
 *   node scripts/enhance_contrib_svg.js [inputSvgPath] [outputSvgPath]
 */

const fs = require('fs');
const path = require('path');

const STYLE_ID = 'contribution-city-enhancements';

const DONUT_PALETTE = [
  '#5EEAD4',
  '#2DD4BF',
  '#14B8A6',
  '#0F766E',
  '#334155',
  '#1E293B',
];

const ENHANCEMENT_CSS = `
.city-grid-tile {
  animation-name: gridFadeIn;
  animation-duration: 0.45s;
  animation-timing-function: ease-out;
  animation-fill-mode: both;
}
@keyframes gridFadeIn {
  0% { opacity: 0.45; }
  100% { opacity: 1; }
}
.city-bar {
  animation-name: skylineRise;
  animation-duration: 0.55s;
  animation-timing-function: ease-out;
  animation-fill-mode: both;
}
@keyframes skylineRise {
  0% {
    opacity: 0;
    transform: translateY(18px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}
.city-peak {
  animation-name: peakGlow;
  animation-duration: 5.5s;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
}
@keyframes peakGlow {
  0%, 100% {
    opacity: 1;
    filter: brightness(1);
  }
  50% {
    opacity: 0.78;
    filter: brightness(1.22);
  }
}
.radar {
  animation: radarSonar 6s ease-in-out infinite;
}
@keyframes radarSonar {
  0%, 100% {
    fill-opacity: 0.45;
    stroke-opacity: 0.85;
  }
  50% {
    fill-opacity: 0.75;
    stroke-opacity: 1;
  }
}
.donut-slice {
  animation-name: donutFadeIn;
  animation-duration: 0.30s;
  animation-timing-function: ease-out;
  animation-fill-mode: both;
}
@keyframes donutFadeIn {
  0% { opacity: 0; }
  100% { opacity: 1; }
}
.beacon-dot {
  animation: liveBeacon 3s ease-in-out infinite;
}
.beacon-halo {
  transform-origin: 0 0;
  animation: beaconHalo 3s ease-in-out infinite;
}
@keyframes liveBeacon {
  0%, 100% { opacity: 0.45; }
  50% { opacity: 1; }
}
@keyframes beaconHalo {
  0%, 100% { opacity: 0.1; transform: scale(0.85); }
  50% { opacity: 0.35; transform: scale(1.45); }
}
@media (prefers-reduced-motion: reduce) {
  .city-grid-tile,
  .city-bar,
  .city-peak,
  .radar,
  .donut-slice,
  .beacon-dot,
  .beacon-halo {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
    filter: none !important;
  }
  .radar {
    fill-opacity: 0.55 !important;
  }
  .beacon-halo {
    opacity: 0.2 !important;
  }
}
`.trim();

/**
 * Lightweight deterministic XML/SVG parser producing a clean AST.
 */
function parseXml(xml) {
  let pos = 0;
  const len = xml.length;

  function parseAttributes(attrStr) {
    const attrs = {};
    const attrRe = /([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let m;
    while ((m = attrRe.exec(attrStr)) !== null) {
      attrs[m[1]] = m[2] !== undefined ? m[2] : m[3];
    }
    return attrs;
  }

  function parseNode() {
    const children = [];
    while (pos < len) {
      const lt = xml.indexOf('<', pos);
      if (lt === -1) {
        const tail = xml.slice(pos);
        if (tail) children.push({ type: 'text', text: tail });
        pos = len;
        break;
      }
      if (lt > pos) {
        children.push({ type: 'text', text: xml.slice(pos, lt) });
      }
      if (xml.startsWith('<!--', lt)) {
        const end = xml.indexOf('-->', lt + 4);
        if (end === -1) throw new Error('Unclosed XML comment');
        children.push({ type: 'comment', text: xml.slice(lt, end + 3) });
        pos = end + 3;
        continue;
      }
      if (xml.startsWith('<?', lt)) {
        const end = xml.indexOf('?>', lt + 2);
        if (end === -1) throw new Error('Unclosed XML processing instruction');
        children.push({ type: 'pi', text: xml.slice(lt, end + 2) });
        pos = end + 2;
        continue;
      }
      if (xml.startsWith('</', lt)) {
        const gt = xml.indexOf('>', lt + 2);
        if (gt === -1) throw new Error('Unclosed closing tag');
        pos = gt + 1;
        return { children, closedTag: xml.slice(lt + 2, gt).trim() };
      }

      const gt = xml.indexOf('>', lt + 1);
      if (gt === -1) throw new Error('Unclosed opening tag');
      const rawTag = xml.slice(lt + 1, gt);
      const selfClosing = rawTag.endsWith('/');
      const body = selfClosing ? rawTag.slice(0, -1).trim() : rawTag.trim();
      const spaceIdx = body.search(/\s/);
      const tag = spaceIdx === -1 ? body : body.slice(0, spaceIdx);
      const attrStr = spaceIdx === -1 ? '' : body.slice(spaceIdx + 1);
      const attrs = parseAttributes(attrStr);
      pos = gt + 1;

      if (selfClosing) {
        children.push({ type: 'element', tag, attrs, children: [] });
        continue;
      }

      if (tag === 'style') {
        const closeIdx = xml.indexOf('</style>', pos);
        if (closeIdx === -1) throw new Error('Unclosed <style> tag');
        const css = xml.slice(pos, closeIdx);
        pos = closeIdx + '</style>'.length;
        children.push({
          type: 'element',
          tag,
          attrs,
          children: css ? [{ type: 'text', text: css }] : [],
        });
        continue;
      }

      const inner = parseNode();
      if (inner.closedTag !== tag) {
        throw new Error(`Mismatched closing tag: expected </${tag}>, got </${inner.closedTag}>`);
      }
      children.push({ type: 'element', tag, attrs, children: inner.children });
    }
    return { children, closedTag: null };
  }

  return parseNode().children;
}

function serializeXml(nodes) {
  return nodes
    .map((node) => {
      if (node.type === 'text' || node.type === 'comment' || node.type === 'pi') {
        return node.text;
      }
      const attrPairs = Object.entries(node.attrs).map(([k, v]) => `${k}="${v}"`);
      const open = attrPairs.length > 0 ? `<${node.tag} ${attrPairs.join(' ')}>` : `<${node.tag}>`;
      return `${open}${serializeXml(node.children)}</${node.tag}>`;
    })
    .join('');
}

function hasClass(node, cls) {
  return typeof node.attrs?.class === 'string' && node.attrs.class.split(/\s+/).includes(cls);
}

function addClass(node, cls) {
  const existing = (node.attrs.class || '').split(/\s+/).filter(Boolean);
  if (!existing.includes(cls)) {
    existing.push(cls);
  }
  node.attrs.class = existing.join(' ');
}

function removeClass(node, cls) {
  if (!node.attrs?.class) return;
  const filtered = node.attrs.class.split(/\s+/).filter((c) => c && c !== cls);
  if (filtered.length > 0) {
    node.attrs.class = filtered.join(' ');
  } else {
    delete node.attrs.class;
  }
}

function getTextContent(node) {
  if (node.type === 'text') return node.text;
  if (!node.children) return '';
  return node.children.map(getTextContent).join('');
}

function stripEnhancements(node) {
  if (!node.children) return;
  const cleaned = [];
  for (const child of node.children) {
    if (child.type !== 'element') {
      cleaned.push(child);
      continue;
    }
    if (child.tag === 'animate' || child.tag === 'animateTransform') {
      continue;
    }
    if (child.tag === 'style' && (child.attrs.id === STYLE_ID || child.attrs.id === 'contribution-city-animations')) {
      continue;
    }
    if (child.tag === 'g' && hasClass(child, 'city-header')) {
      continue;
    }
    if (child.tag === 'rect' && hasClass(child, 'card-frame')) {
      continue;
    }
    removeClass(child, 'donut-slice');
    stripEnhancements(child);
    if (
      child.tag === 'g' &&
      (hasClass(child, 'city-bar') || hasClass(child, 'city-grid-tile') || hasClass(child, 'city-peak'))
    ) {
      cleaned.push(...child.children);
    } else {
      cleaned.push(child);
    }
  }
  node.children = cleaned;
}

function isBarGroup(node) {
  if (node.type !== 'element' || node.tag !== 'g') return false;
  if (typeof node.attrs.transform !== 'string' || !node.attrs.transform.startsWith('translate(')) {
    return false;
  }
  return node.children.some(
    (c) => c.type === 'element' && c.tag === 'rect' && /^cont-top-\d+$/.test(c.attrs.class || '')
  );
}

function getBarStats(barNode) {
  let level = 0;
  let heightLeft = 2.6;
  for (const child of barNode.children) {
    if (child.type === 'element' && child.tag === 'rect') {
      const topMatch = (child.attrs.class || '').match(/^cont-top-(\d+)$/);
      if (topMatch) level = Number(topMatch[1]);
      if (/^cont-left-\d+$/.test(child.attrs.class || '') && child.attrs.height) {
        heightLeft = Number(child.attrs.height);
      }
    }
  }
  // Invert github-profile-3d-contrib bar height:
  // calHeight = log10(count / 20 + 1) * 144 + 3; heightLeft = calHeight * cos(30deg)
  const scaleLeft = 1 / Math.cos(Math.PI / 6);
  const calHeight = heightLeft * scaleLeft;
  const count = level === 0 ? 0 : Math.max(1, Math.round((Math.pow(10, (calHeight - 3) / 144) - 1) * 20));
  return { level, count };
}

function getBarX(barNode) {
  const m = (barNode.attrs.transform || '').match(/translate\(\s*([+-]?\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 0;
}

function collectBars(node, out) {
  if (node.type !== 'element') return;
  if (isBarGroup(node)) {
    out.push(node);
    return;
  }
  for (const child of node.children) {
    collectBars(child, out);
  }
}

function enhanceDonutChart(svgRoot) {
  // Pie container in github-profile-3d-contrib is at translate(40, 520)
  const pieGroup = svgRoot.children.find(
    (n) =>
      n.type === 'element' &&
      n.tag === 'g' &&
      /^translate\(40,\s*520\)$/.test(n.attrs.transform || '')
  );
  if (!pieGroup) return;

  const subGroups = pieGroup.children.filter((c) => c.type === 'element' && c.tag === 'g');
  const legendGroup = subGroups[0];
  const slicesGroup = subGroups[1];

  if (legendGroup) {
    const rects = legendGroup.children.filter((c) => c.type === 'element' && c.tag === 'rect');
    rects.forEach((rect, idx) => {
      const color = DONUT_PALETTE[idx % DONUT_PALETTE.length];
      rect.attrs.fill = color;
      rect.attrs.rx = '3';
      const delay = (idx * 0.09).toFixed(2);
      addClass(rect, 'donut-slice');
      rect.attrs.style = `animation-delay: ${delay}s;`;
    });
  }

  if (slicesGroup) {
    const paths = slicesGroup.children.filter((c) => c.type === 'element' && c.tag === 'path');
    paths.forEach((p, idx) => {
      const color = DONUT_PALETTE[idx % DONUT_PALETTE.length];
      const delay = (idx * 0.09).toFixed(2);
      addClass(p, 'donut-slice');
      p.attrs.style = `fill: ${color}; animation-delay: ${delay}s;`;
    });
  }
}

function buildFooterGroup(totalContributions, activeDays, busiestDay, periodText) {
  return {
    type: 'element',
    tag: 'g',
    attrs: { class: 'city-footer' },
    children: [
      // Total Contributions
      {
        type: 'element',
        tag: 'text',
        attrs: {
          style: 'font-size: 30px; font-weight: bold;',
          x: '330',
          y: '822',
          'text-anchor': 'end',
          class: 'fill-strong',
        },
        children: [{ type: 'text', text: String(totalContributions) }],
      },
      {
        type: 'element',
        tag: 'text',
        attrs: {
          style: 'font-size: 21px;',
          x: '340',
          y: '822',
          'text-anchor': 'start',
          class: 'fill-fg',
        },
        children: [{ type: 'text', text: 'contributions' }],
      },
      // Subtle divider 1
      {
        type: 'element',
        tag: 'line',
        attrs: {
          x1: '498',
          y1: '800',
          x2: '498',
          y2: '826',
          stroke: '#334155',
          'stroke-width': '1.5',
        },
        children: [],
      },
      // Active days
      {
        type: 'element',
        tag: 'text',
        attrs: {
          style: 'font-size: 30px; font-weight: bold;',
          x: '576',
          y: '822',
          'text-anchor': 'end',
          class: 'fill-strong',
        },
        children: [{ type: 'text', text: String(activeDays) }],
      },
      {
        type: 'element',
        tag: 'text',
        attrs: {
          style: 'font-size: 21px;',
          x: '586',
          y: '822',
          'text-anchor': 'start',
          class: 'fill-fg',
        },
        children: [{ type: 'text', text: activeDays === 1 ? 'active day' : 'active days' }],
      },
      // Subtle divider 2
      {
        type: 'element',
        tag: 'line',
        attrs: {
          x1: '724',
          y1: '800',
          x2: '724',
          y2: '826',
          stroke: '#334155',
          'stroke-width': '1.5',
        },
        children: [],
      },
      // Busiest day
      {
        type: 'element',
        tag: 'text',
        attrs: {
          style: 'font-size: 30px; font-weight: bold;',
          x: '794',
          y: '822',
          'text-anchor': 'end',
          class: 'fill-strong',
        },
        children: [
          { type: 'text', text: String(busiestDay) },
          {
            type: 'element',
            tag: 'title',
            attrs: {},
            children: [{ type: 'text', text: `${busiestDay} contributions on busiest day` }],
          },
        ],
      },
      {
        type: 'element',
        tag: 'text',
        attrs: {
          style: 'font-size: 21px;',
          x: '804',
          y: '822',
          'text-anchor': 'start',
          class: 'fill-fg',
        },
        children: [{ type: 'text', text: 'busiest day' }],
      },
      // Period range in top-right
      {
        type: 'element',
        tag: 'text',
        attrs: {
          style: 'font-size: 16px;',
          x: '1252',
          y: '24',
          'dominant-baseline': 'hanging',
          'text-anchor': 'end',
          class: 'fill-weak',
        },
        children: [{ type: 'text', text: periodText }],
      },
    ],
  };
}

function enhanceContributionSvg(svgContent) {
  const ast = parseXml(svgContent);
  const svgRoot = ast.find((n) => n.type === 'element' && n.tag === 'svg');
  if (!svgRoot) {
    throw new Error('Invalid SVG: missing root <svg> element');
  }

  stripEnhancements(svgRoot);

  // Inject pure-CSS animations style element right after existing <style>
  const styleNode = {
    type: 'element',
    tag: 'style',
    attrs: { id: STYLE_ID },
    children: [{ type: 'text', text: `\n${ENHANCEMENT_CSS}\n` }],
  };
  const firstStyleIdx = svgRoot.children.findIndex((n) => n.type === 'element' && n.tag === 'style');
  if (firstStyleIdx !== -1) {
    svgRoot.children.splice(firstStyleIdx + 1, 0, styleNode);
  } else {
    svgRoot.children.unshift(styleNode);
  }

  // Round the dark background rect cleanly inside the 1.5px frame
  const bgRect = svgRoot.children.find(
    (n) => n.type === 'element' && n.tag === 'rect' && hasClass(n, 'fill-bg')
  );
  if (bgRect) {
    bgRect.attrs.x = '1';
    bgRect.attrs.y = '1';
    bgRect.attrs.width = '1278';
    bgRect.attrs.height = '848';
    bgRect.attrs.rx = '16';
  }

  // Collect bars, compute stats, and wrap with Skyline Rise + Peak Glow
  const bars = [];
  collectBars(svgRoot, bars);

  let activeDays = 0;
  let busiestDay = 0;
  let computedTotal = 0;
  let maxLevel = 0;

  const barStats = bars.map((bar) => {
    const stats = getBarStats(bar);
    if (stats.level > 0) {
      activeDays += 1;
      computedTotal += stats.count;
      if (stats.count > busiestDay) busiestDay = stats.count;
      if (stats.level > maxLevel) maxLevel = stats.level;
    }
    return stats;
  });

  if (bars.length > 0) {
    const xs = bars.map(getBarX);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const spanX = Math.max(1, maxX - minX);

    // Target only the tallest/brightest cyan cube(s) at the peak contribution tier
    const peakThreshold = maxLevel >= 3 ? maxLevel : 4;
    let peakIndex = 0;

    bars.forEach((bar, i) => {
      const x = getBarX(bar);
      const t = (x - minX) / spanX;
      const riseDelay = (t * 0.65).toFixed(3);
      const { level } = barStats[i];

      let innerChildren = bar.children;
      if (level >= peakThreshold && level > 0) {
        const pulseDelay = (1.35 + (peakIndex % 6) * 0.85).toFixed(2);
        peakIndex += 1;
        innerChildren = [
          {
            type: 'element',
            tag: 'g',
            attrs: {
              class: 'city-peak',
              style: `animation-delay: ${pulseDelay}s;`,
            },
            children: innerChildren,
          },
        ];
      }

      const wrapperClass = level === 0 ? 'city-grid-tile' : 'city-bar';
      bar.children = [
        {
          type: 'element',
          tag: 'g',
          attrs: {
            class: wrapperClass,
            style: `animation-delay: ${riseDelay}s;`,
          },
          children: innerChildren,
        },
      ];
    });
  }

  // Cohesive teal-slate donut palette + staggered fade-in
  enhanceDonutChart(svgRoot);

  // Locate and replace footer stats bar (preserving exact totalContributions and period)
  const footerIdx = svgRoot.children.findIndex(
    (n) =>
      n.type === 'element' &&
      n.tag === 'g' &&
      (hasClass(n, 'city-footer') || getTextContent(n).includes('contributions'))
  );

  let totalContributions = computedTotal;
  let periodText = '';

  if (footerIdx !== -1) {
    const oldFooter = svgRoot.children[footerIdx];
    const texts = oldFooter.children.filter((c) => c.type === 'element' && c.tag === 'text');
    if (texts.length > 0) {
      const parsedTotal = Number(getTextContent(texts[0]).replace(/\s+/g, ''));
      if (!Number.isNaN(parsedTotal) && parsedTotal > 0) {
        totalContributions = parsedTotal;
      }
    }
    const periodNode = texts.find((t) => /\d{4}-\d{2}-\d{2}\s*\/\s*\d{4}-\d{2}-\d{2}/.test(getTextContent(t)));
    if (periodNode) {
      periodText = getTextContent(periodNode).trim();
    }
    svgRoot.children[footerIdx] = buildFooterGroup(totalContributions, activeDays, busiestDay, periodText);
  }

  // Top-left header label with live cyan beacon
  const headerNode = {
    type: 'element',
    tag: 'g',
    attrs: {
      class: 'city-header',
      transform: 'translate(36, 32)',
    },
    children: [
      {
        type: 'element',
        tag: 'circle',
        attrs: { class: 'beacon-halo', cx: '0', cy: '0', r: '6', fill: '#2dd4bf', opacity: '0.22' },
        children: [],
      },
      {
        type: 'element',
        tag: 'circle',
        attrs: { class: 'beacon-dot', cx: '0', cy: '0', r: '3', fill: '#5eead4' },
        children: [],
      },
      {
        type: 'element',
        tag: 'text',
        attrs: {
          x: '14',
          y: '1',
          'dominant-baseline': 'middle',
          'font-size': '13',
          'font-weight': '600',
          'letter-spacing': '3',
          class: 'fill-fg',
          opacity: '0.85',
        },
        children: [{ type: 'text', text: 'CONTRIBUTION CITY' }],
      },
    ],
  };
  svgRoot.children.push(headerNode);

  // Subtle rounded dark-teal card frame overlay
  const frameNode = {
    type: 'element',
    tag: 'rect',
    attrs: {
      class: 'card-frame',
      x: '1',
      y: '1',
      width: '1278',
      height: '848',
      rx: '16',
      fill: 'none',
      stroke: '#14B8A6',
      'stroke-opacity': '0.3',
      'stroke-width': '1.5',
    },
    children: [],
  };
  svgRoot.children.push(frameNode);

  return serializeXml(ast);
}

function main() {
  const args = process.argv.slice(2);
  const defaultInput = fs.existsSync(path.join('profile-3d-contrib', 'profile-teal.svg'))
    ? path.join('profile-3d-contrib', 'profile-teal.svg')
    : path.join('assets', 'contribution-city.svg');
  const inputPath = args[0] || defaultInput;
  const outputPath = args[1] || path.join('assets', 'contribution-city.svg');

  if (!fs.existsSync(inputPath)) {
    console.error(`Input SVG not found: ${inputPath}`);
    process.exit(1);
  }

  const rawSvg = fs.readFileSync(inputPath, 'utf8');
  const enhancedSvg = enhanceContributionSvg(rawSvg);

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, enhancedSvg, 'utf8');
  console.log(`Enhanced ${outputPath} from ${inputPath}`);
}

main();
